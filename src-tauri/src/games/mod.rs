//! Installed games and launching. Each store module reads that store's own
//! install records; nothing is installed or changed by Aether. Launch details
//! stay on this side: the UI only names a game it was given by the last scan,
//! so it can never ask the shell to run an arbitrary program or link.
//!
//! Detection is built for Windows only. The store readers are plain file
//! parsers and are tested on every platform, but only Windows calls them.
#![cfg_attr(not(windows), allow(dead_code))]

mod epic;
mod gog;
#[cfg(feature = "itch")]
mod itch;
mod steam;
mod vdf;
#[cfg(windows)]
mod windows;
mod xbox;

use serde::{Deserialize, Serialize};
use std::collections::HashMap;
use std::path::PathBuf;
use std::sync::Mutex;

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "lowercase")]
pub enum Store {
    Steam,
    Epic,
    Itch,
    Xbox,
    Gog,
}

impl Store {
    pub(crate) fn id(self) -> &'static str {
        match self {
            Store::Steam => "steam",
            Store::Epic => "epic",
            Store::Itch => "itch",
            Store::Xbox => "xbox",
            Store::Gog => "gog",
        }
    }

    fn client_name(self) -> &'static str {
        match self {
            Store::Steam => "Steam",
            Store::Epic => "the Epic Games Launcher",
            Store::Itch => "the itch app",
            Store::Xbox => "the Microsoft Store",
            Store::Gog => "GOG Galaxy",
        }
    }
}

/// How to start a game.
#[derive(Debug, Clone, PartialEq)]
pub enum Launch {
    /// A store client link, such as `steam://rungameid/620`.
    Uri(String),
    /// A program with arguments, such as GOG Galaxy's `runGame` command.
    Program {
        exe: PathBuf,
        args: Vec<String>,
        cwd: Option<PathBuf>,
    },
}

/// A game found on disk by one of the store modules.
#[derive(Debug)]
pub struct Found {
    pub store: Store,
    pub product_id: String,
    pub title: String,
    pub install_dir: Option<PathBuf>,
    pub launch: Launch,
}

impl Found {
    fn id(&self) -> String {
        format!("{}:{}", self.store.id(), self.product_id)
    }
}

#[derive(Debug, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct InstalledGame {
    id: String,
    store: Store,
    product_id: String,
    title: String,
    install_dir: Option<String>,
}

#[derive(Debug, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct ScanResult {
    /// False where install detection is not built (anything but Windows).
    supported: bool,
    games: Vec<InstalledGame>,
    /// Stores that could not be read, as short messages.
    problems: Vec<String>,
}

/// Launch details from the last scan, keyed by game id (`store:productId`).
#[derive(Default)]
pub struct Installed(Mutex<HashMap<String, Launch>>);

fn discover() -> (bool, Vec<Found>, Vec<String>) {
    #[cfg(windows)]
    {
        let (found, problems) = windows::discover();
        (true, found, problems)
    }
    #[cfg(not(windows))]
    {
        (false, Vec::new(), Vec::new())
    }
}

fn record(state: &Installed, found: Vec<Found>) -> Vec<InstalledGame> {
    let mut launches = HashMap::new();
    let mut games = Vec::new();
    for f in found {
        let id = f.id();
        if launches.contains_key(&id) {
            continue;
        }
        games.push(InstalledGame {
            id: id.clone(),
            store: f.store,
            product_id: f.product_id,
            title: f.title,
            install_dir: f.install_dir.map(|p| p.to_string_lossy().into_owned()),
        });
        launches.insert(id, f.launch);
    }
    *state.0.lock().unwrap_or_else(|e| e.into_inner()) = launches;
    games
}

/// Finds installed games from every store. Reads files and the registry only.
#[tauri::command]
pub async fn scan_installed_games(
    state: tauri::State<'_, Installed>,
) -> Result<ScanResult, String> {
    let (supported, found, problems) = tauri::async_runtime::spawn_blocking(discover)
        .await
        .map_err(|e| e.to_string())?;
    Ok(ScanResult {
        supported,
        games: record(&state, found),
        problems,
    })
}

fn scheme_of(uri: &str) -> &str {
    uri.split_once(':').map_or("", |(scheme, _)| scheme)
}

/// Whether a link scheme has a handler. Only Windows can be checked.
fn scheme_registered(scheme: &str) -> bool {
    #[cfg(windows)]
    {
        windows::scheme_registered(scheme)
    }
    #[cfg(not(windows))]
    {
        let _ = scheme;
        true
    }
}

fn run(store: Store, launch: &Launch) -> Result<(), String> {
    match launch {
        Launch::Uri(uri) => {
            if !scheme_registered(scheme_of(uri)) {
                return Err(format!(
                    "{} is not installed on this PC.",
                    store_client(store)
                ));
            }
            tauri_plugin_opener::open_url(uri, None::<&str>).map_err(|e| e.to_string())
        }
        Launch::Program { exe, args, cwd } => {
            if exe.is_absolute() && !exe.is_file() {
                return Err(
                    "The game's files were not found. It may have been moved or uninstalled."
                        .into(),
                );
            }
            let mut command = std::process::Command::new(exe);
            command.args(args);
            if let Some(dir) = cwd.as_ref().filter(|d| d.is_dir()) {
                command.current_dir(dir);
            }
            command.spawn().map(drop).map_err(|e| e.to_string())
        }
    }
}

fn store_client(store: Store) -> String {
    let name = store.client_name();
    let mut chars = name.chars();
    match chars.next() {
        Some(first) => first.to_uppercase().chain(chars).collect(),
        None => String::new(),
    }
}

pub(crate) fn parse_store(id: &str) -> Option<Store> {
    [
        Store::Steam,
        Store::Epic,
        Store::Itch,
        Store::Xbox,
        Store::Gog,
    ]
    .into_iter()
    .find(|s| s.id() == id)
}

/// Starts a game found by the last scan, through its store where possible.
#[tauri::command]
pub fn launch_game(id: String, state: tauri::State<'_, Installed>) -> Result<(), String> {
    let launch = state
        .0
        .lock()
        .unwrap_or_else(|e| e.into_inner())
        .get(&id)
        .cloned()
        .ok_or("This game was not found on this PC. Scan for installed games and try again.")?;
    let store = id
        .split_once(':')
        .and_then(|(s, _)| parse_store(s))
        .ok_or("Unknown store.")?;
    run(store, &launch)
}

/// The store client link that shows a game's install button.
pub fn install_uri(store: Store, product_id: &str) -> Option<String> {
    let digits = !product_id.is_empty() && product_id.bytes().all(|b| b.is_ascii_digit());
    let word = !product_id.is_empty()
        && product_id
            .bytes()
            .all(|b| b.is_ascii_alphanumeric() || matches!(b, b'-' | b'_' | b'.'));
    match store {
        Store::Steam if digits => Some(format!("steam://install/{product_id}")),
        Store::Epic if word => Some(format!(
            "com.epicgames.launcher://apps/{product_id}?action=install"
        )),
        Store::Gog if digits => Some(format!("goggalaxy://openGameView/{product_id}")),
        Store::Itch if digits => Some(format!("itch://games/{product_id}")),
        Store::Xbox
            if product_id.len() == 12 && product_id.bytes().all(|b| b.is_ascii_alphanumeric()) =>
        {
            Some(format!("ms-windows-store://pdp/?productid={product_id}"))
        }
        _ => None,
    }
}

/// Opens the store's own client at the game, where it can be installed.
#[tauri::command]
pub fn install_game(store: String, product_id: String) -> Result<(), String> {
    let store = parse_store(&store).ok_or("Unknown store.")?;
    let uri = install_uri(store, &product_id).ok_or("This game has no install link.")?;
    run(store, &Launch::Uri(uri))
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn builds_install_links_only_from_well_formed_ids() {
        assert_eq!(
            install_uri(Store::Steam, "620").as_deref(),
            Some("steam://install/620")
        );
        assert_eq!(install_uri(Store::Steam, "620&x"), None);
        assert_eq!(
            install_uri(Store::Epic, "Fennel").as_deref(),
            Some("com.epicgames.launcher://apps/Fennel?action=install")
        );
        assert_eq!(install_uri(Store::Epic, "a/b"), None);
        assert_eq!(
            install_uri(Store::Xbox, "9NBLGGH4R315").as_deref(),
            Some("ms-windows-store://pdp/?productid=9NBLGGH4R315")
        );
        assert_eq!(install_uri(Store::Xbox, "short"), None);
        assert_eq!(install_uri(Store::Gog, "ember_atlas"), None);
    }

    #[test]
    fn remembers_one_launch_per_game() {
        let state = Installed::default();
        let found = |title: &str| Found {
            store: Store::Steam,
            product_id: "620".into(),
            title: title.into(),
            install_dir: None,
            launch: Launch::Uri("steam://rungameid/620".into()),
        };
        let games = record(
            &state,
            vec![found("Portal 2"), found("Portal 2 (other library)")],
        );
        assert_eq!(games.len(), 1);
        assert_eq!(games[0].id, "steam:620");
        assert!(state.0.lock().unwrap().contains_key("steam:620"));
    }

    #[test]
    fn names_the_missing_client() {
        assert_eq!(store_client(Store::Epic), "The Epic Games Launcher");
        assert_eq!(scheme_of("steam://rungameid/1"), "steam");
    }
}

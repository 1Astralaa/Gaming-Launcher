//! Where each store keeps its install records on Windows.

use super::{epic, gog, steam, xbox, Found};
use std::env;
use std::path::{Path, PathBuf};
use winreg::enums::{HKEY_CLASSES_ROOT, HKEY_CURRENT_USER, HKEY_LOCAL_MACHINE};
use winreg::RegKey;

fn steam_root() -> Option<PathBuf> {
    let user = RegKey::predef(HKEY_CURRENT_USER)
        .open_subkey("Software\\Valve\\Steam")
        .and_then(|k| k.get_value::<String, _>("SteamPath"));
    let machine = || {
        RegKey::predef(HKEY_LOCAL_MACHINE)
            .open_subkey("SOFTWARE\\WOW6432Node\\Valve\\Steam")
            .and_then(|k| k.get_value::<String, _>("InstallPath"))
    };
    user.or_else(|_| machine())
        .ok()
        .map(|p| PathBuf::from(p.replace('/', "\\")))
        .filter(|p| p.is_dir())
}

fn epic_manifests() -> Option<PathBuf> {
    let data = env::var_os("ProgramData")?;
    Some(Path::new(&data).join("Epic\\EpicGamesLauncher\\Data\\Manifests"))
}

fn gog_games() -> Vec<Found> {
    let hklm = RegKey::predef(HKEY_LOCAL_MACHINE);
    let galaxy = hklm
        .open_subkey("SOFTWARE\\WOW6432Node\\GOG.com\\GalaxyClient\\paths")
        .and_then(|k| k.get_value::<String, _>("client"))
        .ok()
        .map(|dir| Path::new(&dir).join("GalaxyClient.exe"))
        .filter(|exe| exe.is_file());
    let Ok(games) = hklm.open_subkey("SOFTWARE\\WOW6432Node\\GOG.com\\Games") else {
        return Vec::new();
    };
    let mut found: Vec<Found> = games
        .enum_keys()
        .flatten()
        .filter_map(|name| games.open_subkey(name).ok())
        .filter_map(|key| {
            let value = |name: &str| key.get_value::<String, _>(name).unwrap_or_default();
            gog::from_record(
                gog::Record {
                    game_id: value("gameID"),
                    name: value("gameName"),
                    path: value("path"),
                    exe: value("exe"),
                    working_dir: value("workingDir"),
                    depends_on: value("dependsOn"),
                },
                galaxy.as_deref(),
            )
        })
        .collect();
    found.sort_by(|a, b| a.title.cmp(&b.title));
    found
}

fn xbox_roots() -> Vec<PathBuf> {
    (b'C'..=b'Z')
        .map(|letter| PathBuf::from(format!("{}:\\", letter as char)))
        .filter(|drive| drive.is_dir())
        .map(|drive| {
            let folder = std::fs::read(drive.join(".GamingRoot"))
                .ok()
                .and_then(|bytes| xbox::gaming_root_folder(&bytes))
                .unwrap_or_else(|| "XboxGames".into());
            drive.join(folder)
        })
        .filter(|root| root.is_dir())
        .collect()
}

pub fn discover() -> (Vec<Found>, Vec<String>) {
    let mut found = Vec::new();
    // Only the itch.io reader reports problems so far.
    #[cfg_attr(not(feature = "itch"), allow(unused_mut))]
    let mut problems = Vec::new();
    if let Some(root) = steam_root() {
        found.extend(steam::scan(&root));
    }
    if let Some(dir) = epic_manifests() {
        found.extend(epic::scan(&dir));
    }
    found.extend(gog_games());
    #[cfg(feature = "itch")]
    if let Some(appdata) = env::var_os("APPDATA") {
        match super::itch::scan(&Path::new(&appdata).join("itch\\db\\butler.db")) {
            Ok(games) => found.extend(games),
            Err(e) => problems.push(e),
        }
    }
    for root in xbox_roots() {
        found.extend(xbox::scan(&root));
    }
    (found, problems)
}

pub fn scheme_registered(scheme: &str) -> bool {
    !scheme.is_empty()
        && RegKey::predef(HKEY_CLASSES_ROOT)
            .open_subkey(scheme)
            .is_ok_and(|key| key.get_raw_value("URL Protocol").is_ok())
}

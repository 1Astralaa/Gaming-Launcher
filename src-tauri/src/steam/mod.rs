//! Steam Web API adapter. Requests go from here, not from the web view: the
//! API does not allow browser requests, and this way the user's API key is
//! read only by Rust. The key is kept in the operating system's credential
//! store (Windows Credential Manager) and never sent to the UI.

pub mod api;

use api::{OwnedError, ProfileInput, SteamAchievement, SteamGame};
use futures_util::stream::{self, StreamExt};
use serde::{Deserialize, Serialize};
use std::collections::HashMap;
use std::sync::Mutex;
use std::time::Duration;

const BASE: &str = "https://api.steampowered.com";
const VAULT_SERVICE: &str = "Nexus";
const VAULT_ACCOUNT: &str = "steam-web-api";
/// Achievement requests in flight at once while loading the library.
const PARALLEL: usize = 8;

#[derive(Debug)]
enum SteamError {
    NotLinked,
    BadKeyFormat,
    BadProfile,
    NoSuchProfile,
    Rejected,
    Private,
    RateLimited,
    Network,
    Unexpected,
    Vault(String),
}

impl SteamError {
    fn message(&self) -> String {
        match self {
            SteamError::NotLinked => "Steam is not linked. Link your account in Settings.".into(),
            SteamError::BadKeyFormat => "That does not look like a Steam Web API key (32 letters and numbers).".into(),
            SteamError::BadProfile => {
                "Enter your Steam ID, profile link or custom profile name.".into()
            }
            SteamError::NoSuchProfile => "No Steam profile matches that ID or link.".into(),
            SteamError::Rejected => {
                "Steam did not accept the API key. Check it at steamcommunity.com/dev/apikey.".into()
            }
            SteamError::Private => "Steam shows this profile's game details as private. Set Game details to Public in Steam's privacy settings, then try again.".into(),
            SteamError::RateLimited => "Steam is limiting requests. Try again in a few minutes.".into(),
            SteamError::Network => "Could not reach Steam. Check your internet connection.".into(),
            SteamError::Unexpected => "Steam sent an unexpected answer. Try again later.".into(),
            SteamError::Vault(e) => format!("Could not use the system credential store: {e}"),
        }
    }
}

#[derive(Clone, Serialize, Deserialize)]
struct Credentials {
    key: String,
    steam_id: String,
    persona_name: String,
}

fn vault() -> Result<keyring::Entry, SteamError> {
    keyring::Entry::new(VAULT_SERVICE, VAULT_ACCOUNT).map_err(|e| SteamError::Vault(e.to_string()))
}

fn load_credentials() -> Option<Credentials> {
    let secret = vault().ok()?.get_password().ok()?;
    serde_json::from_str(&secret).ok()
}

fn save_credentials(credentials: &Credentials) -> Result<(), SteamError> {
    let json = serde_json::to_string(credentials).map_err(|e| SteamError::Vault(e.to_string()))?;
    vault()?
        .set_password(&json)
        .map_err(|e| SteamError::Vault(e.to_string()))
}

/// What the UI may know: whether Steam is linked and to whom. Never the key.
#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
pub struct SteamStatus {
    linked: bool,
    steam_id: Option<String>,
    persona_name: Option<String>,
}

impl SteamStatus {
    fn from(credentials: Option<&Credentials>) -> Self {
        SteamStatus {
            linked: credentials.is_some(),
            steam_id: credentials.map(|c| c.steam_id.clone()),
            persona_name: credentials.map(|c| c.persona_name.clone()),
        }
    }
}

/// GET a Web API method. Returns the status code and body.
async fn get(
    http: &reqwest::Client,
    method: &str,
    params: &[(&str, &str)],
) -> Result<(u16, String), SteamError> {
    let response = http
        .get(format!("{BASE}/{method}/"))
        .query(params)
        .send()
        .await
        .map_err(|_| SteamError::Network)?;
    let status = response.status().as_u16();
    match status {
        401 | 403 => return Err(SteamError::Rejected),
        429 => return Err(SteamError::RateLimited),
        500.. => return Err(SteamError::Unexpected),
        _ => {}
    }
    let body = response.text().await.map_err(|_| SteamError::Network)?;
    Ok((status, body))
}

async fn achievements(
    http: &reqwest::Client,
    key: &str,
    steam_id: &str,
    app_id: &str,
) -> Result<Vec<SteamAchievement>, SteamError> {
    let (_, body) = get(
        http,
        "ISteamUserStats/GetPlayerAchievements/v1",
        &[
            ("key", key),
            ("steamid", steam_id),
            ("appid", app_id),
            ("l", "english"),
        ],
    )
    .await?;
    api::parse_achievements(&body).ok_or(SteamError::Unexpected)
}

/// Achievements unlocked and total for one game.
type Counts = (u32, u32);

pub struct Steam {
    http: reqwest::Client,
    /// App id to (play time when fetched, (unlocked, total)), so achievements
    /// are only fetched again for games played since.
    counts: Mutex<HashMap<u32, (u32, Counts)>>,
}

impl Default for Steam {
    fn default() -> Self {
        let http = reqwest::Client::builder()
            .timeout(Duration::from_secs(20))
            .user_agent("Aether game launcher")
            .build()
            .unwrap_or_default();
        Steam {
            http,
            counts: Mutex::new(HashMap::new()),
        }
    }
}

impl Steam {
    async fn get(
        &self,
        method: &str,
        params: &[(&str, &str)],
    ) -> Result<(u16, String), SteamError> {
        get(&self.http, method, params).await
    }

    async fn owned_games(
        &self,
        key: &str,
        steam_id: &str,
    ) -> Result<Vec<api::OwnedGame>, SteamError> {
        let (_, body) = self
            .get(
                "IPlayerService/GetOwnedGames/v1",
                &[
                    ("key", key),
                    ("steamid", steam_id),
                    ("include_appinfo", "1"),
                    ("include_played_free_games", "1"),
                    ("format", "json"),
                ],
            )
            .await?;
        api::parse_owned(&body).map_err(|e| match e {
            OwnedError::Private => SteamError::Private,
            OwnedError::Malformed => SteamError::Unexpected,
        })
    }

    async fn achievements(
        &self,
        key: &str,
        steam_id: &str,
        app_id: &str,
    ) -> Result<Vec<SteamAchievement>, SteamError> {
        achievements(&self.http, key, steam_id, app_id).await
    }

    async fn resolve(&self, key: &str, input: ProfileInput) -> Result<String, SteamError> {
        match input {
            ProfileInput::Id(id) => Ok(id),
            ProfileInput::Vanity(name) => {
                let (_, body) = self
                    .get(
                        "ISteamUser/ResolveVanityURL/v1",
                        &[("key", key), ("vanityurl", &name)],
                    )
                    .await?;
                api::parse_vanity(&body).ok_or(SteamError::NoSuchProfile)
            }
        }
    }

    async fn persona(&self, key: &str, steam_id: &str) -> Result<String, SteamError> {
        let (_, body) = self
            .get(
                "ISteamUser/GetPlayerSummaries/v2",
                &[("key", key), ("steamids", steam_id)],
            )
            .await?;
        api::parse_persona(&body, steam_id).ok_or(SteamError::NoSuchProfile)
    }

    async fn link(&self, key: &str, profile: &str) -> Result<Credentials, SteamError> {
        let key = key.trim();
        if !api::is_api_key(key) {
            return Err(SteamError::BadKeyFormat);
        }
        let input = api::parse_profile(profile).ok_or(SteamError::BadProfile)?;
        let steam_id = self.resolve(key, input).await?;
        let persona_name = self.persona(key, &steam_id).await?;
        // Fails with a clear message if the library is private.
        self.owned_games(key, &steam_id).await?;
        let credentials = Credentials {
            key: key.to_string(),
            steam_id,
            persona_name,
        };
        save_credentials(&credentials)?;
        self.counts
            .lock()
            .unwrap_or_else(|e| e.into_inner())
            .clear();
        Ok(credentials)
    }

    async fn library(&self) -> Result<Vec<SteamGame>, SteamError> {
        let c = load_credentials().ok_or(SteamError::NotLinked)?;
        let owned = self.owned_games(&c.key, &c.steam_id).await?;
        let cached = self
            .counts
            .lock()
            .unwrap_or_else(|e| e.into_inner())
            .clone();

        // Unplayed games have nothing unlocked; their totals load with the game's details.
        let to_fetch: Vec<&api::OwnedGame> = owned
            .iter()
            .filter(|g| g.has_community_visible_stats && g.playtime_forever > 0)
            .filter(|g| {
                !matches!(cached.get(&g.appid), Some((played, _)) if *played == g.playtime_forever)
            })
            .collect();
        // Each request owns its inputs so the futures can run in parallel on any thread.
        let jobs: Vec<_> = to_fetch
            .into_iter()
            .map(|g| {
                let (http, key, steam_id) = (self.http.clone(), c.key.clone(), c.steam_id.clone());
                let (app, played) = (g.appid, g.playtime_forever);
                async move {
                    let counts = achievements(&http, &key, &steam_id, &app.to_string())
                        .await
                        .ok()
                        .map(|list| api::counts(&list));
                    (app, played, counts)
                }
            })
            .collect();
        let fetched: Vec<(u32, u32, Option<Counts>)> = stream::iter(jobs)
            .buffer_unordered(PARALLEL)
            .collect()
            .await;

        let mut cache = self.counts.lock().unwrap_or_else(|e| e.into_inner());
        for (app, played, counts) in fetched {
            if let Some(counts) = counts {
                cache.insert(app, (played, counts));
            }
        }
        Ok(owned
            .iter()
            .map(|g| {
                let counts = cache.get(&g.appid).map_or((0, 0), |(_, c)| *c);
                api::to_game(g, counts)
            })
            .collect())
    }
}

#[tauri::command]
pub fn steam_status() -> SteamStatus {
    SteamStatus::from(load_credentials().as_ref())
}

/// Checks the key and profile with Steam, then saves them in the credential store.
#[tauri::command]
pub async fn steam_link(
    key: String,
    profile: String,
    state: tauri::State<'_, Steam>,
) -> Result<SteamStatus, String> {
    let credentials = state.link(&key, &profile).await.map_err(|e| e.message())?;
    Ok(SteamStatus::from(Some(&credentials)))
}

/// Forgets the key and profile.
#[tauri::command]
pub fn steam_unlink(state: tauri::State<'_, Steam>) -> Result<(), String> {
    state
        .counts
        .lock()
        .unwrap_or_else(|e| e.into_inner())
        .clear();
    match vault().map_err(|e| e.message())?.delete_credential() {
        Ok(()) | Err(keyring::Error::NoEntry) => Ok(()),
        Err(e) => Err(SteamError::Vault(e.to_string()).message()),
    }
}

#[tauri::command]
pub async fn steam_library(state: tauri::State<'_, Steam>) -> Result<Vec<SteamGame>, String> {
    state.library().await.map_err(|e| e.message())
}

#[tauri::command]
pub async fn steam_achievements(
    app_id: String,
    state: tauri::State<'_, Steam>,
) -> Result<Vec<SteamAchievement>, String> {
    if app_id.is_empty() || !app_id.bytes().all(|b| b.is_ascii_digit()) {
        return Err(SteamError::Unexpected.message());
    }
    let c = load_credentials().ok_or_else(|| SteamError::NotLinked.message())?;
    state
        .achievements(&c.key, &c.steam_id, &app_id)
        .await
        .map_err(|e| e.message())
}

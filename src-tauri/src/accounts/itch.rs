//! itch.io through its official API (api.itch.io, the one the itch app
//! uses), with an API key the user creates at itch.io/user/settings/api-keys.
//! The key is checked here, kept in the credential store and never sent to
//! the UI. itch.io has no play time or achievements to share.

use super::{forget, https_url, load, save, AccountStatus, LibraryGame};
use serde::{Deserialize, Serialize};
use std::collections::HashSet;

const BASE: &str = "https://api.itch.io";
const VAULT_ACCOUNT: &str = "itch";
const PER_PAGE: u32 = 100;
/// Stops paging after this many pages (10,000 keys) in case the server ignores `page`.
const MAX_PAGES: u32 = 100;

#[derive(Serialize, Deserialize)]
struct Credentials {
    key: String,
    username: String,
}

#[derive(Debug, PartialEq, Eq)]
enum ItchError {
    BadKeyFormat,
    Rejected,
    RateLimited,
    Network,
    Unexpected,
    NotLinked,
}

impl ItchError {
    fn message(&self) -> String {
        match self {
            ItchError::BadKeyFormat => "That does not look like an itch.io API key.",
            ItchError::Rejected => {
                "itch.io did not accept the API key. Check it at itch.io, Settings, API keys."
            }
            ItchError::RateLimited => "itch.io is limiting requests. Try again in a few minutes.",
            ItchError::Network => "Could not reach itch.io. Check your internet connection.",
            ItchError::Unexpected => "itch.io sent an unexpected answer. Try again later.",
            ItchError::NotLinked => "itch.io is not connected. Connect it in Settings.",
        }
        .into()
    }
}

/// itch.io keys are 40 letters and digits; anything else is refused before it is sent.
fn is_api_key(key: &str) -> bool {
    (20..=64).contains(&key.len()) && key.bytes().all(|b| b.is_ascii_alphanumeric())
}

#[derive(Deserialize)]
struct ProfileAnswer {
    user: Option<User>,
    #[serde(default)]
    errors: Vec<String>,
}

#[derive(Deserialize)]
struct User {
    #[serde(default)]
    username: String,
    #[serde(default, alias = "displayName")]
    display_name: Option<String>,
}

/// The name to show for the account, or None if the answer is not a profile.
fn parse_profile(body: &str) -> Result<String, ItchError> {
    let answer: ProfileAnswer = serde_json::from_str(body).map_err(|_| ItchError::Unexpected)?;
    if !answer.errors.is_empty() {
        return Err(ItchError::Rejected);
    }
    let user = answer.user.ok_or(ItchError::Unexpected)?;
    let name = user
        .display_name
        .filter(|n| !n.trim().is_empty())
        .unwrap_or(user.username);
    if name.trim().is_empty() {
        return Err(ItchError::Unexpected);
    }
    Ok(name.trim().to_string())
}

#[derive(Deserialize)]
struct KeysPage {
    #[serde(default, alias = "ownedKeys")]
    owned_keys: Vec<OwnedKey>,
    #[serde(default)]
    errors: Vec<String>,
}

#[derive(Deserialize)]
struct OwnedKey {
    id: u64,
    game: Option<Game>,
}

#[derive(Deserialize)]
struct Game {
    id: u64,
    #[serde(default)]
    title: String,
    #[serde(default)]
    url: String,
    #[serde(default)]
    classification: Option<String>,
    #[serde(default, alias = "coverUrl")]
    cover_url: Option<String>,
}

/// "creator/game" from "https://creator.itch.io/game", the form store pages use.
fn page_id(url: &str) -> Option<String> {
    let rest = url.strip_prefix("https://")?;
    let (host, path) = rest.split_once('/')?;
    let creator = host.strip_suffix(".itch.io")?;
    let game = path.trim_end_matches('/');
    let ok = |s: &str| {
        !s.is_empty()
            && s.bytes()
                .all(|b| b.is_ascii_alphanumeric() || matches!(b, b'-' | b'_'))
    };
    (ok(creator) && ok(game)).then(|| format!("{creator}/{game}"))
}

/// One page of owned keys: (key ids, games). Only games (not tools, assets or books).
fn parse_keys(body: &str) -> Result<(Vec<u64>, Vec<LibraryGame>), ItchError> {
    let page: KeysPage = serde_json::from_str(body).map_err(|_| ItchError::Unexpected)?;
    if !page.errors.is_empty() {
        return Err(ItchError::Rejected);
    }
    let ids = page.owned_keys.iter().map(|k| k.id).collect();
    let games = page
        .owned_keys
        .into_iter()
        .filter_map(|k| k.game)
        .filter(|g| g.classification.as_deref().unwrap_or("game") == "game")
        .filter(|g| !g.title.trim().is_empty())
        .map(|g| LibraryGame {
            product_id: g.id.to_string(),
            page_id: page_id(&g.url),
            title: g.title.trim().to_string(),
            cover_url: https_url(g.cover_url.as_deref()),
            ..Default::default()
        })
        .collect();
    Ok((ids, games))
}

pub struct Itch {
    http: reqwest::Client,
}

impl Default for Itch {
    fn default() -> Self {
        Itch {
            http: super::http_client(),
        }
    }
}

impl Itch {
    async fn get(
        &self,
        key: &str,
        path: &str,
        query: &[(&str, String)],
    ) -> Result<String, ItchError> {
        let response = self
            .http
            .get(format!("{BASE}{path}"))
            .header(reqwest::header::AUTHORIZATION, key)
            .header(reqwest::header::ACCEPT, "application/vnd.itch.v2")
            .query(query)
            .send()
            .await
            .map_err(|_| ItchError::Network)?;
        match response.status().as_u16() {
            401 | 403 => return Err(ItchError::Rejected),
            429 => return Err(ItchError::RateLimited),
            500.. => return Err(ItchError::Unexpected),
            _ => {}
        }
        response.text().await.map_err(|_| ItchError::Network)
    }

    async fn link(&self, key: &str) -> Result<Credentials, ItchError> {
        let key = key.trim();
        if !is_api_key(key) {
            return Err(ItchError::BadKeyFormat);
        }
        let username = parse_profile(&self.get(key, "/profile", &[]).await?)?;
        Ok(Credentials {
            key: key.to_string(),
            username,
        })
    }

    async fn library(&self) -> Result<Vec<LibraryGame>, ItchError> {
        let c: Credentials = load(VAULT_ACCOUNT).ok_or(ItchError::NotLinked)?;
        let mut seen = HashSet::new();
        let mut games = Vec::new();
        for page in 1..=MAX_PAGES {
            let body = self
                .get(
                    &c.key,
                    "/profile/owned-keys",
                    &[
                        ("page", page.to_string()),
                        ("per_page", PER_PAGE.to_string()),
                    ],
                )
                .await?;
            let (ids, found) = parse_keys(&body)?;
            let new = ids.iter().filter(|id| seen.insert(**id)).count();
            for g in found {
                if !games
                    .iter()
                    .any(|x: &LibraryGame| x.product_id == g.product_id)
                {
                    games.push(g);
                }
            }
            if ids.is_empty() || new == 0 || ids.len() < PER_PAGE as usize {
                break;
            }
        }
        Ok(games)
    }
}

#[tauri::command]
pub fn itch_status() -> AccountStatus {
    match load::<Credentials>(VAULT_ACCOUNT) {
        Some(c) => AccountStatus::linked(&c.username),
        None => AccountStatus::unlinked(),
    }
}

/// Checks the API key with itch.io, then saves it in the credential store.
#[tauri::command]
pub async fn itch_link(
    key: String,
    state: tauri::State<'_, Itch>,
) -> Result<AccountStatus, String> {
    let credentials = state.link(&key).await.map_err(|e| e.message())?;
    save(VAULT_ACCOUNT, &credentials)?;
    Ok(AccountStatus::linked(&credentials.username))
}

#[tauri::command]
pub fn itch_unlink() -> Result<(), String> {
    forget(VAULT_ACCOUNT)
}

#[tauri::command]
pub async fn itch_library(state: tauri::State<'_, Itch>) -> Result<Vec<LibraryGame>, String> {
    state.library().await.map_err(|e| e.message())
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn checks_key_shape_before_sending() {
        assert!(is_api_key("aB3dE5fG7hI9jK1lM3nO5pQ7rS9tU1vW3xY5zA7b"));
        assert!(!is_api_key("short"));
        assert!(!is_api_key("has spaces in it but is long enough okay"));
    }

    #[test]
    fn reads_the_profile_name() {
        let body = r#"{"user": {"id": 1, "username": "leafo", "display_name": "Leaf", "url": "https://leafo.itch.io", "cover_url": null, "developer": true}}"#;
        assert_eq!(parse_profile(body), Ok("Leaf".into()));
        let camel = r#"{"user": {"id": 1, "username": "leafo", "displayName": ""}}"#;
        assert_eq!(parse_profile(camel), Ok("leafo".into()));
        assert_eq!(
            parse_profile(r#"{"errors": ["invalid key"]}"#),
            Err(ItchError::Rejected)
        );
        assert_eq!(parse_profile("<html>"), Err(ItchError::Unexpected));
    }

    #[test]
    fn reads_owned_games_with_page_links() {
        let body = r#"{"page": 1, "per_page": 50, "owned_keys": [
          {"id": 11, "game_id": 101, "created_at": "2024-01-01 00:00:00",
           "game": {"id": 101, "title": "Paper Comets", "url": "https://halfmoon.itch.io/paper-comets",
             "classification": "game", "cover_url": "https://img.itch.zone/aW1n/315x250%23c/abc.png", "short_text": "Fold"}},
          {"id": 12, "game_id": 102,
           "game": {"id": 102, "title": "Pixel Font", "url": "https://type.itch.io/pixel-font", "classification": "assets"}},
          {"id": 13, "game_id": 103}
        ]}"#;
        let (ids, games) = parse_keys(body).unwrap();
        assert_eq!(ids, vec![11, 12, 13]);
        assert_eq!(
            games,
            vec![LibraryGame {
                product_id: "101".into(),
                page_id: Some("halfmoon/paper-comets".into()),
                title: "Paper Comets".into(),
                cover_url: Some("https://img.itch.zone/aW1n/315x250%23c/abc.png".into()),
                ..Default::default()
            }]
        );
        let camel = r#"{"ownedKeys": [{"id": 1, "game": {"id": 5, "title": "X", "url": "https://a.itch.io/x", "coverUrl": "https://img.itch.zone/x.png"}}]}"#;
        assert_eq!(parse_keys(camel).unwrap().1.len(), 1);
    }

    #[test]
    fn builds_page_ids_only_from_itch_links() {
        assert_eq!(
            page_id("https://a-b.itch.io/c_d/").as_deref(),
            Some("a-b/c_d")
        );
        assert_eq!(page_id("https://evil.com/x"), None);
        assert_eq!(page_id("https://a.itch.io/x/y"), None);
        assert_eq!(page_id("http://a.itch.io/x"), None);
    }
}

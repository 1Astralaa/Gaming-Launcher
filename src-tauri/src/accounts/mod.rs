//! Store accounts other than Steam (which has its own module): GOG,
//! itch.io, Epic Games and Xbox. Sign-ins are kept in the operating system's credential store
//! (Windows Credential Manager), one entry per store, and never sent to the
//! UI. Response parsing is pure and tested with recorded responses.

pub mod epic;
pub mod gog;
pub mod itch;
mod login;
pub mod xbox;

use serde::{de::DeserializeOwned, Serialize};
use std::time::Duration;

const VAULT_SERVICE: &str = "Nexus";

/// What the UI may know about a linked account: whether it is linked and the name on it.
#[derive(Serialize, Clone, Debug, PartialEq, Eq)]
#[serde(rename_all = "camelCase")]
pub struct AccountStatus {
    pub linked: bool,
    pub username: Option<String>,
}

impl AccountStatus {
    pub fn unlinked() -> Self {
        AccountStatus {
            linked: false,
            username: None,
        }
    }

    pub fn linked(username: &str) -> Self {
        AccountStatus {
            linked: true,
            username: Some(username.to_string()),
        }
    }
}

/// One game in a store library, as the UI's `Game` needs it.
/// Stores that share no play time or achievements leave those fields at zero.
#[derive(Serialize, Clone, Debug, PartialEq, Eq, Default)]
#[serde(rename_all = "camelCase")]
pub struct LibraryGame {
    /// The id installed-game detection uses (GOG and itch.io game ids, Epic app
    /// names, Xbox package names).
    pub product_id: String,
    /// The id of the store page ("slug" on GOG and Epic, "creator/game" on
    /// itch.io, Microsoft Store id on Xbox).
    pub page_id: Option<String>,
    pub title: String,
    pub cover_url: Option<String>,
    pub playtime_minutes: u64,
    /// ISO 8601.
    pub last_played_at: Option<String>,
    pub achievements_unlocked: u32,
    pub achievements_total: u32,
    /// Played through a subscription (PC Game Pass) rather than bought.
    pub via_subscription: bool,
}

fn vault(account: &str) -> Result<keyring::Entry, String> {
    keyring::Entry::new(VAULT_SERVICE, account).map_err(vault_error)
}

fn vault_error(e: keyring::Error) -> String {
    format!("Could not use the system credential store: {e}")
}

/// Reads a saved sign-in. None when there is none (or it cannot be read).
pub fn load<T: DeserializeOwned>(account: &str) -> Option<T> {
    let secret = vault(account).ok()?.get_password().ok()?;
    serde_json::from_str(&secret).ok()
}

pub fn save<T: Serialize>(account: &str, value: &T) -> Result<(), String> {
    let json = serde_json::to_string(value).map_err(|e| e.to_string())?;
    vault(account)?.set_password(&json).map_err(vault_error)
}

pub fn forget(account: &str) -> Result<(), String> {
    match vault(account)?.delete_credential() {
        Ok(()) | Err(keyring::Error::NoEntry) => Ok(()),
        Err(e) => Err(vault_error(e)),
    }
}

pub fn http_client() -> reqwest::Client {
    reqwest::Client::builder()
        .timeout(Duration::from_secs(30))
        .user_agent("Aether game launcher")
        .build()
        .unwrap_or_default()
}

/// "https://images.gog-statics.com/x" or "//images…" made absolute; anything not HTTPS is dropped.
pub fn https_url(url: Option<&str>) -> Option<String> {
    let url = url?.trim();
    let url = if let Some(rest) = url.strip_prefix("//") {
        format!("https://{rest}")
    } else {
        url.to_string()
    };
    url.starts_with("https://").then_some(url)
}

//! Store accounts other than Steam (which has its own module): GOG and
//! itch.io. Sign-ins are kept in the operating system's credential store
//! (Windows Credential Manager), one entry per store, and never sent to the
//! UI. Response parsing is pure and tested with recorded responses.

pub mod gog;
pub mod itch;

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
#[derive(Serialize, Clone, Debug, PartialEq, Eq)]
#[serde(rename_all = "camelCase")]
pub struct LibraryGame {
    /// The id installed-game detection and install links use (GOG and itch.io game ids).
    pub product_id: String,
    /// The id of the store page ("slug" on GOG, "creator/game" on itch.io).
    pub page_id: Option<String>,
    pub title: String,
    pub cover_url: Option<String>,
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
        .user_agent("Nexus game launcher")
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

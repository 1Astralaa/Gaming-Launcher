//! GOG through the sign-in and account endpoints GOG Galaxy uses
//! (auth.gog.com, embed.gog.com). GOG publishes no API for other apps; this
//! is the same method open-source launchers such as Minigalaxy, Lutris and
//! Heroic use, so GOG could change it. The user signs in on GOG's own page
//! in a Nexus window; Nexus only sees the one-time code GOG hands back, and
//! keeps the refresh token in the credential store. GOG shares no play time
//! or achievements this way.

use super::{forget, https_url, load, save, AccountStatus, LibraryGame};
use serde::{Deserialize, Serialize};
use std::sync::{Arc, Mutex};
use std::time::{Duration, Instant};
use tauri::{AppHandle, Manager, Url, WebviewUrl, WebviewWindowBuilder, WindowEvent};
use tokio::sync::oneshot;

/// GOG Galaxy's public client id and secret, shipped in every Galaxy install
/// and used by the launchers above; they identify the client, not the user.
const CLIENT_ID: &str = "46899977096215655";
const CLIENT_SECRET: &str = "9d85c43b1482497dbbce61f6e4aa173a433796eeae2ca8c5f6129f2dc4de46d9";
const REDIRECT: &str = "https://embed.gog.com/on_login_success?origin=client";
const VAULT_ACCOUNT: &str = "gog";
const LOGIN_LABEL: &str = "gog-login";
/// Stops paging after this many pages (100 games each).
const MAX_PAGES: u32 = 100;

#[derive(Serialize, Deserialize, Clone)]
struct Credentials {
    refresh_token: String,
    username: String,
}

/// The page GOG's sign-in starts on.
fn login_url() -> Url {
    Url::parse_with_params(
        "https://auth.gog.com/auth",
        [
            ("client_id", CLIENT_ID),
            ("redirect_uri", REDIRECT),
            ("response_type", "code"),
            ("layout", "client2"),
        ],
    )
    .expect("static URL")
}

/// The one-time code, when GOG sends the window to its "signed in" page.
fn login_code(url: &Url) -> Option<String> {
    if url.scheme() != "https"
        || url.host_str() != Some("embed.gog.com")
        || url.path() != "/on_login_success"
    {
        return None;
    }
    url.query_pairs()
        .find(|(k, _)| k == "code")
        .map(|(_, v)| v.into_owned())
        .filter(|c| !c.is_empty() && c.len() <= 2048)
}

#[derive(Deserialize)]
struct TokenAnswer {
    access_token: String,
    expires_in: u64,
    refresh_token: String,
}

fn parse_token(body: &str) -> Option<TokenAnswer> {
    serde_json::from_str::<TokenAnswer>(body)
        .ok()
        .filter(|t| !t.access_token.is_empty() && !t.refresh_token.is_empty())
}

#[derive(Deserialize)]
#[serde(rename_all = "camelCase")]
struct UserData {
    #[serde(default)]
    is_logged_in: bool,
    #[serde(default)]
    username: String,
}

fn parse_username(body: &str) -> Option<String> {
    let user: UserData = serde_json::from_str(body).ok()?;
    (user.is_logged_in && !user.username.trim().is_empty())
        .then(|| user.username.trim().to_string())
}

#[derive(Deserialize)]
#[serde(rename_all = "camelCase")]
struct ProductsPage {
    #[serde(default)]
    total_pages: u32,
    #[serde(default)]
    products: Vec<Product>,
}

#[derive(Deserialize)]
struct Product {
    id: u64,
    #[serde(default)]
    title: String,
    /// "//images-4.gog-statics.com/<hash>": sizes are added as a suffix.
    #[serde(default)]
    image: Option<String>,
    /// "/en/game/<slug>" or "/game/<slug>".
    #[serde(default)]
    url: Option<String>,
}

fn slug(url: Option<&str>) -> Option<String> {
    let last = url?.trim_end_matches('/').rsplit('/').next()?;
    let ok = !last.is_empty()
        && last
            .bytes()
            .all(|b| b.is_ascii_alphanumeric() || matches!(b, b'-' | b'_'));
    ok.then(|| last.to_string())
}

/// One page of the library: (total pages, games).
fn parse_products(body: &str) -> Option<(u32, Vec<LibraryGame>)> {
    let page: ProductsPage = serde_json::from_str(body).ok()?;
    let games = page
        .products
        .into_iter()
        .filter(|p| !p.title.trim().is_empty())
        .map(|p| LibraryGame {
            product_id: p.id.to_string(),
            page_id: slug(p.url.as_deref()),
            title: p.title.trim().to_string(),
            // The 392 px wide tile GOG's own library shows.
            cover_url: https_url(p.image.map(|i| format!("{i}_392.jpg")).as_deref()),
        })
        .collect();
    Some((page.total_pages, games))
}

const UNREACHABLE: &str = "Could not reach GOG. Check your internet connection.";
const UNEXPECTED: &str = "GOG sent an unexpected answer. Try again later.";
const SIGNED_OUT: &str = "GOG signed Nexus out. Connect GOG again in Settings.";

type Pending = Arc<Mutex<Option<oneshot::Sender<Option<String>>>>>;

fn finish(pending: &Pending, code: Option<String>) {
    if let Some(tx) = pending.lock().unwrap_or_else(|e| e.into_inner()).take() {
        let _ = tx.send(code);
    }
}

pub struct Gog {
    http: reqwest::Client,
    /// Access token and when it expires. Kept in memory only.
    access: Mutex<Option<(String, Instant)>>,
}

impl Default for Gog {
    fn default() -> Self {
        Gog {
            http: super::http_client(),
            access: Mutex::new(None),
        }
    }
}

impl Gog {
    async fn token(&self, params: &[(&str, &str)]) -> Result<TokenAnswer, String> {
        let mut query = vec![("client_id", CLIENT_ID), ("client_secret", CLIENT_SECRET)];
        query.extend_from_slice(params);
        let response = self
            .http
            .get("https://auth.gog.com/token")
            .query(&query)
            .send()
            .await
            .map_err(|_| UNREACHABLE.to_string())?;
        let status = response.status().as_u16();
        let body = response.text().await.map_err(|_| UNREACHABLE.to_string())?;
        match parse_token(&body) {
            Some(t) => Ok(t),
            None if (400..500).contains(&status) => Err(SIGNED_OUT.into()),
            None => Err(UNEXPECTED.into()),
        }
    }

    fn remember(&self, token: &TokenAnswer) {
        // Renew a minute early so a request never starts with an expiring token.
        let life = Duration::from_secs(token.expires_in.saturating_sub(60));
        *self.access.lock().unwrap_or_else(|e| e.into_inner()) =
            Some((token.access_token.clone(), Instant::now() + life));
    }

    /// A valid access token, renewed with the saved refresh token when needed.
    async fn access_token(&self) -> Result<String, String> {
        if let Some((token, until)) = self
            .access
            .lock()
            .unwrap_or_else(|e| e.into_inner())
            .clone()
        {
            if Instant::now() < until {
                return Ok(token);
            }
        }
        let saved: Credentials =
            load(VAULT_ACCOUNT).ok_or("GOG is not connected. Connect it in Settings.")?;
        let token = self
            .token(&[
                ("grant_type", "refresh_token"),
                ("refresh_token", &saved.refresh_token),
            ])
            .await?;
        // GOG issues a new refresh token each time; the old one stops working.
        save(
            VAULT_ACCOUNT,
            &Credentials {
                refresh_token: token.refresh_token.clone(),
                username: saved.username,
            },
        )?;
        self.remember(&token);
        Ok(token.access_token)
    }

    async fn get(
        &self,
        access: &str,
        url: &str,
        query: &[(&str, String)],
    ) -> Result<String, String> {
        let response = self
            .http
            .get(url)
            .bearer_auth(access)
            .query(query)
            .send()
            .await
            .map_err(|_| UNREACHABLE.to_string())?;
        match response.status().as_u16() {
            401 | 403 => Err(SIGNED_OUT.into()),
            429 => Err("GOG is limiting requests. Try again in a few minutes.".into()),
            s if s >= 400 => Err(UNEXPECTED.into()),
            _ => response.text().await.map_err(|_| UNREACHABLE.to_string()),
        }
    }

    async fn library(&self) -> Result<Vec<LibraryGame>, String> {
        let access = self.access_token().await?;
        let mut games = Vec::new();
        let mut page = 1;
        loop {
            let body = self
                .get(
                    &access,
                    "https://embed.gog.com/account/getFilteredProducts",
                    &[("mediaType", "1".into()), ("page", page.to_string())],
                )
                .await?;
            let (total, found) = parse_products(&body).ok_or(UNEXPECTED)?;
            games.extend(found);
            if page >= total.min(MAX_PAGES) {
                break;
            }
            page += 1;
        }
        Ok(games)
    }
}

#[tauri::command]
pub fn gog_status() -> AccountStatus {
    match load::<Credentials>(VAULT_ACCOUNT) {
        Some(c) => AccountStatus::linked(&c.username),
        None => AccountStatus::unlinked(),
    }
}

/// Opens GOG's sign-in page in a Nexus window and waits for the user to
/// finish (or close it). Pages in the window must be HTTPS; it has no access
/// to the app's commands.
#[tauri::command]
pub async fn gog_link(
    app: AppHandle,
    state: tauri::State<'_, Gog>,
) -> Result<AccountStatus, String> {
    if let Some(old) = app.get_webview_window(LOGIN_LABEL) {
        let _ = old.close();
    }
    let (tx, rx) = oneshot::channel();
    let pending: Pending = Arc::new(Mutex::new(Some(tx)));
    let (on_nav, on_load, on_close) = (pending.clone(), pending.clone(), pending.clone());

    let window = WebviewWindowBuilder::new(&app, LOGIN_LABEL, WebviewUrl::External(login_url()))
        .title("Sign in to GOG · auth.gog.com")
        .inner_size(520.0, 760.0)
        .center()
        .on_navigation(move |url| {
            if let Some(code) = login_code(url) {
                finish(&on_nav, Some(code));
                return false;
            }
            url.scheme() == "https"
        })
        .on_page_load(move |window, payload| {
            if let Some(code) = login_code(payload.url()) {
                finish(&on_load, Some(code));
            } else if let Some(host) = payload.url().host_str() {
                let _ = window.set_title(&format!("Sign in to GOG · {host}"));
            }
        })
        .build()
        .map_err(|e| format!("The GOG sign-in window could not open: {e}"))?;
    window.on_window_event(move |event| {
        if matches!(event, WindowEvent::Destroyed) {
            finish(&on_close, None);
        }
    });

    let code = rx.await.ok().flatten();
    if let Some(w) = app.get_webview_window(LOGIN_LABEL) {
        let _ = w.close();
    }
    let code = code.ok_or("The GOG sign-in window was closed before signing in.")?;

    let token = state
        .token(&[
            ("grant_type", "authorization_code"),
            ("code", &code),
            ("redirect_uri", REDIRECT),
        ])
        .await?;
    let body = state
        .get(
            &token.access_token,
            "https://embed.gog.com/userData.json",
            &[],
        )
        .await?;
    let username = parse_username(&body).ok_or(UNEXPECTED)?;
    save(
        VAULT_ACCOUNT,
        &Credentials {
            refresh_token: token.refresh_token.clone(),
            username: username.clone(),
        },
    )?;
    state.remember(&token);
    Ok(AccountStatus::linked(&username))
}

#[tauri::command]
pub fn gog_unlink(state: tauri::State<'_, Gog>) -> Result<(), String> {
    *state.access.lock().unwrap_or_else(|e| e.into_inner()) = None;
    forget(VAULT_ACCOUNT)
}

#[tauri::command]
pub async fn gog_library(state: tauri::State<'_, Gog>) -> Result<Vec<LibraryGame>, String> {
    state.library().await
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn starts_sign_in_on_gogs_own_page() {
        let url = login_url();
        assert_eq!(url.host_str(), Some("auth.gog.com"));
        assert!(url.as_str().contains(
            "redirect_uri=https%3A%2F%2Fembed.gog.com%2Fon_login_success%3Forigin%3Dclient"
        ));
    }

    #[test]
    fn takes_the_code_only_from_gogs_success_page() {
        let code = |s: &str| login_code(&Url::parse(s).unwrap());
        assert_eq!(
            code("https://embed.gog.com/on_login_success?origin=client&code=abc123").as_deref(),
            Some("abc123")
        );
        assert_eq!(code("https://evil.example/on_login_success?code=abc"), None);
        assert_eq!(code("http://embed.gog.com/on_login_success?code=abc"), None);
        assert_eq!(
            code("https://embed.gog.com/on_login_success?origin=client"),
            None
        );
        assert_eq!(code("https://embed.gog.com/other?code=abc"), None);
    }

    #[test]
    fn reads_tokens_and_the_user() {
        let t = parse_token(r#"{"expires_in": 3600, "scope": "", "token_type": "bearer", "access_token": "AT", "user_id": "4", "refresh_token": "RT", "session_id": "S"}"#).unwrap();
        assert_eq!(
            (
                t.access_token.as_str(),
                t.refresh_token.as_str(),
                t.expires_in
            ),
            ("AT", "RT", 3600)
        );
        assert!(
            parse_token(r#"{"error": "invalid_grant", "error_description": "expired"}"#).is_none()
        );
        assert_eq!(
            parse_username(r#"{"country": "GB", "isLoggedIn": true, "username": "Astrala", "galaxyUserId": "4"}"#).as_deref(),
            Some("Astrala")
        );
        assert_eq!(
            parse_username(r#"{"isLoggedIn": false, "username": ""}"#),
            None
        );
    }

    #[test]
    fn reads_library_pages() {
        let body = r#"{"page": 1, "totalPages": 2, "totalProducts": 101, "productsPerPage": 100, "products": [
          {"id": 1207658924, "title": "Unreal Gold", "image": "//images-2.gog-statics.com/abc",
           "url": "/en/game/unreal_gold", "worksOn": {"Windows": true}, "category": "Shooter", "isGame": true},
          {"id": 5, "title": "  ", "image": "//x", "url": "/game/blank"},
          {"id": 6, "title": "No Page", "image": null, "url": null}
        ]}"#;
        let (total, games) = parse_products(body).unwrap();
        assert_eq!(total, 2);
        assert_eq!(games.len(), 2);
        assert_eq!(
            games[0],
            LibraryGame {
                product_id: "1207658924".into(),
                page_id: Some("unreal_gold".into()),
                title: "Unreal Gold".into(),
                cover_url: Some("https://images-2.gog-statics.com/abc_392.jpg".into()),
            }
        );
        assert_eq!(games[1].page_id, None);
        assert_eq!(games[1].cover_url, None);
    }
}

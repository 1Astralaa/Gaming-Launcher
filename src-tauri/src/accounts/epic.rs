//! Epic Games Store through the endpoints the Epic Games Launcher uses.
//! Epic publishes no API for other apps; this is the method the open-source
//! launchers Legendary and Heroic use, so Epic could change it. The user
//! signs in on Epic's own page in a Aether window; Aether only reads the
//! one-time code Epic shows at the end, and keeps the refresh token in the
//! credential store. Epic shares owned games and play time this way, but not
//! achievements.

use super::login::{Login, Script};
use super::{forget, https_url, load, save, AccountStatus, LibraryGame};
use futures_util::stream::{self, StreamExt};
use serde::{Deserialize, Serialize};
use std::collections::{HashMap, HashSet};
use std::sync::Mutex;
use std::time::{Duration, Instant};
use tauri::{AppHandle, Url};

/// The Epic Games Launcher's public client id and secret, the ones Legendary
/// and Heroic use; they identify the client, not the user.
const CLIENT_ID: &str = "34a02cf8f4414e29b15921876da36f9a";
const CLIENT_SECRET: &str = "daafbccc737745039dffe53d94fc76cf";
const TOKEN_URL: &str =
    "https://account-public-service-prod03.ol.epicgames.com/account/api/oauth/token";
const LIBRARY_URL: &str =
    "https://library-service.live.use1a.on.epicgames.com/library/api/public/items";
const PLAYTIME_URL: &str =
    "https://library-service.live.use1a.on.epicgames.com/library/api/public/playtime/account";
const CATALOG_URL: &str =
    "https://catalog-public-service-prod06.ol.epicgames.com/catalog/api/shared/namespace";
const VAULT_ACCOUNT: &str = "epic";
const LOGIN_LABEL: &str = "epic-login";
/// Stops paging the library after this many pages.
const MAX_PAGES: u32 = 50;
/// Catalog requests in flight at once, and item ids per request.
const PARALLEL: usize = 6;
const CATALOG_BATCH: usize = 40;
/// Unreal Engine marketplace assets share the library; they are not games.
const ENGINE_NAMESPACE: &str = "ue";

#[derive(Serialize, Deserialize, Clone)]
struct Credentials {
    refresh_token: String,
    account_id: String,
    display_name: String,
}

/// Epic's sign-in, set to finish on the page that shows a one-time code.
fn login_url() -> Url {
    let redirect =
        format!("https://www.epicgames.com/id/api/redirect?clientId={CLIENT_ID}&responseType=code");
    Url::parse_with_params(
        "https://www.epicgames.com/id/login",
        [("redirectUrl", redirect.as_str())],
    )
    .expect("static URL")
}

fn is_code_page(url: &Url) -> bool {
    url.scheme() == "https"
        && url.host_str() == Some("www.epicgames.com")
        && url.path() == "/id/api/redirect"
}

/// Epic's last page shows `{"authorizationCode": "…"}` as text. This moves the
/// window to an address that never loads (`.invalid` is reserved) so the code
/// can be read from it; the navigation itself is blocked.
const READ_CODE_JS: &str = r#"(function () {
  try {
    var d = JSON.parse(document.body.innerText);
    if (typeof d.authorizationCode === 'string' && d.authorizationCode) {
      location.replace('https://nexus.invalid/epic-signed-in?code=' + encodeURIComponent(d.authorizationCode));
    }
  } catch (e) {}
})();"#;

fn login_code(url: &Url) -> Option<String> {
    if url.scheme() != "https"
        || url.host_str() != Some("nexus.invalid")
        || url.path() != "/epic-signed-in"
    {
        return None;
    }
    url.query_pairs()
        .find(|(k, _)| k == "code")
        .map(|(_, v)| v.into_owned())
        .filter(|c| !c.is_empty() && c.len() <= 128 && c.bytes().all(|b| b.is_ascii_alphanumeric()))
}

#[derive(Deserialize)]
struct TokenAnswer {
    access_token: String,
    expires_in: u64,
    refresh_token: String,
    account_id: String,
    #[serde(default, alias = "displayName")]
    display_name: Option<String>,
}

fn parse_token(body: &str) -> Option<TokenAnswer> {
    serde_json::from_str::<TokenAnswer>(body).ok().filter(|t| {
        !t.access_token.is_empty() && !t.refresh_token.is_empty() && safe_id(&t.account_id)
    })
}

/// Ids that go into a URL path: letters, digits, '-' and '_' only.
fn safe_id(id: &str) -> bool {
    !id.is_empty()
        && id.len() <= 128
        && id
            .bytes()
            .all(|b| b.is_ascii_alphanumeric() || matches!(b, b'-' | b'_'))
}

#[derive(Debug, PartialEq, Eq)]
struct Owned {
    namespace: String,
    catalog_item_id: String,
    app_name: String,
}

#[derive(Deserialize)]
#[serde(rename_all = "camelCase")]
struct LibraryPage {
    #[serde(default)]
    response_metadata: Option<Metadata>,
    #[serde(default)]
    records: Vec<Record>,
}

#[derive(Deserialize)]
#[serde(rename_all = "camelCase")]
struct Metadata {
    #[serde(default)]
    next_cursor: Option<String>,
}

#[derive(Deserialize)]
#[serde(rename_all = "camelCase")]
struct Record {
    #[serde(default)]
    namespace: String,
    #[serde(default)]
    catalog_item_id: String,
    #[serde(default)]
    app_name: Option<String>,
}

/// One library page: (next cursor, owned items).
fn parse_library(body: &str) -> Option<(Option<String>, Vec<Owned>)> {
    let page: LibraryPage = serde_json::from_str(body).ok()?;
    let owned = page
        .records
        .into_iter()
        .filter(|r| r.namespace != ENGINE_NAMESPACE)
        .filter_map(|r| {
            let app_name = r.app_name.filter(|a| safe_id(a))?;
            (safe_id(&r.namespace) && safe_id(&r.catalog_item_id)).then_some(Owned {
                namespace: r.namespace,
                catalog_item_id: r.catalog_item_id,
                app_name,
            })
        })
        .collect();
    let next = page
        .response_metadata
        .and_then(|m| m.next_cursor)
        .filter(|c| !c.is_empty());
    Some((next, owned))
}

#[derive(Deserialize)]
#[serde(rename_all = "camelCase")]
struct CatalogItem {
    #[serde(default)]
    title: String,
    #[serde(default)]
    key_images: Vec<KeyImage>,
    #[serde(default)]
    categories: Vec<Category>,
    /// Set on DLC and add-ons.
    #[serde(default)]
    main_game_item: Option<serde_json::Value>,
    #[serde(default)]
    custom_attributes: HashMap<String, Attribute>,
}

#[derive(Deserialize)]
struct KeyImage {
    #[serde(default, rename = "type")]
    kind: String,
    #[serde(default)]
    url: String,
}

#[derive(Deserialize)]
struct Category {
    #[serde(default)]
    path: String,
}

#[derive(Deserialize)]
struct Attribute {
    #[serde(default)]
    value: String,
}

#[derive(Debug, PartialEq, Eq)]
struct Details {
    title: String,
    cover_url: Option<String>,
    page_slug: Option<String>,
}

/// Wide images first: the Library's cards are landscape.
const IMAGE_ORDER: [&str; 4] = [
    "DieselGameBox",
    "OfferImageWide",
    "DieselStoreFrontWide",
    "DieselGameBoxTall",
];

/// Catalog items by id, games only (no DLC or add-ons).
fn parse_catalog(body: &str) -> Option<HashMap<String, Details>> {
    let items: HashMap<String, CatalogItem> = serde_json::from_str(body).ok()?;
    Some(
        items
            .into_iter()
            .filter(|(_, item)| {
                item.main_game_item.is_none()
                    && !item.categories.iter().any(|c| c.path == "addons")
                    && !item.title.trim().is_empty()
            })
            .map(|(id, item)| {
                let cover_url = IMAGE_ORDER.iter().find_map(|kind| {
                    item.key_images
                        .iter()
                        .find(|i| i.kind == *kind)
                        .and_then(|i| https_url(Some(&i.url)))
                });
                let page_slug = item
                    .custom_attributes
                    .get("com.epicgames.app.productSlug")
                    .map(|a| a.value.trim_end_matches("/home").to_string())
                    .filter(|s| {
                        !s.is_empty()
                            && s.bytes()
                                .all(|b| b.is_ascii_lowercase() || b.is_ascii_digit() || b == b'-')
                    });
                let details = Details {
                    title: item.title.trim().to_string(),
                    cover_url,
                    page_slug,
                };
                (id, details)
            })
            .collect(),
    )
}

#[derive(Deserialize)]
#[serde(rename_all = "camelCase")]
struct Playtime {
    #[serde(default)]
    artifact_id: String,
    /// Seconds.
    #[serde(default)]
    total_time: u64,
}

/// Minutes played by app name.
fn parse_playtime(body: &str) -> HashMap<String, u64> {
    serde_json::from_str::<Vec<Playtime>>(body)
        .unwrap_or_default()
        .into_iter()
        .map(|p| (p.artifact_id, p.total_time / 60))
        .collect()
}

fn to_games(
    owned: Vec<Owned>,
    catalog: &HashMap<String, Details>,
    playtime: &HashMap<String, u64>,
) -> Vec<LibraryGame> {
    let mut seen = HashSet::new();
    owned
        .into_iter()
        .filter_map(|o| {
            let details = catalog.get(&o.catalog_item_id)?;
            seen.insert(o.app_name.clone()).then(|| LibraryGame {
                playtime_minutes: playtime.get(&o.app_name).copied().unwrap_or(0),
                product_id: o.app_name,
                page_id: details.page_slug.clone(),
                title: details.title.clone(),
                cover_url: details.cover_url.clone(),
                ..Default::default()
            })
        })
        .collect()
}

const UNREACHABLE: &str = "Could not reach Epic Games. Check your internet connection.";
const UNEXPECTED: &str = "Epic Games sent an unexpected answer. Try again later.";
const SIGNED_OUT: &str = "Epic Games signed Aether out. Connect Epic Games again in Settings.";

struct Access {
    token: String,
    account_id: String,
    until: Instant,
}

pub struct Epic {
    http: reqwest::Client,
    /// Kept in memory only.
    access: Mutex<Option<Access>>,
}

impl Default for Epic {
    fn default() -> Self {
        Epic {
            http: super::http_client(),
            access: Mutex::new(None),
        }
    }
}

impl Epic {
    async fn token(&self, params: &[(&str, &str)]) -> Result<TokenAnswer, String> {
        let mut form = vec![("token_type", "eg1")];
        form.extend_from_slice(params);
        let response = self
            .http
            .post(TOKEN_URL)
            .basic_auth(CLIENT_ID, Some(CLIENT_SECRET))
            .form(&form)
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

    /// Saves the (new) refresh token and keeps the access token in memory.
    fn keep(&self, token: &TokenAnswer, display_name: String) -> Result<(), String> {
        // Epic issues a new refresh token each time; the old one stops working.
        save(
            VAULT_ACCOUNT,
            &Credentials {
                refresh_token: token.refresh_token.clone(),
                account_id: token.account_id.clone(),
                display_name,
            },
        )?;
        let life = Duration::from_secs(token.expires_in.saturating_sub(60));
        *self.access.lock().unwrap_or_else(|e| e.into_inner()) = Some(Access {
            token: token.access_token.clone(),
            account_id: token.account_id.clone(),
            until: Instant::now() + life,
        });
        Ok(())
    }

    /// (access token, account id), renewed with the saved refresh token when needed.
    async fn access(&self) -> Result<(String, String), String> {
        if let Some(a) = &*self.access.lock().unwrap_or_else(|e| e.into_inner()) {
            if Instant::now() < a.until {
                return Ok((a.token.clone(), a.account_id.clone()));
            }
        }
        let saved: Credentials =
            load(VAULT_ACCOUNT).ok_or("Epic Games is not connected. Connect it in Settings.")?;
        let token = self
            .token(&[
                ("grant_type", "refresh_token"),
                ("refresh_token", &saved.refresh_token),
            ])
            .await?;
        self.keep(&token, saved.display_name)?;
        Ok((token.access_token, token.account_id))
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
            429 => Err("Epic Games is limiting requests. Try again in a few minutes.".into()),
            s if s >= 400 => Err(UNEXPECTED.into()),
            _ => response.text().await.map_err(|_| UNREACHABLE.to_string()),
        }
    }

    async fn owned(&self, access: &str) -> Result<Vec<Owned>, String> {
        let mut owned = Vec::new();
        let mut cursor: Option<String> = None;
        for _ in 0..MAX_PAGES {
            let mut query = vec![("includeMetadata", "true".to_string())];
            if let Some(c) = &cursor {
                query.push(("cursor", c.clone()));
            }
            let body = self.get(access, LIBRARY_URL, &query).await?;
            let (next, found) = parse_library(&body).ok_or(UNEXPECTED)?;
            owned.extend(found);
            match next {
                Some(n) if Some(&n) != cursor.as_ref() => cursor = Some(n),
                _ => break,
            }
        }
        Ok(owned)
    }

    async fn catalog(
        &self,
        access: &str,
        owned: &[Owned],
    ) -> Result<HashMap<String, Details>, String> {
        let mut by_namespace: HashMap<&str, Vec<&str>> = HashMap::new();
        for o in owned {
            by_namespace
                .entry(&o.namespace)
                .or_default()
                .push(&o.catalog_item_id);
        }
        let requests: Vec<(String, Vec<String>)> = by_namespace
            .into_iter()
            .flat_map(|(ns, ids)| {
                ids.chunks(CATALOG_BATCH)
                    .map(|chunk| {
                        (
                            ns.to_string(),
                            chunk.iter().map(|s| s.to_string()).collect(),
                        )
                    })
                    .collect::<Vec<_>>()
            })
            .collect();
        let answers: Vec<Result<HashMap<String, Details>, String>> = stream::iter(requests)
            .map(|(ns, ids)| async move {
                let mut query: Vec<(&str, String)> = ids.into_iter().map(|id| ("id", id)).collect();
                query.extend([
                    ("includeDLCDetails", "true".to_string()),
                    ("includeMainGameDetails", "true".to_string()),
                    ("country", "US".to_string()),
                    ("locale", "en-US".to_string()),
                ]);
                let body = self
                    .get(access, &format!("{CATALOG_URL}/{ns}/bulk/items"), &query)
                    .await?;
                parse_catalog(&body).ok_or_else(|| UNEXPECTED.to_string())
            })
            .buffer_unordered(PARALLEL)
            .collect()
            .await;
        let mut all = HashMap::new();
        for answer in answers {
            all.extend(answer?);
        }
        Ok(all)
    }

    async fn library(&self) -> Result<Vec<LibraryGame>, String> {
        let (access, account_id) = self.access().await?;
        let owned = self.owned(&access).await?;
        let catalog = self.catalog(&access, &owned).await?;
        // Play time is a bonus: the library still shows without it.
        let playtime = match self
            .get(&access, &format!("{PLAYTIME_URL}/{account_id}/all"), &[])
            .await
        {
            Ok(body) => parse_playtime(&body),
            Err(_) => HashMap::new(),
        };
        Ok(to_games(owned, &catalog, &playtime))
    }
}

#[tauri::command]
pub fn epic_status() -> AccountStatus {
    match load::<Credentials>(VAULT_ACCOUNT) {
        Some(c) => AccountStatus::linked(&c.display_name),
        None => AccountStatus::unlinked(),
    }
}

/// Opens Epic's sign-in page in a Aether window and waits for the user to
/// finish (or close it).
#[tauri::command]
pub async fn epic_link(
    app: AppHandle,
    state: tauri::State<'_, Epic>,
) -> Result<AccountStatus, String> {
    let script = Script {
        on: is_code_page,
        js: READ_CODE_JS,
    };
    let code = Login::open(
        &app,
        LOGIN_LABEL,
        "Epic Games",
        login_url(),
        Some(login_code),
        Some(script),
    )?
    .code()
    .await
    .ok_or("The Epic Games sign-in window was closed before signing in.")?;
    let token = state
        .token(&[("grant_type", "authorization_code"), ("code", &code)])
        .await
        .map_err(|e| {
            if e == SIGNED_OUT {
                "Epic Games did not accept the sign-in. Try again.".to_string()
            } else {
                e
            }
        })?;
    let name = token
        .display_name
        .clone()
        .map(|n| n.trim().to_string())
        .filter(|n| !n.is_empty())
        .unwrap_or_else(|| "Epic Games account".to_string());
    state.keep(&token, name.clone())?;
    Ok(AccountStatus::linked(&name))
}

#[tauri::command]
pub fn epic_unlink(state: tauri::State<'_, Epic>) -> Result<(), String> {
    *state.access.lock().unwrap_or_else(|e| e.into_inner()) = None;
    forget(VAULT_ACCOUNT)
}

#[tauri::command]
pub async fn epic_library(state: tauri::State<'_, Epic>) -> Result<Vec<LibraryGame>, String> {
    state.library().await
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn signs_in_on_epics_own_page_and_ends_on_the_code_page() {
        let url = login_url();
        assert_eq!(url.host_str(), Some("www.epicgames.com"));
        let (_, redirect) = url.query_pairs().find(|(k, _)| k == "redirectUrl").unwrap();
        let redirect = Url::parse(&redirect).unwrap();
        assert!(is_code_page(&redirect));
        assert!(!is_code_page(
            &Url::parse("http://www.epicgames.com/id/api/redirect").unwrap()
        ));
        assert!(!is_code_page(
            &Url::parse("https://evil.example/id/api/redirect").unwrap()
        ));
    }

    #[test]
    fn takes_the_code_only_from_the_reserved_address() {
        let code = |s: &str| login_code(&Url::parse(s).unwrap());
        assert_eq!(
            code("https://nexus.invalid/epic-signed-in?code=0123abcdef").as_deref(),
            Some("0123abcdef")
        );
        assert_eq!(
            code("https://nexus.invalid/epic-signed-in?code=a%26b"),
            None
        );
        assert_eq!(code("https://nexus.invalid/other?code=abc"), None);
        assert_eq!(code("https://evil.example/epic-signed-in?code=abc"), None);
        assert_eq!(code("https://nexus.invalid/epic-signed-in"), None);
    }

    #[test]
    fn reads_tokens() {
        let t = parse_token(r#"{"access_token": "AT", "expires_in": 7200, "expires_at": "2026-01-01T00:00:00.000Z",
            "token_type": "bearer", "refresh_token": "RT", "refresh_expires": 28800, "account_id": "a1b2c3",
            "client_id": "34a02cf8f4414e29b15921876da36f9a", "internal_client": true, "client_service": "launcher",
            "displayName": "Astrala", "app": "launcher", "in_app_id": "a1b2c3"}"#)
        .unwrap();
        assert_eq!(t.display_name.as_deref(), Some("Astrala"));
        assert_eq!((t.account_id.as_str(), t.expires_in), ("a1b2c3", 7200));
        assert!(parse_token(r#"{"errorCode": "errors.com.epicgames.account.oauth.authorization_code_not_found", "numericErrorCode": 18059}"#).is_none());
        assert!(parse_token(r#"{"access_token": "AT", "expires_in": 1, "refresh_token": "RT", "account_id": "../x"}"#).is_none());
    }

    #[test]
    fn reads_library_pages_without_engine_assets() {
        let body = r#"{"responseMetadata": {"nextCursor": "c2", "stateToken": "s"}, "records": [
          {"namespace": "fn", "catalogItemId": "4fe75bbc5a674f4f9b356b5c90567da5", "appName": "Fortnite", "productId": "p", "sandboxName": "Fortnite", "sandboxType": "PUBLIC", "recordType": "APPLICATION"},
          {"namespace": "ue", "catalogItemId": "aaa", "appName": "SomeAsset"},
          {"namespace": "ns2", "catalogItemId": "bbb"},
          {"namespace": "ns3", "catalogItemId": "ccc", "appName": "../bad"}
        ]}"#;
        let (next, owned) = parse_library(body).unwrap();
        assert_eq!(next.as_deref(), Some("c2"));
        assert_eq!(
            owned,
            vec![Owned {
                namespace: "fn".into(),
                catalog_item_id: "4fe75bbc5a674f4f9b356b5c90567da5".into(),
                app_name: "Fortnite".into()
            }]
        );
        let (last, _) = parse_library(r#"{"responseMetadata": {}, "records": []}"#).unwrap();
        assert_eq!(last, None);
    }

    #[test]
    fn reads_catalog_items_and_play_time_into_games() {
        let body = r#"{
          "4fe7": {"id": "4fe7", "title": "Hollow Tide", "namespace": "ht",
            "keyImages": [
              {"type": "DieselGameBoxTall", "url": "https://cdn1.epicgames.com/ht/tall.jpg"},
              {"type": "DieselGameBox", "url": "https://cdn1.epicgames.com/ht/wide.jpg"}],
            "categories": [{"path": "games"}, {"path": "applications"}],
            "customAttributes": {"com.epicgames.app.productSlug": {"type": "STRING", "value": "hollow-tide/home"}},
            "mainGameItem": null},
          "dlc1": {"id": "dlc1", "title": "Hollow Tide Soundtrack", "categories": [{"path": "addons"}],
            "mainGameItem": {"id": "4fe7"}},
          "bad": {"id": "bad", "title": "Odd Slug", "keyImages": [{"type": "DieselGameBox", "url": "http://insecure/x.jpg"}],
            "customAttributes": {"com.epicgames.app.productSlug": {"value": "../x"}}}
        }"#;
        let catalog = parse_catalog(body).unwrap();
        assert_eq!(catalog.len(), 2);
        assert_eq!(
            catalog["4fe7"],
            Details {
                title: "Hollow Tide".into(),
                cover_url: Some("https://cdn1.epicgames.com/ht/wide.jpg".into()),
                page_slug: Some("hollow-tide".into()),
            }
        );
        assert_eq!(catalog["bad"].page_slug, None);
        assert_eq!(catalog["bad"].cover_url, None);

        let playtime = parse_playtime(
            r#"[{"accountId": "a1", "artifactId": "Hollow", "totalTime": 7260}, {"artifactId": "x", "totalTime": 30}]"#,
        );
        assert_eq!(playtime["Hollow"], 121);
        let owned = |app: &str, id: &str| Owned {
            namespace: "ht".into(),
            catalog_item_id: id.into(),
            app_name: app.into(),
        };
        let games = to_games(
            vec![
                owned("Hollow", "4fe7"),
                owned("Hollow", "4fe7"),
                owned("Sound", "dlc1"),
            ],
            &catalog,
            &playtime,
        );
        assert_eq!(
            games,
            vec![LibraryGame {
                product_id: "Hollow".into(),
                page_id: Some("hollow-tide".into()),
                title: "Hollow Tide".into(),
                cover_url: Some("https://cdn1.epicgames.com/ht/wide.jpg".into()),
                playtime_minutes: 121,
                ..Default::default()
            }]
        );
    }
}

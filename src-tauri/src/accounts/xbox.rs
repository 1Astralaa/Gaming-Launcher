//! Xbox and PC Game Pass through Microsoft's documented sign-in (device code
//! flow) and Xbox Live's title history. Microsoft requires an app
//! registration: its public client id is set at build time with
//! `NEXUS_XBOX_CLIENT_ID` (not a secret). Without one, Xbox shows as not set
//! up. The user enters a short code on Microsoft's own page in a Aether window;
//! Aether keeps the refresh token in the credential store.
//!
//! Xbox Live lists the PC games an account has played (with achievement
//! counts and the last time played), not every game it could play.

use super::login::Login;
use super::{forget, load, save, AccountStatus, LibraryGame};
use serde::{Deserialize, Serialize};
use serde_json::json;
use std::sync::Mutex;
use std::time::{Duration, Instant};
use tauri::{AppHandle, Url};

const AUTHORITY: &str = "https://login.microsoftonline.com/consumers/oauth2/v2.0";
const SCOPE: &str = "XboxLive.signin offline_access";
const XBL_URL: &str = "https://user.auth.xboxlive.com/user/authenticate";
const XSTS_URL: &str = "https://xsts.auth.xboxlive.com/xsts/authorize";
const TITLEHUB: &str = "https://titlehub.xboxlive.com";
const VAULT_ACCOUNT: &str = "xbox";
const LOGIN_LABEL: &str = "xbox-login";
/// Xbox Live tokens last longer; renewing hourly keeps the window small.
const XSTS_LIFE: Duration = Duration::from_secs(60 * 60);

/// The app registration's public client id, when this build has one.
fn client_id() -> Option<&'static str> {
    option_env!("NEXUS_XBOX_CLIENT_ID").filter(|id| is_guid(id))
}

fn is_guid(id: &str) -> bool {
    id.len() == 36
        && id.char_indices().all(|(i, c)| {
            if matches!(i, 8 | 13 | 18 | 23) {
                c == '-'
            } else {
                c.is_ascii_hexdigit()
            }
        })
}

#[derive(Serialize, Deserialize, Clone)]
struct Credentials {
    refresh_token: String,
    gamertag: String,
    xuid: String,
}

/// The code the user types on Microsoft's page.
#[derive(Serialize, Debug, PartialEq, Eq)]
#[serde(rename_all = "camelCase")]
pub struct SignInCode {
    user_code: String,
    verification_uri: String,
    expires_in: u64,
}

#[derive(Deserialize)]
struct DeviceCode {
    device_code: String,
    user_code: String,
    verification_uri: String,
    expires_in: u64,
    #[serde(default = "five")]
    interval: u64,
}

fn five() -> u64 {
    5
}

const SIGN_IN_HOSTS: [&str; 5] = [
    "www.microsoft.com",
    "microsoft.com",
    "login.microsoft.com",
    "login.microsoftonline.com",
    "login.live.com",
];

fn parse_device_code(body: &str) -> Option<DeviceCode> {
    let code: DeviceCode = serde_json::from_str(body).ok()?;
    let url = Url::parse(&code.verification_uri).ok()?;
    let ok = url.scheme() == "https"
        && url.host_str().is_some_and(|h| SIGN_IN_HOSTS.contains(&h))
        && !code.device_code.is_empty()
        && !code.user_code.is_empty()
        && code.user_code.len() <= 16
        && code.user_code.bytes().all(|b| b.is_ascii_alphanumeric());
    ok.then_some(code)
}

#[derive(Deserialize)]
struct MsToken {
    access_token: String,
    refresh_token: String,
}

#[derive(Debug, PartialEq, Eq)]
enum Poll {
    Waiting,
    SlowDown,
    Done(String, String),
    Failed(&'static str),
}

/// Microsoft's answer while the user is still entering the code.
fn parse_poll(body: &str) -> Poll {
    if let Ok(t) = serde_json::from_str::<MsToken>(body) {
        if !t.access_token.is_empty() && !t.refresh_token.is_empty() {
            return Poll::Done(t.access_token, t.refresh_token);
        }
    }
    #[derive(Deserialize)]
    struct Failure {
        #[serde(default)]
        error: String,
    }
    match serde_json::from_str::<Failure>(body)
        .map(|f| f.error)
        .as_deref()
    {
        Ok("authorization_pending") => Poll::Waiting,
        Ok("slow_down") => Poll::SlowDown,
        Ok("authorization_declined") => {
            Poll::Failed("The sign-in was declined on Microsoft's page.")
        }
        Ok("expired_token") => Poll::Failed(EXPIRED),
        _ => Poll::Failed(UNEXPECTED),
    }
}

#[derive(Deserialize)]
#[serde(rename_all = "PascalCase")]
struct XblAnswer {
    token: String,
    display_claims: Claims,
}

#[derive(Deserialize)]
struct Claims {
    #[serde(default)]
    xui: Vec<UserClaim>,
}

#[derive(Deserialize)]
struct UserClaim {
    #[serde(default)]
    uhs: String,
    #[serde(default)]
    xid: Option<String>,
    #[serde(default)]
    gtg: Option<String>,
}

fn parse_xbl(body: &str) -> Option<String> {
    let a: XblAnswer = serde_json::from_str(body).ok()?;
    (!a.token.is_empty() && a.display_claims.xui.iter().any(|c| !c.uhs.is_empty()))
        .then_some(a.token)
}

#[derive(Debug, PartialEq, Eq)]
struct Xsts {
    /// The value of the Authorization header Xbox Live services expect.
    header: String,
    xuid: String,
    gamertag: String,
}

fn parse_xsts(body: &str) -> Option<Xsts> {
    let a: XblAnswer = serde_json::from_str(body).ok()?;
    let claim = a.display_claims.xui.into_iter().next()?;
    let xuid = claim
        .xid
        .filter(|x| !x.is_empty() && x.bytes().all(|b| b.is_ascii_digit()))?;
    let uhs_ok = !claim.uhs.is_empty() && !claim.uhs.contains([';', '\r', '\n']);
    (uhs_ok && !a.token.is_empty()).then(|| Xsts {
        header: format!("XBL3.0 x={};{}", claim.uhs, a.token),
        xuid,
        gamertag: claim
            .gtg
            .filter(|g| !g.trim().is_empty())
            .unwrap_or_else(|| "Xbox player".into()),
    })
}

/// Why Xbox Live refused the account (its documented `XErr` codes).
fn xsts_refusal(body: &str) -> &'static str {
    #[derive(Deserialize)]
    struct Refusal {
        #[serde(rename = "XErr", default)]
        xerr: u64,
    }
    match serde_json::from_str::<Refusal>(body).map(|r| r.xerr) {
        Ok(2148916233) => "This Microsoft account has no Xbox profile yet. Sign in once at xbox.com to create one, then try again.",
        Ok(2148916235) => "Xbox Live is not available in this account's country or region.",
        Ok(2148916236) | Ok(2148916237) => "This account needs adult verification on xbox.com before it can sign in.",
        Ok(2148916238) => "This is a child account. An adult needs to add it to a Microsoft family group first.",
        _ => UNEXPECTED,
    }
}

#[derive(Deserialize)]
#[serde(rename_all = "camelCase")]
struct TitleList {
    #[serde(default)]
    titles: Vec<Title>,
}

#[derive(Deserialize)]
#[serde(rename_all = "camelCase")]
struct Title {
    #[serde(default)]
    title_id: String,
    #[serde(default)]
    pfn: Option<String>,
    #[serde(default)]
    name: String,
    #[serde(default, rename = "type")]
    kind: String,
    #[serde(default)]
    devices: Vec<String>,
    #[serde(default)]
    display_image: Option<String>,
    #[serde(default)]
    achievement: Option<TitleAchievements>,
    #[serde(default)]
    title_history: Option<History>,
    #[serde(default)]
    game_pass: Option<GamePass>,
    #[serde(default)]
    detail: Option<Detail>,
}

#[derive(Deserialize)]
#[serde(rename_all = "camelCase")]
struct TitleAchievements {
    #[serde(default)]
    current_achievements: u32,
    #[serde(default)]
    total_achievements: u32,
}

#[derive(Deserialize)]
#[serde(rename_all = "camelCase")]
struct History {
    #[serde(default)]
    last_time_played: Option<String>,
}

#[derive(Deserialize)]
#[serde(rename_all = "camelCase")]
struct GamePass {
    #[serde(default)]
    is_game_pass: bool,
}

#[derive(Deserialize)]
struct Detail {
    #[serde(default)]
    availabilities: Vec<Availability>,
}

#[derive(Deserialize)]
struct Availability {
    #[serde(default, rename = "ProductId", alias = "productId")]
    product_id: String,
}

/// Microsoft Store ids: 12 capital letters and digits, such as 9NBLGGH4R2R6.
fn store_id(id: &str) -> bool {
    id.len() == 12
        && id
            .bytes()
            .all(|b| b.is_ascii_uppercase() || b.is_ascii_digit())
}

fn package_name(pfn: &str) -> Option<String> {
    let name = pfn.split('_').next()?;
    (!name.is_empty()
        && name.len() <= 128
        && name
            .bytes()
            .all(|b| b.is_ascii_alphanumeric() || matches!(b, b'.' | b'-')))
    .then(|| name.to_string())
}

/// PC games from the title history. Installed-game detection knows Xbox games
/// by package name, so that is the product id when there is one.
fn parse_titles(body: &str) -> Option<Vec<LibraryGame>> {
    let list: TitleList = serde_json::from_str(body).ok()?;
    Some(
        list.titles
            .into_iter()
            .filter(|t| t.kind == "Game" && !t.name.trim().is_empty())
            .filter(|t| t.devices.iter().any(|d| d == "PC" || d == "Win32"))
            .filter_map(|t| {
                let product_id = t.pfn.as_deref().and_then(package_name).or_else(|| {
                    (!t.title_id.is_empty() && t.title_id.bytes().all(|b| b.is_ascii_digit()))
                        .then(|| t.title_id.clone())
                })?;
                let page_id = t
                    .detail
                    .iter()
                    .flat_map(|d| &d.availabilities)
                    .map(|a| a.product_id.as_str())
                    .find(|id| store_id(id))
                    .map(str::to_string);
                // Xbox Live gives image links as http; the same hosts serve https.
                let cover_url = t
                    .display_image
                    .map(|u| match u.strip_prefix("http://") {
                        Some(rest) => format!("https://{rest}"),
                        None => u,
                    })
                    .filter(|u| u.starts_with("https://"));
                let (unlocked, total) = t
                    .achievement
                    .map(|a| {
                        (
                            a.current_achievements.min(a.total_achievements),
                            a.total_achievements,
                        )
                    })
                    .unwrap_or((0, 0));
                Some(LibraryGame {
                    product_id,
                    page_id,
                    title: t.name.trim().to_string(),
                    cover_url,
                    playtime_minutes: 0,
                    last_played_at: t
                        .title_history
                        .and_then(|h| h.last_time_played)
                        .filter(|d| d.len() <= 40 && d.starts_with(|c: char| c.is_ascii_digit())),
                    achievements_unlocked: unlocked,
                    achievements_total: total,
                    via_subscription: t.game_pass.is_some_and(|g| g.is_game_pass),
                })
            })
            .collect(),
    )
}

const UNREACHABLE: &str = "Could not reach Xbox. Check your internet connection.";
const UNEXPECTED: &str = "Xbox sent an unexpected answer. Try again later.";
const SIGNED_OUT: &str = "Xbox signed Aether out. Connect Xbox again in Settings.";
const EXPIRED: &str = "The sign-in code expired. Choose Sign in with Microsoft again.";
const NOT_SET_UP: &str = "Xbox sign-in is not set up in this Aether build yet.";

struct Pending {
    device_code: String,
    interval: u64,
    until: Instant,
    window: Login,
}

struct Access {
    header: String,
    xuid: String,
    until: Instant,
}

pub struct Xbox {
    http: reqwest::Client,
    pending: Mutex<Option<Pending>>,
    /// Kept in memory only.
    access: Mutex<Option<Access>>,
}

impl Default for Xbox {
    fn default() -> Self {
        Xbox {
            http: super::http_client(),
            pending: Mutex::new(None),
            access: Mutex::new(None),
        }
    }
}

impl Xbox {
    async fn post_form(&self, url: &str, form: &[(&str, &str)]) -> Result<(u16, String), String> {
        let response = self
            .http
            .post(url)
            .form(form)
            .send()
            .await
            .map_err(|_| UNREACHABLE.to_string())?;
        let status = response.status().as_u16();
        let body = response.text().await.map_err(|_| UNREACHABLE.to_string())?;
        Ok((status, body))
    }

    async fn post_json(&self, url: &str, body: serde_json::Value) -> Result<(u16, String), String> {
        let response = self
            .http
            .post(url)
            .header("x-xbl-contract-version", "1")
            .json(&body)
            .send()
            .await
            .map_err(|_| UNREACHABLE.to_string())?;
        let status = response.status().as_u16();
        let body = response.text().await.map_err(|_| UNREACHABLE.to_string())?;
        Ok((status, body))
    }

    /// Microsoft token → Xbox Live user token → XSTS token for Xbox Live services.
    async fn xbox_live(&self, ms_access: &str) -> Result<Xsts, String> {
        let (_, body) = self
            .post_json(
                XBL_URL,
                json!({
                    "Properties": {
                        "AuthMethod": "RPS",
                        "SiteName": "user.auth.xboxlive.com",
                        "RpsTicket": format!("d={ms_access}")
                    },
                    "RelyingParty": "http://auth.xboxlive.com",
                    "TokenType": "JWT"
                }),
            )
            .await?;
        let user_token = parse_xbl(&body).ok_or(UNEXPECTED)?;
        let (status, body) = self
            .post_json(
                XSTS_URL,
                json!({
                    "Properties": { "SandboxId": "RETAIL", "UserTokens": [user_token] },
                    "RelyingParty": "http://xboxlive.com",
                    "TokenType": "JWT"
                }),
            )
            .await?;
        if status == 401 {
            return Err(xsts_refusal(&body).into());
        }
        parse_xsts(&body).ok_or_else(|| UNEXPECTED.into())
    }

    fn keep(&self, refresh_token: String, xsts: &Xsts) -> Result<(), String> {
        // Microsoft may issue a new refresh token each time; keep the latest.
        save(
            VAULT_ACCOUNT,
            &Credentials {
                refresh_token,
                gamertag: xsts.gamertag.clone(),
                xuid: xsts.xuid.clone(),
            },
        )?;
        *self.access.lock().unwrap_or_else(|e| e.into_inner()) = Some(Access {
            header: xsts.header.clone(),
            xuid: xsts.xuid.clone(),
            until: Instant::now() + XSTS_LIFE,
        });
        Ok(())
    }

    /// (Authorization header, xuid), renewed with the saved refresh token when needed.
    async fn access(&self) -> Result<(String, String), String> {
        if let Some(a) = &*self.access.lock().unwrap_or_else(|e| e.into_inner()) {
            if Instant::now() < a.until {
                return Ok((a.header.clone(), a.xuid.clone()));
            }
        }
        let client = client_id().ok_or(NOT_SET_UP)?;
        let saved: Credentials =
            load(VAULT_ACCOUNT).ok_or("Xbox is not connected. Connect it in Settings.")?;
        let (status, body) = self
            .post_form(
                &format!("{AUTHORITY}/token"),
                &[
                    ("client_id", client),
                    ("grant_type", "refresh_token"),
                    ("refresh_token", &saved.refresh_token),
                    ("scope", SCOPE),
                ],
            )
            .await?;
        let token = match serde_json::from_str::<MsToken>(&body) {
            Ok(t) if !t.access_token.is_empty() => t,
            _ if (400..500).contains(&status) => return Err(SIGNED_OUT.into()),
            _ => return Err(UNEXPECTED.into()),
        };
        let xsts = self.xbox_live(&token.access_token).await?;
        self.keep(token.refresh_token, &xsts)?;
        Ok((xsts.header, xsts.xuid))
    }

    async fn library(&self) -> Result<Vec<LibraryGame>, String> {
        let (header, xuid) = self.access().await?;
        let url = format!(
            "{TITLEHUB}/users/xuid({xuid})/titles/titlehistory/decoration/achievement,image,detail"
        );
        let response = self
            .http
            .get(url)
            .header("Authorization", header)
            .header("x-xbl-contract-version", "2")
            .header("Accept-Language", "en-US")
            .send()
            .await
            .map_err(|_| UNREACHABLE.to_string())?;
        match response.status().as_u16() {
            401 | 403 => Err(SIGNED_OUT.into()),
            429 => Err("Xbox is limiting requests. Try again in a few minutes.".into()),
            s if s >= 400 => Err(UNEXPECTED.into()),
            _ => {
                let body = response.text().await.map_err(|_| UNREACHABLE.to_string())?;
                parse_titles(&body).ok_or_else(|| UNEXPECTED.into())
            }
        }
    }

    fn take_pending(&self) -> Option<Pending> {
        self.pending
            .lock()
            .unwrap_or_else(|e| e.into_inner())
            .take()
    }
}

/// Whether this build can sign in to Xbox (it has a client id).
#[tauri::command]
pub fn xbox_ready() -> bool {
    client_id().is_some()
}

#[tauri::command]
pub fn xbox_status() -> AccountStatus {
    match load::<Credentials>(VAULT_ACCOUNT) {
        Some(c) => AccountStatus::linked(&c.gamertag),
        None => AccountStatus::unlinked(),
    }
}

/// Asks Microsoft for a sign-in code and opens Microsoft's page for it in a
/// Aether window. `xbox_link_finish` then waits for the user.
#[tauri::command]
pub async fn xbox_link_start(
    app: AppHandle,
    state: tauri::State<'_, Xbox>,
) -> Result<SignInCode, String> {
    let client = client_id().ok_or(NOT_SET_UP)?;
    if let Some(old) = state.take_pending() {
        old.window.close();
    }
    let (_, body) = state
        .post_form(
            &format!("{AUTHORITY}/devicecode"),
            &[("client_id", client), ("scope", SCOPE)],
        )
        .await?;
    let code = parse_device_code(&body).ok_or(UNEXPECTED)?;
    let start = Url::parse(&code.verification_uri).map_err(|_| UNEXPECTED.to_string())?;
    let window = Login::open(&app, LOGIN_LABEL, "Xbox", start, None, None)?;
    *state.pending.lock().unwrap_or_else(|e| e.into_inner()) = Some(Pending {
        device_code: code.device_code,
        interval: code.interval.clamp(1, 60),
        until: Instant::now() + Duration::from_secs(code.expires_in),
        window,
    });
    Ok(SignInCode {
        user_code: code.user_code,
        verification_uri: code.verification_uri,
        expires_in: code.expires_in,
    })
}

/// Waits until the user has entered the code (or closed the window).
#[tauri::command]
pub async fn xbox_link_finish(state: tauri::State<'_, Xbox>) -> Result<AccountStatus, String> {
    let client = client_id().ok_or(NOT_SET_UP)?;
    let mut pending = state
        .take_pending()
        .ok_or("Choose Sign in with Microsoft to start.")?;
    let (access, refresh) = loop {
        if pending.window.closed() {
            return Err("The Microsoft sign-in window was closed before signing in.".into());
        }
        if Instant::now() >= pending.until {
            pending.window.close();
            return Err(EXPIRED.into());
        }
        tokio::time::sleep(Duration::from_secs(pending.interval)).await;
        if pending.window.closed() {
            return Err("The Microsoft sign-in window was closed before signing in.".into());
        }
        let (_, body) = state
            .post_form(
                &format!("{AUTHORITY}/token"),
                &[
                    ("client_id", client),
                    ("grant_type", "urn:ietf:params:oauth:grant-type:device_code"),
                    ("device_code", &pending.device_code),
                ],
            )
            .await?;
        match parse_poll(&body) {
            Poll::Waiting => {}
            Poll::SlowDown => pending.interval = (pending.interval + 5).min(60),
            Poll::Done(access, refresh) => break (access, refresh),
            Poll::Failed(message) => {
                pending.window.close();
                return Err(message.into());
            }
        }
    };
    pending.window.close();
    let xsts = state.xbox_live(&access).await?;
    state.keep(refresh, &xsts)?;
    Ok(AccountStatus::linked(&xsts.gamertag))
}

/// Stops a sign-in that is under way.
#[tauri::command]
pub fn xbox_link_cancel(state: tauri::State<'_, Xbox>) {
    if let Some(p) = state.take_pending() {
        p.window.close();
    }
}

#[tauri::command]
pub fn xbox_unlink(state: tauri::State<'_, Xbox>) -> Result<(), String> {
    *state.access.lock().unwrap_or_else(|e| e.into_inner()) = None;
    forget(VAULT_ACCOUNT)
}

#[tauri::command]
pub async fn xbox_library(state: tauri::State<'_, Xbox>) -> Result<Vec<LibraryGame>, String> {
    state.library().await
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn accepts_only_guid_client_ids() {
        assert!(is_guid("0f1e2d3c-4b5a-6978-8796-a5b4c3d2e1f0"));
        assert!(!is_guid("0f1e2d3c4b5a69788796a5b4c3d2e1f0"));
        assert!(!is_guid("0f1e2d3c-4b5a-6978-8796-a5b4c3d2e1fz"));
    }

    #[test]
    fn reads_device_codes_for_microsofts_own_page_only() {
        let body = |uri: &str| {
            format!(
                r#"{{"user_code": "ABCD1234", "device_code": "DC", "verification_uri": "{uri}", "expires_in": 900, "interval": 5, "message": "To sign in…"}}"#
            )
        };
        let code = parse_device_code(&body("https://www.microsoft.com/link")).unwrap();
        assert_eq!((code.user_code.as_str(), code.interval), ("ABCD1234", 5));
        assert!(parse_device_code(&body("https://evil.example/link")).is_none());
        assert!(parse_device_code(&body("http://www.microsoft.com/link")).is_none());
        assert!(parse_device_code(r#"{"user_code": "A B", "device_code": "D", "verification_uri": "https://microsoft.com/devicelogin", "expires_in": 9}"#).is_none());
    }

    #[test]
    fn reads_polling_answers() {
        assert_eq!(
            parse_poll(r#"{"error": "authorization_pending", "error_description": "…"}"#),
            Poll::Waiting
        );
        assert_eq!(parse_poll(r#"{"error": "slow_down"}"#), Poll::SlowDown);
        assert_eq!(
            parse_poll(r#"{"error": "expired_token"}"#),
            Poll::Failed(EXPIRED)
        );
        assert_eq!(
            parse_poll(
                r#"{"token_type": "Bearer", "scope": "XboxLive.signin", "expires_in": 3600, "access_token": "AT", "refresh_token": "RT"}"#
            ),
            Poll::Done("AT".into(), "RT".into())
        );
        assert_eq!(parse_poll("<html>"), Poll::Failed(UNEXPECTED));
    }

    #[test]
    fn reads_xbox_live_tokens_and_refusals() {
        assert_eq!(
            parse_xbl(r#"{"IssueInstant": "2026-01-01T00:00:00Z", "NotAfter": "2026-01-15T00:00:00Z", "Token": "UT", "DisplayClaims": {"xui": [{"uhs": "1234"}]}}"#).as_deref(),
            Some("UT")
        );
        assert_eq!(
            parse_xsts(
                r#"{"Token": "XT", "DisplayClaims": {"xui": [{"gtg": "Astrala", "xid": "2533274800000000", "uhs": "1234", "agg": "Adult", "usr": "234", "prv": "184"}]}}"#
            ),
            Some(Xsts {
                header: "XBL3.0 x=1234;XT".into(),
                xuid: "2533274800000000".into(),
                gamertag: "Astrala".into()
            })
        );
        assert_eq!(
            parse_xsts(
                r#"{"Token": "XT", "DisplayClaims": {"xui": [{"uhs": "1;2", "xid": "1"}]}}"#
            ),
            None
        );
        assert_eq!(
            parse_xsts(r#"{"Token": "XT", "DisplayClaims": {"xui": [{"uhs": "1", "xid": "x1"}]}}"#),
            None
        );
        assert!(xsts_refusal(r#"{"Identity": "0", "XErr": 2148916233, "Message": "", "Redirect": "https://start.ui.xboxlive.com/CreateAccount"}"#).contains("no Xbox profile"));
        assert_eq!(xsts_refusal("{}"), UNEXPECTED);
    }

    #[test]
    fn reads_pc_games_from_the_title_history() {
        let body = r#"{"xuid": "2533274800000000", "titles": [
          {"titleId": "1659804324", "pfn": "Microsoft.SunriseBaseGame_8wekyb3d8bbwe", "name": "Sea of Thieves",
           "type": "Game", "devices": ["XboxOne", "PC", "XboxSeries"],
           "displayImage": "http://store-images.s-microsoft.com/image/apps.1.png",
           "achievement": {"currentAchievements": 12, "totalAchievements": 220, "currentGamerscore": 120, "totalGamerscore": 5000, "progressPercentage": 2.0},
           "titleHistory": {"lastTimePlayed": "2026-11-30T20:15:00.1234567Z", "visible": true, "canHide": false},
           "gamePass": {"isGamePass": true},
           "detail": {"availabilities": [{"Actions": ["Details"], "AvailabilityId": "x", "ProductId": "9P2N57MC619K"}]}},
          {"titleId": "123", "pfn": null, "name": "Console Only", "type": "Game", "devices": ["XboxOne"]},
          {"titleId": "456", "pfn": "Microsoft.App_8wekyb3d8bbwe", "name": "An App", "type": "App", "devices": ["PC"]},
          {"titleId": "789", "name": "Win32 Game", "type": "Game", "devices": ["Win32"], "displayImage": "ftp://x"}
        ]}"#;
        let games = parse_titles(body).unwrap();
        assert_eq!(
            games,
            vec![
                LibraryGame {
                    product_id: "Microsoft.SunriseBaseGame".into(),
                    page_id: Some("9P2N57MC619K".into()),
                    title: "Sea of Thieves".into(),
                    cover_url: Some("https://store-images.s-microsoft.com/image/apps.1.png".into()),
                    playtime_minutes: 0,
                    last_played_at: Some("2026-11-30T20:15:00.1234567Z".into()),
                    achievements_unlocked: 12,
                    achievements_total: 220,
                    via_subscription: true,
                },
                LibraryGame {
                    product_id: "789".into(),
                    title: "Win32 Game".into(),
                    ..Default::default()
                },
            ]
        );
    }
}

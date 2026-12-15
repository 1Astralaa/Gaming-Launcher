//! Steam Web API responses and how they map to what Aether shows. Parsing is
//! kept apart from HTTP so it can be tested with recorded responses.
//!
//! Endpoints (documented at partner.steamgames.com/doc/webapi):
//! - IPlayerService/GetOwnedGames/v1
//! - ISteamUserStats/GetPlayerAchievements/v1
//! - ISteamUser/GetPlayerSummaries/v2
//! - ISteamUser/ResolveVanityURL/v1

use serde::{Deserialize, Serialize};

/// A game in the user's Steam library, as sent to the UI.
#[derive(Debug, Clone, PartialEq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct SteamGame {
    pub app_id: String,
    pub title: String,
    pub playtime_minutes: u32,
    /// Unix seconds, or None if never played.
    pub last_played: Option<u64>,
    pub achievements_unlocked: u32,
    pub achievements_total: u32,
}

/// One achievement, as sent to the UI.
#[derive(Debug, Clone, PartialEq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct SteamAchievement {
    pub id: String,
    pub name: String,
    pub description: String,
    /// Unix seconds, or None while locked.
    pub unlocked_at: Option<u64>,
}

/// A raw owned-games entry.
#[derive(Debug, Clone, Deserialize)]
pub struct OwnedGame {
    pub appid: u32,
    #[serde(default)]
    pub name: String,
    #[serde(default)]
    pub playtime_forever: u32,
    #[serde(default)]
    pub rtime_last_played: u64,
    #[serde(default)]
    pub has_community_visible_stats: bool,
}

#[derive(Deserialize)]
struct OwnedEnvelope {
    response: OwnedResponse,
}

#[derive(Deserialize)]
struct OwnedResponse {
    game_count: Option<u32>,
    games: Option<Vec<OwnedGame>>,
}

#[derive(Debug, PartialEq)]
pub enum OwnedError {
    /// Steam answers with an empty object when game details are not public.
    Private,
    Malformed,
}

pub fn parse_owned(body: &str) -> Result<Vec<OwnedGame>, OwnedError> {
    let env: OwnedEnvelope = serde_json::from_str(body).map_err(|_| OwnedError::Malformed)?;
    match (env.response.games, env.response.game_count) {
        (Some(games), _) => Ok(games.into_iter().filter(|g| !g.name.is_empty()).collect()),
        (None, Some(0)) => Ok(Vec::new()),
        (None, _) => Err(OwnedError::Private),
    }
}

#[derive(Deserialize)]
struct StatsEnvelope {
    playerstats: PlayerStats,
}

#[derive(Deserialize)]
struct PlayerStats {
    #[serde(default)]
    success: bool,
    #[serde(default)]
    achievements: Vec<RawAchievement>,
}

#[derive(Deserialize)]
struct RawAchievement {
    apiname: String,
    #[serde(default)]
    achieved: u8,
    #[serde(default)]
    unlocktime: u64,
    name: Option<String>,
    description: Option<String>,
}

/// Achievements for one game. Games without stats (Steam answers
/// `success: false`, often with HTTP 400) simply have none.
pub fn parse_achievements(body: &str) -> Option<Vec<SteamAchievement>> {
    let env: StatsEnvelope = serde_json::from_str(body).ok()?;
    if !env.playerstats.success {
        return Some(Vec::new());
    }
    Some(
        env.playerstats
            .achievements
            .into_iter()
            .map(|a| SteamAchievement {
                name: a
                    .name
                    .filter(|n| !n.is_empty())
                    .unwrap_or_else(|| a.apiname.clone()),
                description: a.description.unwrap_or_default(),
                unlocked_at: (a.achieved == 1).then_some(a.unlocktime).filter(|&t| t > 0),
                id: a.apiname,
            })
            .collect(),
    )
}

pub fn counts(achievements: &[SteamAchievement]) -> (u32, u32) {
    let unlocked = achievements
        .iter()
        .filter(|a| a.unlocked_at.is_some())
        .count();
    (
        u32::try_from(unlocked).unwrap_or(u32::MAX),
        u32::try_from(achievements.len()).unwrap_or(u32::MAX),
    )
}

pub fn to_game(owned: &OwnedGame, achievements: (u32, u32)) -> SteamGame {
    SteamGame {
        app_id: owned.appid.to_string(),
        title: owned.name.clone(),
        playtime_minutes: owned.playtime_forever,
        last_played: (owned.rtime_last_played > 0).then_some(owned.rtime_last_played),
        achievements_unlocked: achievements.0,
        achievements_total: achievements.1,
    }
}

#[derive(Deserialize)]
struct SummariesEnvelope {
    response: Summaries,
}

#[derive(Deserialize)]
struct Summaries {
    #[serde(default)]
    players: Vec<Summary>,
}

#[derive(Deserialize)]
struct Summary {
    steamid: String,
    #[serde(default)]
    personaname: String,
}

/// Display name for a Steam ID, or None if Steam does not know the account.
pub fn parse_persona(body: &str, steam_id: &str) -> Option<String> {
    let env: SummariesEnvelope = serde_json::from_str(body).ok()?;
    env.response
        .players
        .into_iter()
        .find(|p| p.steamid == steam_id)
        .map(|p| p.personaname)
}

#[derive(Deserialize)]
struct VanityEnvelope {
    response: Vanity,
}

#[derive(Deserialize)]
struct Vanity {
    success: u8,
    steamid: Option<String>,
}

/// Steam ID for a custom profile name, or None if there is no such profile.
pub fn parse_vanity(body: &str) -> Option<String> {
    let env: VanityEnvelope = serde_json::from_str(body).ok()?;
    if env.response.success != 1 {
        return None;
    }
    env.response.steamid.filter(|id| is_steam_id(id))
}

/// A 64-bit Steam ID for an individual account: 17 digits starting 7656119.
pub fn is_steam_id(s: &str) -> bool {
    s.len() == 17 && s.starts_with("7656119") && s.bytes().all(|b| b.is_ascii_digit())
}

/// Web API keys are 32 hexadecimal characters.
pub fn is_api_key(s: &str) -> bool {
    s.len() == 32 && s.bytes().all(|b| b.is_ascii_hexdigit())
}

/// What the user typed to identify their profile.
#[derive(Debug, PartialEq)]
pub enum ProfileInput {
    Id(String),
    Vanity(String),
}

/// Accepts a Steam ID, a profile link (`/profiles/<id>` or `/id/<name>`) or a custom profile name.
pub fn parse_profile(input: &str) -> Option<ProfileInput> {
    let trimmed = input.trim().trim_end_matches('/');
    let rest = trimmed
        .strip_prefix("https://")
        .or_else(|| trimmed.strip_prefix("http://"))
        .unwrap_or(trimmed);
    let rest = rest.strip_prefix("steamcommunity.com/").unwrap_or(rest);
    let vanity_ok = |s: &str| {
        (2..=32).contains(&s.len())
            && s.bytes()
                .all(|b| b.is_ascii_alphanumeric() || b == b'_' || b == b'-')
    };
    if let Some(id) = rest.strip_prefix("profiles/") {
        return is_steam_id(id).then(|| ProfileInput::Id(id.to_string()));
    }
    if let Some(name) = rest.strip_prefix("id/") {
        return vanity_ok(name).then(|| ProfileInput::Vanity(name.to_string()));
    }
    if is_steam_id(rest) {
        return Some(ProfileInput::Id(rest.to_string()));
    }
    vanity_ok(rest).then(|| ProfileInput::Vanity(rest.to_string()))
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn reads_owned_games() {
        let body = r#"{"response":{"game_count":2,"games":[
            {"appid":620,"name":"Portal 2","playtime_forever":1234,"rtime_last_played":1733000000,"has_community_visible_stats":true,"img_icon_url":"x"},
            {"appid":70,"name":"Half-Life","playtime_forever":0,"rtime_last_played":0}
        ]}}"#;
        let games = parse_owned(body).unwrap();
        assert_eq!(games.len(), 2);
        assert!(games[0].has_community_visible_stats);
        let game = to_game(&games[1], (0, 0));
        assert_eq!(game.app_id, "70");
        assert_eq!(game.last_played, None);
        assert_eq!(to_game(&games[0], (3, 51)).achievements_total, 51);
    }

    #[test]
    fn tells_a_private_library_from_an_empty_one() {
        assert_eq!(
            parse_owned(r#"{"response":{}}"#).unwrap_err(),
            OwnedError::Private
        );
        assert!(parse_owned(r#"{"response":{"game_count":0}}"#)
            .unwrap()
            .is_empty());
        assert_eq!(parse_owned("<html>").unwrap_err(), OwnedError::Malformed);
    }

    #[test]
    fn reads_achievements_and_counts_unlocks() {
        let body = r#"{"playerstats":{"steamID":"76561197960287930","gameName":"Portal 2","success":true,
            "achievements":[
              {"apiname":"ACH_WAKE_UP","achieved":1,"unlocktime":1700000000,"name":"Wake Up Call","description":"Survive the manual override"},
              {"apiname":"ACH_LASER","achieved":0,"unlocktime":0,"name":"You Monster","description":""},
              {"apiname":"ACH_HIDDEN","achieved":1,"unlocktime":1700000100}
            ]}}"#;
        let list = parse_achievements(body).unwrap();
        assert_eq!(list[0].name, "Wake Up Call");
        assert_eq!(list[0].unlocked_at, Some(1_700_000_000));
        assert_eq!(list[1].unlocked_at, None);
        assert_eq!(list[2].name, "ACH_HIDDEN");
        assert_eq!(counts(&list), (2, 3));
    }

    #[test]
    fn treats_games_without_stats_as_having_no_achievements() {
        let body = r#"{"playerstats":{"error":"Requested app has no stats","success":false}}"#;
        assert_eq!(parse_achievements(body), Some(Vec::new()));
        assert_eq!(parse_achievements("nope"), None);
    }

    #[test]
    fn reads_names_and_custom_profile_names() {
        let summaries = r#"{"response":{"players":[{"steamid":"76561197960287930","personaname":"Rabscuttle"}]}}"#;
        assert_eq!(
            parse_persona(summaries, "76561197960287930").as_deref(),
            Some("Rabscuttle")
        );
        assert_eq!(parse_persona(summaries, "76561197960287931"), None);
        assert_eq!(
            parse_vanity(r#"{"response":{"steamid":"76561197960287930","success":1}}"#).as_deref(),
            Some("76561197960287930")
        );
        assert_eq!(
            parse_vanity(r#"{"response":{"success":42,"message":"No match"}}"#),
            None
        );
    }

    #[test]
    fn understands_what_people_paste_for_their_profile() {
        let id = || Some(ProfileInput::Id("76561197960287930".into()));
        assert_eq!(parse_profile("76561197960287930"), id());
        assert_eq!(
            parse_profile(" https://steamcommunity.com/profiles/76561197960287930/ "),
            id()
        );
        assert_eq!(
            parse_profile("https://steamcommunity.com/id/gabelogannewell/"),
            Some(ProfileInput::Vanity("gabelogannewell".into()))
        );
        assert_eq!(
            parse_profile("gabe_n"),
            Some(ProfileInput::Vanity("gabe_n".into()))
        );
        assert_eq!(
            parse_profile("https://steamcommunity.com/profiles/123"),
            None
        );
        assert_eq!(parse_profile("a b"), None);
        assert_eq!(parse_profile("x"), None);
    }

    #[test]
    fn checks_key_and_id_formats() {
        assert!(is_api_key("0123456789ABCDEF0123456789abcdef"));
        assert!(!is_api_key("0123456789ABCDEF0123456789abcdeg"));
        assert!(!is_api_key("short"));
        assert!(is_steam_id("76561197960287930"));
        assert!(!is_steam_id("12345678901234567"));
    }
}

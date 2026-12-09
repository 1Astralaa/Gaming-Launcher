//! Xbox / PC Game Pass: games installed by the Xbox app live in an
//! `XboxGames` folder on each drive (the name is stored in `<drive>:\.GamingRoot`).
//! Each game has a `MicrosoftGame.config` naming its package and executable.
//! Games start through Windows: `shell:AppsFolder\<PackageFamilyName>!<AppId>`.

use super::{Found, Launch, Store};
use sha2::{Digest, Sha256};
use std::fs;
use std::path::{Path, PathBuf};

/// The 13-character publisher id in a package family name, derived from the
/// publisher string: first 8 bytes of SHA-256 over its UTF-16LE bytes,
/// written as Crockford base32 (65 bits, the last one zero).
pub fn publisher_id(publisher: &str) -> String {
    const ALPHABET: &[u8; 32] = b"0123456789abcdefghjkmnpqrstvwxyz";
    let bytes: Vec<u8> = publisher
        .encode_utf16()
        .flat_map(u16::to_le_bytes)
        .collect();
    let hash = Sha256::digest(&bytes);
    let mut bits = u128::from(u64::from_be_bytes(hash[..8].try_into().expect("8 bytes")));
    bits <<= 1;
    (0..13)
        .rev()
        .map(|i| ALPHABET[((bits >> (i * 5)) & 0x1f) as usize] as char)
        .collect()
}

/// Folder name stored in a drive's `.GamingRoot` file: a 4-byte "RGBX"
/// signature, a 4-byte count, then UTF-16LE text ending in a zero.
pub fn gaming_root_folder(bytes: &[u8]) -> Option<String> {
    if bytes.len() < 10 || &bytes[..4] != b"RGBX" {
        return None;
    }
    let units: Vec<u16> = bytes[8..]
        .chunks_exact(2)
        .map(|c| u16::from_le_bytes([c[0], c[1]]))
        .take_while(|&u| u != 0)
        .collect();
    String::from_utf16(&units).ok().filter(|s| !s.is_empty())
}

#[derive(Debug, PartialEq)]
struct Config {
    name: String,
    publisher: String,
    display_name: Option<String>,
    app_id: String,
}

fn parse_config(xml: &str) -> Option<Config> {
    let doc = roxmltree::Document::parse(xml).ok()?;
    let find = |tag: &str| doc.descendants().find(|n| n.has_tag_name(tag));
    let identity = find("Identity")?;
    let executable = find("ExecutableList")?
        .children()
        .find(|n| n.has_tag_name("Executable"))?;
    let display_name = find("ShellVisuals")
        .and_then(|n| n.attribute("DefaultDisplayName"))
        // Localised names ("ms-resource:...") need the package's resource file.
        .filter(|s| !s.is_empty() && !s.starts_with("ms-resource:"))
        .map(str::to_string);
    Some(Config {
        name: identity.attribute("Name")?.to_string(),
        publisher: identity.attribute("Publisher")?.to_string(),
        display_name,
        app_id: executable.attribute("Id").unwrap_or("Game").to_string(),
    })
}

fn safe_part(s: &str) -> bool {
    !s.is_empty()
        && s.bytes()
            .all(|b| b.is_ascii_alphanumeric() || matches!(b, b'.' | b'-' | b'_'))
}

/// Installed games in one `XboxGames`-style folder.
pub fn scan(games_root: &Path) -> Vec<Found> {
    let Ok(dir) = fs::read_dir(games_root) else {
        return Vec::new();
    };
    let mut found: Vec<Found> = dir
        .flatten()
        .filter_map(|entry| {
            let folder = entry.path();
            let config_path = [folder.join("Content"), folder.clone()]
                .into_iter()
                .map(|d| d.join("MicrosoftGame.config"))
                .find(|p| p.is_file())?;
            let config = parse_config(&fs::read_to_string(config_path).ok()?)?;
            if !safe_part(&config.name) || !safe_part(&config.app_id) {
                return None;
            }
            let family = format!("{}_{}", config.name, publisher_id(&config.publisher));
            let title = config
                .display_name
                .unwrap_or_else(|| entry.file_name().to_string_lossy().into_owned());
            Some(Found {
                store: Store::Xbox,
                product_id: config.name,
                title,
                install_dir: Some(folder),
                launch: Launch::Program {
                    exe: PathBuf::from("explorer.exe"),
                    args: vec![format!("shell:AppsFolder\\{family}!{}", config.app_id)],
                    cwd: None,
                },
            })
        })
        .collect();
    found.sort_by(|a, b| a.title.cmp(&b.title));
    found
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn computes_publisher_ids_like_windows() {
        // Microsoft's own packages end in this id, for example
        // Microsoft.WindowsCalculator_8wekyb3d8bbwe.
        assert_eq!(
            publisher_id(
                "CN=Microsoft Corporation, O=Microsoft Corporation, L=Redmond, S=Washington, C=US"
            ),
            "8wekyb3d8bbwe"
        );
    }

    #[test]
    fn reads_the_gaming_root_folder_name() {
        let mut bytes = b"RGBX\x01\x00\x00\x00".to_vec();
        bytes.extend("XboxGames\0".encode_utf16().flat_map(u16::to_le_bytes));
        assert_eq!(gaming_root_folder(&bytes).as_deref(), Some("XboxGames"));
        assert_eq!(gaming_root_folder(b"nope"), None);
    }

    #[test]
    fn finds_games_and_builds_the_launch_command() {
        let root = tempfile::tempdir().unwrap();
        let content = root.path().join("Forza Horizon 5").join("Content");
        fs::create_dir_all(&content).unwrap();
        fs::write(
            content.join("MicrosoftGame.config"),
            r#"<?xml version="1.0" encoding="utf-8"?>
            <Game configVersion="1">
              <Identity Name="Microsoft.SunriseBaseGame" Publisher="CN=Microsoft Corporation, O=Microsoft Corporation, L=Redmond, S=Washington, C=US" Version="1.0.0.0"/>
              <ExecutableList><Executable Name="ForzaHorizon5.exe" Id="Game"/></ExecutableList>
              <ShellVisuals DefaultDisplayName="ms-resource:GameDisplayName"/>
            </Game>"#,
        )
        .unwrap();
        fs::create_dir_all(root.path().join("Empty Folder")).unwrap();

        let found = scan(root.path());
        assert_eq!(found.len(), 1);
        assert_eq!(found[0].title, "Forza Horizon 5");
        assert_eq!(found[0].product_id, "Microsoft.SunriseBaseGame");
        assert_eq!(
            found[0].launch,
            Launch::Program {
                exe: "explorer.exe".into(),
                args: vec!["shell:AppsFolder\\Microsoft.SunriseBaseGame_8wekyb3d8bbwe!Game".into()],
                cwd: None,
            }
        );
    }

    #[test]
    fn prefers_a_plain_display_name() {
        let config = parse_config(
            r#"<Game><Identity Name="A.B" Publisher="CN=X"/><ExecutableList><Executable Id="App"/></ExecutableList><ShellVisuals DefaultDisplayName="Grounded"/></Game>"#,
        )
        .unwrap();
        assert_eq!(config.display_name.as_deref(), Some("Grounded"));
        assert_eq!(config.app_id, "App");
    }
}

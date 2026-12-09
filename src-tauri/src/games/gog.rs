//! GOG: installed games are listed in the registry under
//! `HKLM\SOFTWARE\WOW6432Node\GOG.com\Games\<id>`. With GOG Galaxy installed
//! the game starts through Galaxy (playtime, cloud saves); otherwise GOG games
//! are DRM-free and start from their own executable.

use super::{Found, Launch, Store};
use std::path::{Path, PathBuf};

/// One game's registry values.
#[derive(Debug, Default, Clone)]
pub struct Record {
    pub game_id: String,
    pub name: String,
    pub path: String,
    pub exe: String,
    pub working_dir: String,
    /// Set for DLC: the id of the game it belongs to.
    pub depends_on: String,
}

pub fn from_record(record: Record, galaxy_client: Option<&Path>) -> Option<Found> {
    let r = record;
    if r.game_id.is_empty() || !r.game_id.bytes().all(|b| b.is_ascii_digit()) {
        return None;
    }
    if !r.depends_on.is_empty() || r.name.is_empty() || r.path.is_empty() {
        return None;
    }
    let launch = match galaxy_client {
        Some(client) => Launch::Program {
            exe: client.to_path_buf(),
            args: vec![
                "/command=runGame".into(),
                format!("/gameId={}", r.game_id),
                format!("/path={}", r.path),
            ],
            cwd: client.parent().map(Path::to_path_buf),
        },
        None if !r.exe.is_empty() => Launch::Program {
            exe: PathBuf::from(&r.exe),
            args: Vec::new(),
            cwd: Some(PathBuf::from(if r.working_dir.is_empty() {
                &r.path
            } else {
                &r.working_dir
            })),
        },
        None => return None,
    };
    Some(Found {
        store: Store::Gog,
        product_id: r.game_id,
        title: r.name,
        install_dir: Some(PathBuf::from(r.path)),
        launch,
    })
}

#[cfg(test)]
mod tests {
    use super::*;

    fn record() -> Record {
        Record {
            game_id: "1207658924".into(),
            name: "Unreal Gold".into(),
            path: "C:\\GOG Games\\Unreal Gold".into(),
            exe: "C:\\GOG Games\\Unreal Gold\\System\\Unreal.exe".into(),
            working_dir: "C:\\GOG Games\\Unreal Gold\\System".into(),
            depends_on: String::new(),
        }
    }

    #[test]
    fn starts_through_galaxy_when_installed() {
        let client = Path::new("C:\\Galaxy").join("GalaxyClient.exe");
        let found = from_record(record(), Some(&client)).unwrap();
        assert_eq!(found.product_id, "1207658924");
        assert_eq!(
            found.launch,
            Launch::Program {
                exe: client.clone(),
                args: vec![
                    "/command=runGame".into(),
                    "/gameId=1207658924".into(),
                    "/path=C:\\GOG Games\\Unreal Gold".into()
                ],
                cwd: Some("C:\\Galaxy".into()),
            }
        );
    }

    #[test]
    fn starts_the_game_directly_without_galaxy() {
        let found = from_record(record(), None).unwrap();
        assert_eq!(
            found.launch,
            Launch::Program {
                exe: "C:\\GOG Games\\Unreal Gold\\System\\Unreal.exe".into(),
                args: vec![],
                cwd: Some("C:\\GOG Games\\Unreal Gold\\System".into()),
            }
        );
    }

    #[test]
    fn skips_dlc_and_broken_entries() {
        let dlc = Record {
            depends_on: "1".into(),
            ..record()
        };
        assert!(from_record(dlc, None).is_none());
        let bad_id = Record {
            game_id: "../x".into(),
            ..record()
        };
        assert!(from_record(bad_id, None).is_none());
        let no_exe = Record {
            exe: String::new(),
            ..record()
        };
        assert!(from_record(no_exe, None).is_none());
    }
}

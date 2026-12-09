//! Steam: library folders from `steamapps/libraryfolders.vdf`, installed games
//! from `appmanifest_<appid>.acf` in each library.

use super::{vdf, Found, Launch, Store};
use std::fs;
use std::path::{Path, PathBuf};

/// "Fully installed" bit in an app manifest's StateFlags.
const STATE_FULLY_INSTALLED: u32 = 4;

/// Redistributables and tools that Steam installs alongside games.
const NOT_GAMES: &[&str] = &["228980"];

/// Every library folder, starting with the Steam install itself.
pub fn library_folders(steam_root: &Path) -> Vec<PathBuf> {
    let mut folders = vec![steam_root.to_path_buf()];
    let file = steam_root.join("steamapps").join("libraryfolders.vdf");
    let Some(doc) = fs::read_to_string(file).ok().and_then(|t| vdf::parse(&t)) else {
        return folders;
    };
    let root = doc
        .get("libraryfolders")
        .or_else(|| doc.get("LibraryFolders"));
    for (_, entry) in root.map(vdf::Vdf::entries).unwrap_or_default() {
        // Newer files hold a block with "path"; older ones hold the path directly.
        let path = match entry {
            vdf::Vdf::Obj(_) => entry.str("path"),
            vdf::Vdf::Str(s) if s.contains(['/', '\\']) => Some(s.as_str()),
            vdf::Vdf::Str(_) => None,
        };
        if let Some(path) = path {
            let path = PathBuf::from(path);
            let known = folders.iter().any(|f| same_path(f, &path));
            if !known {
                folders.push(path);
            }
        }
    }
    folders
}

fn same_path(a: &Path, b: &Path) -> bool {
    let norm = |p: &Path| {
        p.to_string_lossy()
            .replace('\\', "/")
            .trim_end_matches('/')
            .to_lowercase()
    };
    norm(a) == norm(b)
}

/// Installed games across all of Steam's library folders.
pub fn scan(steam_root: &Path) -> Vec<Found> {
    library_folders(steam_root)
        .iter()
        .flat_map(|library| scan_library(library))
        .collect()
}

fn scan_library(library: &Path) -> Vec<Found> {
    let steamapps = library.join("steamapps");
    let Ok(dir) = fs::read_dir(&steamapps) else {
        return Vec::new();
    };
    let mut found: Vec<Found> = dir
        .flatten()
        .filter(|e| {
            let name = e.file_name();
            let name = name.to_string_lossy();
            name.starts_with("appmanifest_") && name.ends_with(".acf")
        })
        .filter_map(|e| fs::read_to_string(e.path()).ok())
        .filter_map(|text| from_manifest(&text, &steamapps))
        .collect();
    found.sort_by(|a, b| a.title.cmp(&b.title));
    found
}

fn from_manifest(text: &str, steamapps: &Path) -> Option<Found> {
    let doc = vdf::parse(text)?;
    let app = doc.get("AppState")?;
    let appid = app.str("appid")?;
    if appid.is_empty() || !appid.bytes().all(|b| b.is_ascii_digit()) || NOT_GAMES.contains(&appid)
    {
        return None;
    }
    let flags: u32 = app.str("StateFlags")?.parse().ok()?;
    if flags & STATE_FULLY_INSTALLED == 0 {
        return None;
    }
    let title = app.str("name").filter(|n| !n.is_empty())?;
    Some(Found {
        store: Store::Steam,
        product_id: appid.to_string(),
        title: title.to_string(),
        install_dir: app
            .str("installdir")
            .map(|dir| steamapps.join("common").join(dir)),
        launch: Launch::Uri(format!("steam://rungameid/{appid}")),
    })
}

#[cfg(test)]
mod tests {
    use super::*;
    use std::fs;

    fn manifest(appid: &str, name: &str, flags: u32) -> String {
        format!(
            "\"AppState\"\n{{\n\t\"appid\"\t\t\"{appid}\"\n\t\"name\"\t\t\"{name}\"\n\t\"StateFlags\"\t\t\"{flags}\"\n\t\"installdir\"\t\t\"{name}\"\n}}\n"
        )
    }

    #[test]
    fn finds_installed_games_in_every_library() {
        let root = tempfile::tempdir().unwrap();
        let extra = tempfile::tempdir().unwrap();
        let main_apps = root.path().join("steamapps");
        let extra_apps = extra.path().join("steamapps");
        fs::create_dir_all(&main_apps).unwrap();
        fs::create_dir_all(&extra_apps).unwrap();

        let extra_path = extra.path().to_string_lossy().replace('\\', "\\\\");
        let root_path = root.path().to_string_lossy().replace('\\', "\\\\");
        fs::write(
            main_apps.join("libraryfolders.vdf"),
            format!(
                "\"libraryfolders\"\n{{\n\"0\" {{ \"path\" \"{root_path}\" }}\n\"1\" {{ \"path\" \"{extra_path}\" }}\n}}"
            ),
        )
        .unwrap();
        fs::write(
            main_apps.join("appmanifest_620.acf"),
            manifest("620", "Portal 2", 4),
        )
        .unwrap();
        // Still downloading: skipped.
        fs::write(
            main_apps.join("appmanifest_70.acf"),
            manifest("70", "Half-Life", 1026),
        )
        .unwrap();
        // Redistributables: skipped.
        fs::write(
            main_apps.join("appmanifest_228980.acf"),
            manifest("228980", "Steamworks Common Redistributables", 4),
        )
        .unwrap();
        fs::write(
            extra_apps.join("appmanifest_105600.acf"),
            manifest("105600", "Terraria", 6),
        )
        .unwrap();
        fs::write(extra_apps.join("not_a_manifest.txt"), "x").unwrap();

        assert_eq!(library_folders(root.path()).len(), 2);
        let found = scan(root.path());
        let ids: Vec<_> = found.iter().map(|f| f.product_id.as_str()).collect();
        assert_eq!(ids, ["620", "105600"]);
        assert_eq!(found[0].title, "Portal 2");
        assert_eq!(found[0].launch, Launch::Uri("steam://rungameid/620".into()));
        assert_eq!(
            found[1].install_dir.as_deref(),
            Some(extra_apps.join("common").join("Terraria").as_path())
        );
    }

    #[test]
    fn reads_old_style_library_lists() {
        let root = tempfile::tempdir().unwrap();
        fs::create_dir_all(root.path().join("steamapps")).unwrap();
        fs::write(
            root.path().join("steamapps/libraryfolders.vdf"),
            "\"LibraryFolders\" { \"TimeNextStatsReport\" \"1\" \"1\" \"D:\\\\Games\\\\Steam\" }",
        )
        .unwrap();
        let folders = library_folders(root.path());
        assert_eq!(folders.len(), 2);
        assert_eq!(folders[1], PathBuf::from("D:\\Games\\Steam"));
    }

    #[test]
    fn copes_with_a_missing_install() {
        assert!(scan(Path::new("/definitely/not/steam")).is_empty());
    }
}

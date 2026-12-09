//! Epic Games: one JSON `.item` manifest per installed app in the launcher's
//! `Data/Manifests` folder.

use super::{Found, Launch, Store};
use serde::Deserialize;
use std::fs;
use std::path::{Path, PathBuf};

#[derive(Deserialize)]
#[serde(rename_all = "PascalCase")]
struct Manifest {
    display_name: String,
    app_name: String,
    #[serde(default)]
    catalog_namespace: String,
    #[serde(default)]
    catalog_item_id: String,
    #[serde(default)]
    install_location: String,
    #[serde(default)]
    main_game_app_name: String,
    #[serde(default)]
    app_categories: Vec<String>,
    #[serde(default, rename = "bIsIncompleteInstall")]
    incomplete: bool,
}

/// Characters that may appear in the launch link without escaping.
fn url_safe(s: &str) -> bool {
    !s.is_empty()
        && s.bytes()
            .all(|b| b.is_ascii_alphanumeric() || matches!(b, b'-' | b'_' | b'.'))
}

pub fn scan(manifest_dir: &Path) -> Vec<Found> {
    let Ok(dir) = fs::read_dir(manifest_dir) else {
        return Vec::new();
    };
    let mut found: Vec<Found> = dir
        .flatten()
        .filter(|e| e.path().extension().is_some_and(|x| x == "item"))
        .filter_map(|e| fs::read_to_string(e.path()).ok())
        .filter_map(|text| from_manifest(&text))
        .collect();
    found.sort_by(|a, b| a.title.cmp(&b.title));
    found
}

fn from_manifest(text: &str) -> Option<Found> {
    let m: Manifest = serde_json::from_str(text).ok()?;
    let is_game = m.app_categories.is_empty() || m.app_categories.iter().any(|c| c == "games");
    let is_dlc = !m.main_game_app_name.is_empty() && m.main_game_app_name != m.app_name;
    if m.incomplete || !is_game || is_dlc || !url_safe(&m.app_name) || m.display_name.is_empty() {
        return None;
    }
    // The launcher accepts "namespace:item:app"; older installs only know the app name.
    let target = if url_safe(&m.catalog_namespace) && url_safe(&m.catalog_item_id) {
        format!(
            "{}%3A{}%3A{}",
            m.catalog_namespace, m.catalog_item_id, m.app_name
        )
    } else {
        m.app_name.clone()
    };
    Some(Found {
        store: Store::Epic,
        product_id: m.app_name,
        title: m.display_name,
        install_dir: (!m.install_location.is_empty()).then(|| PathBuf::from(m.install_location)),
        launch: Launch::Uri(format!(
            "com.epicgames.launcher://apps/{target}?action=launch&silent=true"
        )),
    })
}

#[cfg(test)]
mod tests {
    use super::*;

    fn item(app: &str, name: &str, extra: &str) -> String {
        format!(
            r#"{{"DisplayName":"{name}","AppName":"{app}","CatalogNamespace":"ns1","CatalogItemId":"cat1","InstallLocation":"C:\\Games\\{app}","AppCategories":["public","games","applications"]{extra}}}"#
        )
    }

    #[test]
    fn finds_complete_game_installs() {
        let dir = tempfile::tempdir().unwrap();
        let write = |file: &str, text: String| fs::write(dir.path().join(file), text).unwrap();
        write("a.item", item("Fennel", "Hades", ""));
        write(
            "b.item",
            item("Half", "Half Done", r#","bIsIncompleteInstall":true"#),
        );
        write(
            "c.item",
            item("Dlc1", "Extra Pack", r#","MainGameAppName":"Fennel""#),
        );
        write(
            "d.item",
            r#"{"DisplayName":"Unreal Engine","AppName":"UE_5","AppCategories":["engines"]}"#
                .into(),
        );
        write("e.item", "{ not json".into());
        write("notes.txt", item("Txt", "Not a manifest", ""));

        let found = scan(dir.path());
        assert_eq!(found.len(), 1);
        assert_eq!(found[0].product_id, "Fennel");
        assert_eq!(found[0].title, "Hades");
        assert_eq!(
            found[0].launch,
            Launch::Uri(
                "com.epicgames.launcher://apps/ns1%3Acat1%3AFennel?action=launch&silent=true"
                    .into()
            )
        );
    }

    #[test]
    fn refuses_names_that_would_change_the_link() {
        assert!(from_manifest(&item("a?b=c", "Odd", "")).is_none());
        let old = r#"{"DisplayName":"Old","AppName":"OldApp"}"#;
        assert_eq!(
            from_manifest(old).unwrap().launch,
            Launch::Uri("com.epicgames.launcher://apps/OldApp?action=launch&silent=true".into())
        );
    }
}

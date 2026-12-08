//! Native shell for Nexus. The UI lives in the web frontend (`src/`); this
//! crate creates the window and registers plugins. Opening store pages goes
//! through the opener plugin, limited to store URLs in `capabilities/`.

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    tauri::Builder::default()
        .plugin(tauri_plugin_opener::init())
        .run(tauri::generate_context!())
        .expect("error while running Nexus");
}

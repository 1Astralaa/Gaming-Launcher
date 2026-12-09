//! Native shell for Nexus. The UI lives in the web frontend (`src/`); this
//! crate creates the window, registers plugins and finds installed games
//! (`games/`). Opening store pages goes through the opener plugin, limited to
//! store URLs in `capabilities/`.

mod games;

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    tauri::Builder::default()
        .plugin(tauri_plugin_opener::init())
        .manage(games::Installed::default())
        .invoke_handler(tauri::generate_handler![
            games::scan_installed_games,
            games::launch_game,
            games::install_game
        ])
        .run(tauri::generate_context!())
        .expect("error while running Nexus");
}

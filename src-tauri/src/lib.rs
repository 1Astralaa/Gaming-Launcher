//! Native shell for Nexus. The UI lives in the web frontend (`src/`); this
//! crate creates the window, registers plugins, finds installed games
//! (`games/`), talks to the Steam Web API (`steam/`), reads the Steam and GOG catalogs
//! (`storefront/`) and opens store pages in
//! a checkout window (`checkout.rs`). Updates come from GitHub Releases
//! through the updater plugin. Other links go through the opener
//! plugin, limited to store URLs in `capabilities/`.

mod checkout;
mod games;
mod steam;
mod storefront;

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    tauri::Builder::default()
        .plugin(tauri_plugin_opener::init())
        .plugin(tauri_plugin_updater::Builder::new().build())
        .plugin(tauri_plugin_process::init())
        .manage(games::Installed::default())
        .manage(steam::Steam::default())
        .manage(storefront::Storefront::default())
        .invoke_handler(tauri::generate_handler![
            games::scan_installed_games,
            games::launch_game,
            games::install_game,
            steam::steam_status,
            steam::steam_link,
            steam::steam_unlink,
            steam::steam_library,
            steam::steam_achievements,
            storefront::store_featured,
            storefront::store_search,
            storefront::store_details,
            checkout::open_checkout,
            checkout::open_store_search
        ])
        .run(tauri::generate_context!())
        .expect("error while running Nexus");
}

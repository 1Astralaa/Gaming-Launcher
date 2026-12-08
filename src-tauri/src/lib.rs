//! Native shell for Nexus. The UI lives in the web frontend (`src/`); this
//! crate only creates the window. Native commands (opening store pages,
//! launching games) are added here as later stages need them.

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    tauri::Builder::default()
        .run(tauri::generate_context!())
        .expect("error while running Nexus");
}

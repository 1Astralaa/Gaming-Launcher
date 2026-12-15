fn main() {
    // Read with option_env! in accounts/xbox.rs; rebuild when it changes.
    println!("cargo:rerun-if-env-changed=NEXUS_XBOX_CLIENT_ID");
    tauri_build::build()
}

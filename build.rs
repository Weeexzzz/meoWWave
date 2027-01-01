fn main() {
    // Без параметров входа проект всё равно должен собираться.
    if !std::path::Path::new("tools/local.json").exists() {
        std::fs::copy("tools/local.example.json", "tools/local.json").unwrap();
    }
    // Keep the developer's local config outside copies of the shared source tree.
    println!("cargo:rerun-if-env-changed=MEOW_MUSIC_CONFIG");
    let config = std::env::var_os("MEOW_MUSIC_CONFIG")
        .map(std::path::PathBuf::from)
        .unwrap_or_else(|| std::path::PathBuf::from("tools/local.json"))
        .canonicalize().expect("Music configuration not found");
    println!("cargo:rerun-if-changed={}", config.display());
    println!("cargo:rerun-if-changed=web");
    println!("cargo:rerun-if-changed=icon.ico");
    println!("cargo:rustc-env=MEOW_CONFIG_PATH={}", config.display());
    let tmp = tempfile::Builder::new().suffix(".ico").tempfile().unwrap();
    std::fs::copy("icon.ico", tmp.path()).unwrap();
    let win = tauri_build::WindowsAttributes::new().window_icon_path(tmp.path());
    tauri_build::try_build(tauri_build::Attributes::new().windows_attributes(win)).unwrap();
}

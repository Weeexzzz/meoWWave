use super::*;
use winreg::{RegKey, enums::HKEY_CURRENT_USER};

const STATE: &str = "registration-upgrade.json";

fn previous_version() -> Option<String> {
    let root = RegKey::predef(HKEY_CURRENT_USER)
        .open_subkey(r"Software\Microsoft\Windows\CurrentVersion\Uninstall").ok()?;
    if let Ok(key) = root.open_subkey("meoWWaveRust") {
        // The installer records the original version. ZIP builds can still
        // read DisplayVersion directly while the old installation exists.
        let source: String = key.get_value("RegistrationSource")
            .or_else(|_| key.get_value("DisplayVersion")).ok()?;
        if source != "check-electron" {
            return Some(source);
        }
    }
    // Electron-builder used a GUID and allowed a custom installation path.
    root.enum_keys().flatten().find_map(|name| {
        let key = root.open_subkey(name).ok()?;
        let title: String = key.get_value("DisplayName").ok()?;
        if !matches!(title.as_str(), "meoWWave" | "meoWWave 2.0.0") {
            return None;
        }
        let version: String = key.get_value("DisplayVersion").ok()?;
        (version == "2.0.0").then_some(version)
    })
}

pub(super) fn prepare(dir: &Path, settings: &mut Value) -> Res<()> {
    if dir.join(STATE).try_exists().map_err(|e| e.to_string())? {
        return Ok(());
    }
    migrate(dir, settings, previous_version().as_deref())
}

fn migrate(dir: &Path, settings: &mut Value, source: Option<&str>) -> Res<()> {
    if !matches!(source, Some("2.0.0" | "3.0.0")) {
        return Ok(());
    }
    if source == Some("2.0.0") {
        let path = dir.parent().ok_or("APPDATA")?.join("meoWWave/settings.json");
        if path.try_exists().map_err(|e| e.to_string())? {
            let bytes = fs::read(path).map_err(|e| e.to_string())?;
            let old: Value = serde_json::from_slice(&bytes).map_err(|e| e.to_string())?;
            // Import only compatible preference keys. Never copy Electron sessions.
            for (key, value) in settings.as_object_mut().unwrap() {
                if key != "guest" && let Some(pref) = old.get(key)
                    && (value.is_null() || std::mem::discriminant(value) == std::mem::discriminant(pref))
                {
                    *value = pref.clone();
                }
            }
            let target = dir.join("settings.json");
            merge(settings, &read(&target));
            persist(&target, settings)?;
        }
    }
    persist(&dir.join(STATE), &json!({"source":source,"pending":true}))
}

pub(super) fn pending(dir: &Path) -> Res<bool> {
    let path = dir.join(STATE);
    if !path.try_exists().map_err(|e| e.to_string())? {
        return Ok(false);
    }
    read(&path)["pending"].as_bool().ok_or_else(|| "UPGRADE_STATE".into())
}

pub(super) fn complete(dir: &Path) -> Res<()> {
    if pending(dir)? {
        persist(&dir.join(STATE), &json!({"pending":false}))?;
    }
    Ok(())
}

#[test]
fn upgrade_only_for_legacy_versions() {
    let temp = tempfile::tempdir().unwrap();
    let dir = temp.path();
    for version in [None, Some("2.0.1"), Some("3.0.1"), Some("3.9.2")] {
        migrate(dir, &mut json!({}), version).unwrap();
        assert!(!pending(dir).unwrap());
    }
    let file = dir.join("settings.json");
    persist(&file, &json!({"volume":0.2})).unwrap();
    migrate(dir, &mut json!({}), Some("3.0.0")).unwrap();
    assert!(pending(dir).unwrap());
    prepare(dir, &mut json!({})).unwrap();
    assert!(pending(dir).unwrap());
    complete(dir).unwrap();
    prepare(dir, &mut json!({})).unwrap();
    assert!(!pending(dir).unwrap());
    assert_eq!(read(&file), json!({"volume":0.2}));
}

#[test]
fn migrate_electron_preferences_only() {
    let temp = tempfile::tempdir().unwrap();
    let old = temp.path().join("meoWWave");
    let new = temp.path().join("tauri");
    fs::create_dir(&old).unwrap();
    fs::create_dir(&new).unwrap();
    persist(&old.join("settings.json"), &json!({"volume":0.1,"uiTheme":"md3e","guest":true,"session":"old"})).unwrap();
    persist(&new.join("settings.json"), &json!({"volume":0.3})).unwrap();
    let mut defaults = json!({"volume":1,"guest":false,"uiTheme":"liquid-glass"});
    migrate(&new, &mut defaults, Some("2.0.0")).unwrap();
    assert!(pending(&new).unwrap());
    assert_eq!(read(&new.join("settings.json")), json!({"volume":0.3,"uiTheme":"md3e","guest":false}));
}

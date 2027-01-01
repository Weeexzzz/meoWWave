use crate::endpoints::{Service, TIMEOUT};
use std::fs::{self, OpenOptions};
use std::io::{self, Read, Seek, Write};
use std::path::Path;
use uuid::Uuid;

fn device_id(dir: &Path) -> io::Result<Uuid> {
    fs::create_dir_all(dir)?;
    let mut file = OpenOptions::new()
        .read(true)
        .write(true)
        .create(true)
        .truncate(false)
        .open(dir.join("device_id.txt"))?;
    // Two simultaneous launches must not create different IDs.
    file.try_lock()?;
    let mut value = String::new();
    Read::by_ref(&mut file)
        .take(128)
        .read_to_string(&mut value)?;
    if !value.trim().is_empty() {
        // Never send arbitrary file contents to the counter.
        return Uuid::parse_str(value.trim())
            .ok()
            .filter(|id| {
                id.get_version() == Some(uuid::Version::Random)
                    && id.get_variant() == uuid::Variant::RFC4122
            })
            .ok_or_else(|| io::Error::from(io::ErrorKind::InvalidData));
    }
    let id = Uuid::new_v4();
    file.rewind()?;
    file.set_len(0)?;
    file.write_all(id.to_string().as_bytes())?;
    Ok(id)
}

fn ping_once(dir: &Path, day: &str, send: impl FnOnce(Uuid) -> bool) -> io::Result<()> {
    fs::create_dir_all(dir)?;
    let mut file = OpenOptions::new()
        .read(true)
        .write(true)
        .create(true)
        .truncate(false)
        .open(dir.join("last_ping.txt"))?;
    file.try_lock()?;
    let mut saved = String::new();
    Read::by_ref(&mut file)
        .take(16)
        .read_to_string(&mut saved)?;
    if saved.trim() != day && send(device_id(dir)?) {
        file.rewind()?;
        file.set_len(0)?;
        file.write_all(day.as_bytes())?;
    }
    Ok(())
}

pub fn send_daily_ping() {
    std::thread::spawn(|| {
        let Some(root) = dirs::data_local_dir() else {
            return;
        };
        let today = time::OffsetDateTime::now_utc().date().to_string();
        let _ = ping_once(&root.join("meoWWave"), &today, |id| {
            tauri::async_runtime::block_on(async {
                let Ok(client) = reqwest::Client::builder()
                    .connect_timeout(crate::endpoints::CONNECT)
                    .timeout(TIMEOUT)
                    .redirect(reqwest::redirect::Policy::none())
                    .build()
                else {
                    return false;
                };
                for url in Service::Stats.urls() {
                    let Ok(req) = client
                        .get(format!("{url}/ping"))
                        .query(&[("id", id.to_string())])
                        .build()
                    else {
                        continue;
                    };
                    match crate::endpoints::execute(&client, req).await {
                        Ok(r) if r.status().is_success() => {
                            Service::Stats.success(&url);
                            return true;
                        }
                        Ok(r) if !r.status().is_server_error() => return false,
                        _ => continue,
                    }
                }
                false
            })
        });
    });
}

#[test]
fn ping_only_after_success() -> io::Result<()> {
    let tmp = tempfile::tempdir()?;
    let dir = tmp.path();
    ping_once(dir, "2026-03-01", |_| false)?;
    ping_once(dir, "2026-03-01", |_| true)?;
    ping_once(dir, "2026-03-01", |_| panic!("duplicate ping"))?;
    ping_once(dir, "2026-03-02", |_| true)?;
    assert_eq!(fs::read_to_string(dir.join("last_ping.txt"))?, "2026-03-02");
    Ok(())
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn stable_id_and_empty_file() -> io::Result<()> {
        let dir = std::env::temp_dir().join(format!("mw-test-{}", Uuid::new_v4()));
        let path = dir.join("device_id.txt");
        let first = device_id(&dir)?;
        assert_eq!(first.get_version(), Some(uuid::Version::Random));
        assert_eq!(device_id(&dir)?, first);
        fs::write(&path, "  \n")?;
        let second = device_id(&dir)?;
        assert_ne!(first, second);
        assert_eq!(device_id(&dir)?, second);
        fs::write(&path, "invalid")?;
        assert!(device_id(&dir).is_err());
        assert!(device_id(&path).is_err());
        fs::remove_file(path)?;
        fs::remove_dir(dir)
    }
}

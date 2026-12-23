use std::fs::{self, OpenOptions};
use std::io::{self, Read, Seek, Write};
use std::path::Path;
use std::time::Duration;
use uuid::Uuid;

const ENDPOINT: &str = "https://meowwave-stats.a63468366.workers.dev/ping";
const TIMEOUT: Duration = Duration::from_secs(3);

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

pub fn send_daily_ping() {
    std::thread::spawn(|| {
        let Some(root) = dirs::data_local_dir() else {
            return;
        };
        let Ok(id) = device_id(&root.join("meoWWave")) else {
            return;
        };
        // The worker counts unique IDs per day. No account or playback data.
        let _ = ureq::AgentBuilder::new()
            .timeout_connect(TIMEOUT)
            .timeout_read(TIMEOUT)
            .redirects(0)
            .build()
            .get(ENDPOINT)
            .query("id", &id.to_string())
            .call();
    });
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

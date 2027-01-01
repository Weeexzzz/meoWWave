use super::*;
use base64::{Engine, engine::general_purpose::STANDARD};
use serde::{Deserialize, Serialize};

#[derive(Default, Deserialize, Serialize)]
#[serde(default)]
struct Highlight {
    id: String,
    title: String,
    cover_path: String,
    target_type: String,
    target_id: String,
    track_ids: Vec<String>,
    track_titles: Vec<String>,
}
#[derive(Default, Deserialize, Serialize)]
#[serde(default)]
struct ProfileAppearance {
    display_name: String,
    handle: String,
    thought_bubble: String,
    bio_text: String,
    bio_monospace: bool,
    avatar_path: String,
    banner_path: String,
    background_path: String,
    glow_color: String,
    highlights: Vec<Highlight>,
    poster_path: String,
    poster_rows: usize,
    poster_disabled: bool,
    tiles: Vec<Highlight>,
    pins: Vec<Highlight>,
}
impl Data {
    pub(super) fn profile_view(&self, p: &Value) -> Res<Value> {
        let owner = self.active_user().ok_or("SESSION")?;
        if p["owner"] != owner {
            return Err("SESSION".into());
        }
        let dir = self.dir.join("profile-art").join(
            uuid::Uuid::parse_str(&owner)
                .map_err(|_| "SESSION")?
                .to_string(),
        );
        std::fs::create_dir_all(&dir).map_err(|_| "PROFILE_DIR")?;
        let file = dir.join("appearance.json");
        if let Some(data) = p["image"].as_str() {
            let (_, raw) = data.split_once(";base64,").ok_or("IMAGE")?;
            if raw.len() > 12_000_000 {
                return Err("IMAGE_SIZE".into());
            }
            let b = STANDARD.decode(raw).map_err(|_| "IMAGE")?;
            let ext = if b.starts_with(b"\x89PNG\r\n\x1a\n") {
                "png"
            } else if b.starts_with(&[255, 216, 255]) {
                "jpg"
            } else if b.starts_with(b"RIFF") && b.get(8..12) == Some(b"WEBP") {
                "webp"
            } else if b.starts_with(b"GIF8") {
                "gif"
            } else {
                return Err("IMAGE".into());
            };
            let path = dir.join(format!("{}.{}", uuid::Uuid::new_v4(), ext));
            std::fs::write(&path, b).map_err(|_| "PROFILE_IMAGE")?;
            return Ok(json!({"ok":true,"path":path}));
        }
        if let Some(body) = p.get("appearance") {
            let look: ProfileAppearance =
                serde_json::from_value(body.clone()).map_err(|_| "PROFILE")?;
            if look.highlights.iter().any(|h| h.track_ids.len() > 100 || h.track_titles.len() > 100) {
                return Err("PROFILE_SIZE".into());
            }
            let bytes = serde_json::to_vec(&look).map_err(|_| "PROFILE")?;
            if bytes.len() > 262144 {
                return Err("PROFILE_SIZE".into());
            }
            let tmp = file.with_extension("tmp");
            std::fs::write(&tmp, bytes)
                .and_then(|_| std::fs::rename(tmp, &file))
                .map_err(|_| "PROFILE_SAVE")?;
            return Ok(json!({"ok":true}));
        }
        let look = std::fs::read(file)
            .ok()
            .and_then(|b| serde_json::from_slice::<ProfileAppearance>(&b).ok());
        Ok(json!({"ok":true,"appearance":look}))
    }
}

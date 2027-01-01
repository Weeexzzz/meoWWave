use super::*;

pub(super) fn read(path: &Path) -> Value {
    fs::read(path)
        .ok()
        .and_then(|b| serde_json::from_slice(&b).ok())
        .unwrap_or_default()
}
pub(super) fn persist(path: &Path, v: &Value) -> Res<()> {
    use std::sync::atomic::{AtomicU64, Ordering};
    static NEXT: AtomicU64 = AtomicU64::new(0);
    let seq = NEXT.fetch_add(1, Ordering::Relaxed);
    let tmp = path.with_extension(format!("{}.{}.tmp", std::process::id(), seq));
    let bytes = serde_json::to_vec(v).map_err(|e| e.to_string())?;
    if let Err(e) = fs::write(&tmp, bytes).and_then(|_| fs::rename(&tmp, path)) {
        let _ = fs::remove_file(tmp);
        return Err(e.to_string());
    }
    Ok(())
}
pub(super) fn merge(v: &mut Value, p: &Value) {
    if let Some(obj) = p.as_object() {
        for (k, x) in obj {
            if v.get(k).is_some() {
                v[k] = x.clone()
            }
        }
    }
}
impl Data {
    pub(super) fn patch(&self, p: &Value) -> Res<Value> {
        let mut guard = self.settings.lock().unwrap();
        let mut next = guard.clone();
        merge(&mut next, p);
        if next == *guard { return Ok(next); }
        persist(&self.dir.join("settings.json"), &next)?;
        *guard = next.clone();
        Ok(next)
    }
    pub(super) fn status(&self) -> Value {
        let auth = self.auth.lock().unwrap().clone();
        let mut v = self.settings.lock().unwrap().clone();
        v["downloadFolder"] = json!(self.downloads);
        let signed = auth["token"].is_string();
        let rooms = option_env!("MEOW_ROOMS_WS_URL")
            .or_else(|| self.keys["roomsWsUrl"].as_str())
            .or_else(|| self.keys["ROOMS_WS_URL"].as_str())
            .unwrap_or("");
        json!({"ok":true,"spotifyReady":spotify::ready(self),"roomsWsUrl":rooms,"authed":signed,"user":auth["user"],"guest":!signed&&v["guest"]==true,"settings":v,"defaultDownloads":self.downloads,"downloads":self.files(),"version":env!("CARGO_PKG_VERSION")})
    }
}

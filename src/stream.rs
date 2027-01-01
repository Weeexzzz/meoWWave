use super::*;
use tauri::http::{Request, Response};
#[derive(Default)]
pub struct Streams {
    entries: Mutex<std::collections::VecDeque<(u64, String, &'static str)>>,
    // A cached WebView URL must never resolve to the next account's audio.
    next: std::sync::atomic::AtomicU64,
}
impl Streams {
    pub(super) fn clear(&self) { self.entries.lock().unwrap().clear(); }
    pub fn put(&self, url: &str) -> String {
        self.put_audio(url, "mp3")
    }
    pub fn put_audio(&self, url: &str, codec: &str) -> String {
        let suffix = match codec {
            "flac-mp4" => ".flac.m4a",
            "flac" => ".flac",
            _ => ".mp3",
        };
        let mut list = self.entries.lock().unwrap();
        let id = self.next.fetch_add(1, std::sync::atomic::Ordering::Relaxed) + 1;
        list.push_back((id, url.to_owned(), suffix));
        if list.len() > 512 {
            list.pop_front();
        }
        format!("http://sound.localhost/{id}{suffix}")
    }
    pub fn get(&self, path: &str) -> Option<String> {
        let suffix = [".flac.m4a", ".flac", ".mp3"].into_iter().find(|s| path.ends_with(s))?;
        let key = path.strip_prefix('/')?.strip_suffix(suffix)?.parse::<u64>().ok()?;
        self.entries
            .lock()
            .ok()?
            .iter()
            .find(|x| x.0 == key && x.2 == suffix)
            .map(|x| x.1.clone())
    }
}
pub fn serve(
    ctx: tauri::UriSchemeContext<'_, tauri::Wry>,
    req: Request<Vec<u8>>,
    reply: tauri::UriSchemeResponder,
) {
    if req.uri().path().ends_with(".wav") {
        let app=ctx.app_handle().clone();
        tauri::async_runtime::spawn(async move {
            let response=spotify::serve(app,req).await.unwrap_or_else(|_|Response::builder().status(502).body(vec![]).unwrap());
            reply.respond(response);
        });
        return;
    }
    let data = ctx.app_handle().state::<Data>();
    let url = data.streams.get(req.uri().path());
    let client = data.client.clone();
    tauri::async_runtime::spawn(async move {
        let response = fetch(client, url, req)
            .await
            .unwrap_or_else(|| Response::builder().status(502).body(vec![]).unwrap());
        reply.respond(response);
    });
}
async fn fetch(
    client: reqwest::Client,
    url: Option<String>,
    req: Request<Vec<u8>>,
) -> Option<Response<Vec<u8>>> {
    let mut out = Response::builder()
        .header("Access-Control-Allow-Origin", "http://tauri.localhost")
        .header("Access-Control-Allow-Headers", "Range")
        .header("Access-Control-Allow-Methods", "GET, HEAD, OPTIONS");
    if req.method() == "OPTIONS" {
        return out.body(vec![]).ok();
    }
    let url = url?;
    let mut r = client.get(url);
    if let Some(range) = req.headers().get("range") {
        let raw = range.to_str().ok()?.strip_prefix("bytes=")?;
        let (start, end) = raw.split_once('-')?;
        if let Ok(first) = start.parse::<u64>() {
            // Deliver the first decoded frames without buffering two megabytes on a cold CDN.
            let limit = range_limit(first);
            r = r.header(
                "Range",
                format!(
                    "bytes={first}-{}",
                    end.parse::<u64>().unwrap_or(limit).min(limit)
                ),
            );
        } else {
            r = r.header("Range", range)
        }
    }
    let mut res = r.send().await.ok()?;
    let first_chunk = res.status().is_success()
        && (res.status().as_u16() == 200 || res.headers().get("content-range")
            .and_then(|v| v.to_str().ok()).is_some_and(|s| s.starts_with("bytes 0-")));
    out = out
        .status(res.status())
        .header("Content-Type", if req.uri().path().ends_with(".flac.m4a") {
            "audio/mp4"
        } else if req.uri().path().ends_with(".flac") { "audio/flac" } else { "audio/mpeg" });
    for k in ["content-range", "accept-ranges", "content-length"] {
        if let Some(h) = res.headers().get(k) {
            out = out.header(k, h)
        }
    }
    let mut buf = Vec::new();
    if req.method() != "HEAD" {
        // Reserve one range, never an arbitrary upstream Content-Length.
        buf.reserve_exact(res.content_length().unwrap_or(0).min(512 * 1024) as usize);
        while let Some(b) = res.chunk().await.ok()? {
            if buf.len() + b.len() > 64 * 1024 * 1024 {
                return None;
            }
            buf.extend_from_slice(&b)
        }
    }
    if first_chunk {
        if req.uri().path().ends_with(".flac") && buf.len() >= 4 && !flac_header(&buf) { return None; }
        if req.uri().path().ends_with(".flac.m4a") && buf.len() >= 8 && !mp4_header(&buf) { return None; }
    }
    out.body(buf).ok()
}
pub(super) fn mp4_header(bytes: &[u8]) -> bool {
    bytes.get(4..8) == Some(b"ftyp")
}

pub(super) fn flac_header(bytes: &[u8]) -> bool {
    if bytes.starts_with(b"fLaC") { return true; }
    if bytes.len() < 10 || !bytes.starts_with(b"ID3") { return false; }
    let size = bytes[6..10].iter().fold(0usize, |n, b| (n << 7) | (b & 127) as usize);
    bytes.get(10 + size..).is_some_and(|payload| payload.starts_with(b"fLaC"))
}

#[test]
fn detects_flac_not_renamed_mp3() {
    assert!(flac_header(b"fLaC"));
    assert!(flac_header(b"ID3\x03\0\0\0\0\0\0fLaC"));
    assert!(!flac_header(b"ID3\x03\0\0\0\0\0\0mp3"));
    assert!(!flac_header(b"<html>"));
}

// WebView receives the response only once the entire range is buffered.
fn range_limit(first: u64) -> u64 {
    let size = if first < 128 * 1024 { 128 * 1024 } else { 512 * 1024 };
    first.saturating_add(size - 1)
}

#[test]
fn startup_range_is_small_and_contiguous() {
    assert_eq!(range_limit(0), 131071);
    assert_eq!(range_limit(131072), 655359);
    assert_eq!(range_limit(u64::MAX), u64::MAX);
}

#[test]
fn only_known_streams() {
    let s = Streams::default();
    s.put("test");
    assert_eq!(s.put_audio("lossless", "flac"), "http://sound.localhost/2.flac");
    assert_eq!(s.get("/2.flac").as_deref(), Some("lossless"));
    assert!(s.get("/2.mp3").is_none());
    assert_eq!(s.put_audio("container","flac-mp4"),"http://sound.localhost/3.flac.m4a");
    assert_eq!(s.get("/3.flac.m4a").as_deref(),Some("container"));
    assert!(s.get("/3.flac").is_none());
    assert!(mp4_header(b"\0\0\0 ftypisom"));
    assert!(!mp4_header(b"fLaC1234"));
    assert_eq!(s.get("/1.mp3").unwrap(), "test");
    assert!(s.get("/https://example.org").is_none());
    s.clear();
    assert_ne!(s.put("another"), "http://sound.localhost/1.mp3");
    assert!(s.get("/1.mp3").is_none());
}

//! Only the local WebView can resolve these opaque PCM ranges. A bounded OS pipe
//! applies backpressure when paused. A seek replaces only the affected decoder.
//! librespot 0.8 calls process::exit on a non-premium account, so run each
//! decoder in an isolated child of the same exe. No token in argv or on disk.
use super::*;
use librespot_core::{Session, SpotifyUri, authentication::Credentials};
use librespot_playback::{
    audio_backend::{Sink, SinkError, SinkResult},
    config::PlayerConfig,
    convert::Converter,
    decoder::AudioPacket,
    mixer::NoOpVolume,
    player::{Player, PlayerEvent},
};
use std::io::{Read, Write};
use tauri::http::{Request, Response};
use tokio::{
    io::{AsyncReadExt, AsyncWriteExt},
    process::{Child, Command},
};
const RATE: u64 = 44100;
const BYTES: u64 = RATE * 4;
const KEY: &str = "Spotify не выдал аудиоключ (audio key error) или трек недоступен. Проверьте Premium и попробуйте другой трек.";

struct Pipe<W>(W);
impl<W: Write> Sink for Pipe<W> {
    fn write(&mut self, packet: AudioPacket, converter: &mut Converter) -> SinkResult<()> {
        let samples = packet
            .samples()
            .map_err(|_| SinkError::InvalidParams("PCM".into()))?;
        let pcm = converter.f64_to_s16(samples);
        // Encode into a bounded scratch block instead of allocating a second packet.
        let mut bytes = [0u8; 8192];
        for block in pcm.chunks(bytes.len() / 2) {
            for (dst, sample) in bytes.as_chunks_mut::<2>().0.iter_mut().zip(block) {
                dst.copy_from_slice(&sample.to_le_bytes());
            }
            self.0.write_all(&bytes[..block.len() * 2])
                .map_err(|_| SinkError::OnWrite("closed".into()))?;
        }
        self.0.flush()
            .map_err(|_| SinkError::OnWrite("closed".into()))
    }
}
async fn decode() -> Result<(), i32> {
    let mut buf = String::new();
    std::io::stdin()
        .take(16384)
        .read_to_string(&mut buf)
        .map_err(|_| 2)?;
    let (token, id, start): (String, String, u32) = serde_json::from_str(&buf).map_err(|_| 2)?;
    if !valid(&id) || !accepted() {
        return Err(2);
    }
    let uri = SpotifyUri::from_uri(&format!("spotify:track:{id}")).map_err(|_| 2)?;
    let session = Session::new(SessionConfig::default(), None);
    session
        .connect(Credentials::with_access_token(token), false)
        .await
        .map_err(|_| 3)?;
    let player = Player::new(
        PlayerConfig::default(),
        session,
        Box::new(NoOpVolume),
        || Box::new(Pipe(std::io::stdout())),
    );
    let mut events = player.get_player_event_channel();
    player.load(uri, true, start);
    while let Some(event) = events.recv().await {
        match event {
            PlayerEvent::Unavailable { .. } => return Err(4),
            PlayerEvent::EndOfTrack { .. } => return Ok(()),
            PlayerEvent::Stopped { .. } => return Err(4),
            _ => {}
        }
    }
    Err(3)
}
pub(crate) fn child() -> ! {
    let code = tokio::runtime::Builder::new_multi_thread()
        .worker_threads(2)
        .enable_all()
        .build()
        .map(|rt| rt.block_on(decode()).err().unwrap_or(0))
        .unwrap_or(3);
    std::process::exit(code)
}

struct Reader {
    process: Child,
    offset: u64,
    touched: std::time::Instant,
}
impl Reader {
    async fn start(token: String, id: &str, offset: u64) -> Res<Self> {
        let ms = offset * 1000 / BYTES;
        let mut process = Command::new(std::env::current_exe().map_err(|_| NETWORK)?)
            .arg("--spotify-pcm")
            .creation_flags(0x08000000)
            .kill_on_drop(true)
            .stdin(std::process::Stdio::piped())
            .stdout(std::process::Stdio::piped())
            .stderr(std::process::Stdio::null())
            .spawn()
            .map_err(|_| "Не удалось запустить декодер Spotify")?;
        let input = serde_json::to_vec(&(token, id, ms)).map_err(|_| NETWORK)?;
        process
            .stdin
            .take()
            .ok_or(NETWORK)?
            .write_all(&input)
            .await
            .map_err(|_| NETWORK)?;
        Ok(Self {
            process,
            touched: std::time::Instant::now(),
            offset: ms * RATE / 1000 * 4,
        })
    }
    async fn pull(&mut self, out: &mut [u8]) -> Res<()> {
        let mut pos = 0;
        while pos < out.len() {
            let n = self
                .process
                .stdout
                .as_mut()
                .ok_or(NETWORK)?
                .read(&mut out[pos..])
                .await
                .map_err(|_| NETWORK)?;
            if n == 0 {
                let status = self.process.wait().await.map_err(|_| NETWORK)?;
                match status.code() {
                    Some(0) if out.len() - pos < BYTES as usize => {
                        out[pos..].fill(0);
                        break;
                    }
                    Some(1) => return Err(PREMIUM.into()),
                    Some(4) => return Err(KEY.into()),
                    _ => return Err(NETWORK.into()),
                }
            }
            pos += n;
        }
        self.offset += out.len() as u64;
        Ok(())
    }
}
pub(super) struct Deck {
    pub key: String,
    id: String,
    length: u64,
    reader: AsyncMutex<Option<Reader>>,
    cancel: tokio::sync::watch::Sender<bool>,
}
impl Deck {
    pub fn new(id: &str, duration: u64) -> Self {
        Self {
            key: uuid::Uuid::new_v4().simple().to_string(),
            id: id.to_owned(),
            length: duration * RATE / 1000 * 4 + 44,
            reader: Default::default(),
            cancel: tokio::sync::watch::channel(false).0,
        }
    }
    pub fn reap_idle(self: &Arc<Self>) {
        let weak = Arc::downgrade(self);
        tauri::async_runtime::spawn(async move {
            loop {
                tokio::time::sleep(Duration::from_secs(30)).await;
                let Some(deck) = weak.upgrade() else { break };
                let mut slot = deck.reader.lock().await;
                if slot
                    .as_ref()
                    .is_some_and(|r| r.touched.elapsed() >= Duration::from_secs(45))
                {
                    slot.take();
                }
            }
        });
    }
    pub fn stop(&self) {
        self.cancel.send_replace(true);
        if let Ok(mut r) = self.reader.try_lock() {
            r.take();
        }
    }
    async fn chunk(&self, data: &Data, start: u64, end: u64) -> Res<Vec<u8>> {
        let mut out = vec![0; (end - start + 1) as usize];
        let header = (44_u64.saturating_sub(start) as usize).min(out.len());
        if header > 0 {
            out[..header]
                .copy_from_slice(&wav(self.length as u32)[start as usize..start as usize + header])
        }
        if header == out.len() {
            return Ok(out);
        }
        let offset = start.saturating_sub(44);
        let mut slot = self.reader.lock().await;
        let mut reader = match slot.take() {
            Some(r) if r.offset == offset => r,
            _ => Reader::start(data.spotify_token().await?, &self.id, offset).await?,
        };
        let skip = (offset - reader.offset) as usize;
        if skip > 0 {
            // The output range is still empty here, except for the WAV header.
            let mut remaining = skip;
            let mut scratch = [0u8; 8192];
            while remaining > 0 {
                let n = remaining.min(scratch.len());
                reader.pull(&mut scratch[..n]).await?;
                remaining -= n;
            }
        }
        reader.pull(&mut out[header..]).await?;
        if end + 1 < self.length && !*self.cancel.borrow() {
            reader.touched = std::time::Instant::now();
            *slot = Some(reader)
        }
        Ok(out)
    }
}
fn wav(length: u32) -> [u8; 44] {
    let mut h = [0u8; 44];
    h[..4].copy_from_slice(b"RIFF");
    h[8..16].copy_from_slice(b"WAVEfmt ");
    h[36..40].copy_from_slice(b"data");
    for (pos, n) in [
        (4, length - 8),
        (16, 16),
        (24, RATE as u32),
        (28, BYTES as u32),
        (40, length - 44),
    ] {
        h[pos..pos + 4].copy_from_slice(&n.to_le_bytes())
    }
    h[20] = 1;
    h[22] = 2;
    h[32] = 4;
    h[34] = 16;
    h
}
fn range(raw: &str, length: u64) -> Option<(u64, u64)> {
    let (a, b) = raw.strip_prefix("bytes=")?.split_once('-')?;
    let start = if a.is_empty() {
        length.saturating_sub(b.parse().ok()?)
    } else {
        a.parse().ok()?
    };
    let limit = if start == 0 { 65536 } else { 262144 };
    let end = if b.is_empty() || a.is_empty() {
        length - 1
    } else {
        b.parse::<u64>().ok()?.min(length - 1)
    };
    (start <= end).then(|| (start, end.min(start + limit - 1)))
}
pub(crate) async fn serve(app: tauri::AppHandle, req: Request<Vec<u8>>) -> Res<Response<Vec<u8>>> {
    let data = app.state::<Data>();
    let mut out = Response::builder()
        .header("Access-Control-Allow-Origin", "http://tauri.localhost")
        .header("Access-Control-Allow-Headers", "Range")
        .header("Access-Control-Allow-Methods", "GET, HEAD, OPTIONS")
        .header("Cache-Control", "no-store")
        .header("Accept-Ranges", "bytes")
        .header("Content-Type", "audio/wav");
    if req.method() == "OPTIONS" {
        return out.body(vec![]).map_err(|_| NETWORK.into());
    }
    let key = req
        .uri()
        .path()
        .trim_start_matches('/')
        .trim_end_matches(".wav");
    let d = data
        .spotify
        .decks
        .lock()
        .await
        .iter()
        .find(|x| x.key == key)
        .cloned()
        .ok_or(LOGIN)?;
    let mut cancel = d.cancel.subscribe();
    if *cancel.borrow() || !ready(&data) {
        return Err(LOGIN.into());
    }
    let length = d.length;
    if req.method() == "HEAD" {
        return out
            .header("Content-Length", length)
            .body(vec![])
            .map_err(|_| NETWORK.into());
    }
    let raw = req
        .headers()
        .get("range")
        .and_then(|h| h.to_str().ok())
        .unwrap_or("bytes=0-");
    let Some((start, end)) = range(raw, length) else {
        return out
            .status(416)
            .header("Content-Range", format!("bytes */{length}"))
            .body(vec![])
            .map_err(|_| NETWORK.into());
    };
    out = out
        .status(206)
        .header("Content-Range", format!("bytes {start}-{end}/{length}"))
        .header("Content-Length", end - start + 1);
    let chunk = tokio::select! {
    _=cancel.changed()=>return Err(LOGIN.into()),
    result=tokio::time::timeout(Duration::from_secs(30),d.chunk(&data,start,end))=>result.unwrap_or_else(|_|Err(NETWORK.into()))
    };
    if let Err(message) = &chunk {
        let _ = app.emit_to(
            "main",
            "spotify-error",
            json!({"id":format!("sp_{}",d.id),"error":message}),
        );
    }
    out.body(chunk?).map_err(|_| NETWORK.into())
}
#[test]
fn stereo_ranges() {
    let d = Deck::new("test", 1000);
    assert_eq!(d.length, 176444);
    assert_eq!(&wav(d.length as u32)[40..], &176400u32.to_le_bytes());
    assert_eq!(range("bytes=0-", d.length), Some((0, 65535)));
    assert_eq!(range("bytes=65536-", d.length), Some((65536, 176443)));
    assert_eq!(range("bytes=176444-", d.length), None);
}

#[test]
fn sink_writes_interleaved_stereo() {
    let mut p = Pipe(Vec::new());
    p.write(
        AudioPacket::Samples(vec![0.5, -0.5, 0., 0.]),
        &mut Converter::new(None),
    )
    .unwrap();
    assert_eq!(p.0.len(), 8);
    assert!(i16::from_le_bytes([p.0[0], p.0[1]]) > 16000);
    assert!(i16::from_le_bytes([p.0[2], p.0[3]]) < -16000);
    assert_eq!(&p.0[4..], &[0, 0, 0, 0]);
}

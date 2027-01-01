//! Experimental provider. The WebView only receives public metadata and opaque deck URLs.
use super::*;
use librespot_core::SessionConfig;
use librespot_oauth::{OAuthClientBuilder, OAuthToken};
use std::sync::Arc;
use tokio::sync::Mutex as AsyncMutex;
mod pcm;

const VERSION: &str = "spotify-librespot-v1";
const NETWORK: &str = "Spotify недоступен. Проверьте подключение и доступ к сервису в вашей сети.";
const LOGIN: &str = "Включите экспериментальный Spotify и войдите в аккаунт.";
const PREMIUM: &str = "Для воспроизведения нужна активная подписка Spotify Premium.";
const CONSENT: &str = "spotify_consent.json";
const CREDENTIALS: &str = "spotify_credentials.json";
const PORT: u16 = 8898;

#[derive(Default)]
pub(super) struct Spotify {
    token: AsyncMutex<Option<OAuthToken>>,
    search_results: AsyncMutex<Option<(u64, std::time::Instant, Vec<Value>)>>,
    decks: AsyncMutex<std::collections::VecDeque<Arc<pcm::Deck>>>,
    epoch: AtomicU64,
    login: std::sync::atomic::AtomicBool,
}

fn path(file: &str) -> Res<PathBuf> {
    Ok(dirs::data_local_dir()
        .ok_or("Недоступна папка профиля Windows")?
        .join("meoWWave")
        .join(file))
}
fn consent(accepted: bool, version: &str) -> Res<()> {
    if !accepted || version != VERSION {
        return Err("Подтвердите актуальные условия Spotify".into());
    }
    Ok(())
}
fn accepted() -> bool {
    let Ok(p) = path(CONSENT) else { return false };
    let v = read(&p);
    v["accepted"] == true && v["version"] == VERSION && v["acceptedAt"].is_u64()
}
fn oauth() -> Res<librespot_oauth::OAuthClient> {
    OAuthClientBuilder::new(
        &SessionConfig::default().client_id,
        &format!("http://127.0.0.1:{PORT}/login"),
        vec!["streaming", "user-read-private"],
    )
    .open_in_browser()
    .with_custom_message("Spotify: return to meoWWave. You may close this tab.")
    .build()
    .map_err(|_| "Не удалось настроить вход Spotify".into())
}
fn save(token: &OAuthToken) -> Res<()> {
    if token.refresh_token.is_empty() {
        return Err(LOGIN.into());
    }
    let bytes = local::protect(&mut token.refresh_token.as_bytes().to_vec(), true)?;
    persist(
        &path(CREDENTIALS)?,
        &json!({"version":VERSION,"dpapi":STANDARD.encode(bytes)}),
    )
}
fn refresh_secret() -> Res<String> {
    let v = read(&path(CREDENTIALS)?);
    if v["version"] != VERSION {
        return Err(LOGIN.into());
    }
    let mut bytes = STANDARD
        .decode(v["dpapi"].as_str().ok_or(LOGIN)?)
        .map_err(|_| LOGIN)?;
    String::from_utf8(local::protect(&mut bytes, false)?).map_err(|_| LOGIN.into())
}
fn valid(id: &str) -> bool {
    id.len() == 22 && id.bytes().all(|c| c.is_ascii_alphanumeric())
}
fn metadata(v: &Value) -> Option<Value> {
    let id = v["id"].as_str().filter(|x| valid(x))?;
    let artists: Vec<_> = v["artists"]
        .as_array()?
        .iter()
        .filter_map(|x| x["name"].as_str())
        .collect();
    let cover = v["album"]["images"]
        .as_array()
        .and_then(|a| a.first())
        .and_then(|x| x["url"].as_str())
        .filter(|s| s.starts_with("https://i.scdn.co/"))
        .unwrap_or("");
    Some(
        json!({"source":"spotify","id":format!("sp_{id}"),"title":v["name"].as_str()?,"artist":artists.join(", "),"artists":artists,
 "duration":v["duration_ms"].as_u64()?,"album":v["album"]["name"].as_str().unwrap_or(""),"cover":cover,"available":v["is_playable"]!=false,"explicit":v["explicit"]==true}),
    )
}
async fn request(
    client: &reqwest::Client,
    token: &str,
    endpoint: &str,
    params: &[(&str, &str)],
) -> Res<Value> {
    let r = client
        .get(format!("https://api.spotify.com/v1/{endpoint}"))
        .bearer_auth(token)
        .query(params)
        .send()
        .await
        .map_err(|_| NETWORK)?;
    match r.status().as_u16() {
        401 => Err("Сессия Spotify истекла. Выйдите и войдите снова.".into()),
        403 => Err("Spotify запретил доступ. Проверьте Premium и разрешения приложения.".into()),
        404 => Err("Трек недоступен в вашем режиме".into()),
        429 => Err("Лимит запросов Spotify. Попробуйте позже.".into()),
        200 => r.json().await.map_err(|_| NETWORK.into()),
        _ => Err(NETWORK.into()),
    }
}
fn enabled(d: &Data) -> bool {
    d.settings.lock().is_ok_and(|s| s["spotifyEnabled"] == true)
}
pub(super) fn ready(d: &Data) -> bool {
    enabled(d) && accepted() && path(CREDENTIALS).is_ok_and(|p| p.is_file())
}
struct LoginGuard<'a>(&'a std::sync::atomic::AtomicBool);
impl Drop for LoginGuard<'_> {
    fn drop(&mut self) {
        self.0.store(false, Ordering::SeqCst)
    }
}

#[tauri::command]
pub(super) async fn spotify_login(
    window: WebviewWindow,
    state: tauri::State<'_, Data>,
    consent_accepted: bool,
    consent_version: String,
) -> Res<Value> {
    consent(consent_accepted, &consent_version)?;
    if window.label() != "main"
        || window
            .url()
            .ok()
            .and_then(|u| u.host_str().map(str::to_owned))
            .as_deref()
            != Some("tauri.localhost")
        || !enabled(&state)
    {
        return Err(LOGIN.into());
    }
    let sp = &state.spotify;
    if sp.login.swap(true, Ordering::SeqCst) {
        return Err("Вход уже запущен".into());
    }
    let _guard = LoginGuard(&sp.login);
    let epoch = sp.epoch.load(Ordering::SeqCst);
    let file = path(CONSENT)?;
    fs::create_dir_all(file.parent().ok_or(LOGIN)?).map_err(|_| "Не удалось сохранить согласие")?;
    persist(
        &file,
        &json!({"version":VERSION,"accepted":true,"acceptedAt":std::time::SystemTime::now().duration_since(std::time::UNIX_EPOCH).map_err(|_|LOGIN)?.as_secs()}),
    )?;
    // librespot's loopback listener blocks even in get_access_token_async.
    let client = oauth()?;
    let task = tokio::task::spawn_blocking(move || client.get_access_token());
    let token = match tokio::time::timeout(Duration::from_secs(180), task).await {
        Ok(t) => t.map_err(|_| NETWORK)?.map_err(
            |_| "Вход отменён или не удался. Проверьте сеть и доступность локального порта 8898.",
        )?,
        Err(_) => {
            cancel_callback().await;
            return Err("Время входа истекло. Попробуйте снова.".into());
        }
    };
    let me = request(&state.client, &token.access_token, "me", &[]).await?;
    if me["product"].as_str().is_some_and(|p| p != "premium") {
        return Err(PREMIUM.into());
    }
    let mut current = sp.token.lock().await;
    if !enabled(&state) || epoch != sp.epoch.load(Ordering::SeqCst) || !accepted() {
        return Err(LOGIN.into());
    }
    save(&token)?;
    *current = Some(token);
    Ok(json!({"ok":true}))
}
async fn cancel_callback() {
    use tokio::io::AsyncWriteExt;
    if let Ok(mut s) = tokio::net::TcpStream::connect(("127.0.0.1", PORT)).await {
        let _ = s
            .write_all(b"GET /login?error=cancelled HTTP/1.0\r\n\r\n")
            .await;
    }
}
impl Data {
    async fn spotify_token(&self) -> Res<String> {
        let mut guard = self.spotify.token.lock().await;
        if !ready(self) {
            return Err(LOGIN.into());
        }
        if let Some(t) = guard.as_ref().filter(|t| {
            t.expires_at
                .saturating_duration_since(std::time::Instant::now())
                .as_secs()
                > 60
        }) {
            return Ok(t.access_token.clone());
        }
        let secret = refresh_secret()?;
        let mut t = tokio::time::timeout(
            Duration::from_secs(14),
            oauth()?.refresh_token_async(&secret),
        )
        .await
        .map_err(|_| NETWORK)?
        .map_err(|_| "Spotify не обновил сессию. Проверьте сеть или войдите снова.")?;
        if t.refresh_token.is_empty() {
            t.refresh_token = secret
        }
        save(&t)?;
        let access = t.access_token.clone();
        *guard = Some(t);
        Ok(access)
    }
    pub(super) async fn spotify_logout(&self) -> Res<Value> {
        let sp = &self.spotify;
        sp.epoch.fetch_add(1, Ordering::SeqCst);
        sp.search_results.lock().await.take();
        if sp.login.load(Ordering::SeqCst) {
            cancel_callback().await
        }
        let mut guard = sp.token.lock().await;
        *guard = None;
        for deck in sp.decks.lock().await.drain(..) {
            deck.stop()
        }
        match fs::remove_file(path(CREDENTIALS)?) {
            Ok(()) => {}
            Err(e) if e.kind() == std::io::ErrorKind::NotFound => {}
            Err(_) => return Err("Не удалось удалить локальную сессию Spotify".into()),
        }
        Ok(json!({"ok":true}))
    }
    pub(super) async fn spotify_search(&self, p: &Value) -> Res<Value> {
        let q = p["text"].as_str().unwrap_or("").trim();
        if q.is_empty() {
            return Err("Введите трек или исполнителя".into());
        }
        let epoch = self.spotify.epoch.load(Ordering::SeqCst);
        let access = self.spotify_token().await?;
        let v = request(
            &self.client,
            &access,
            "search",
            &[("type", "track"), ("limit", "10"), ("q", q)],
        )
        .await?;
        let tracks: Vec<_> = v["tracks"]["items"]
            .as_array()
            .ok_or(NETWORK)?
            .iter()
            .filter_map(metadata)
            .collect();
        *self.spotify.search_results.lock().await =
            Some((epoch, std::time::Instant::now(), tracks.clone()));
        Ok(json!({"ok":true,"value":{"tracks":tracks,"albums":[],"artists":[],"playlists":[]}}))
    }
    pub(super) async fn spotify_track(&self, id: &str, play: bool) -> Res<Value> {
        let key = id
            .strip_prefix("sp_")
            .filter(|s| valid(s))
            .ok_or("Некорректный трек Spotify")?;
        let epoch = self.spotify.epoch.load(Ordering::SeqCst);
        let token = self.spotify_token().await?;
        // Reuse public track metadata from this session's last search only.
        let cached = self.spotify.search_results.lock().await.as_ref()
            .filter(|(session, at, _)| *session == epoch && at.elapsed().as_secs() < 60)
            .and_then(|(_, _, rows)| rows.iter().find(|row| row["id"] == id).cloned());
        let track = match cached {
            Some(row) => Some(row),
            None => {
                let v = request(&self.client, &token, &format!("tracks/{key}"), &[]).await?;
                metadata(&v)
            }
        }
            .filter(|x| x["id"] == id && x["available"] == true)
            .ok_or("Трек недоступен в вашем режиме")?;
        if !play {
            return Ok(json!({"ok":true,"track":track}));
        }
        let duration = track["duration"]
            .as_u64()
            .filter(|d| *d > 0 && *d < 20_000_000)
            .ok_or(NETWORK)?;
        let deck = Arc::new(pcm::Deck::new(key, duration));
        let mut decks = self.spotify.decks.lock().await;
        if epoch != self.spotify.epoch.load(Ordering::SeqCst) || !ready(self) {
            return Err(LOGIN.into());
        }
        let url = format!("http://sound.localhost/{}.wav", deck.key);
        deck.reap_idle();
        decks.push_back(deck);
        if decks.len() > 3
            && let Some(d) = decks.pop_front() {
                d.stop()
            }
        Ok(json!({"ok":true,"stream":{"codec":"wav","url":url}}))
    }
}
pub(crate) use pcm::{child, serve};
#[test]
fn rejects_missing_or_stale_consent() {
    assert!(consent(false, VERSION).is_err());
    assert!(consent(true, "spotify-librespot-v0").is_err());
    assert!(consent(true, VERSION).is_ok());
}
#[test]
fn public_metadata_only() {
    let v = json!({"id":"1234567890123456789012","name":"Test","artists":[{"name":"Name"}],"duration_ms":9000,"token":"private","preview_url":"https://example.invalid"});
    let t = metadata(&v).unwrap();
    assert_eq!(t["id"], "sp_1234567890123456789012");
    assert!(!t.to_string().contains("private") && !t.to_string().contains("https"));
    assert!(!valid("https://example.com/abc"));
}

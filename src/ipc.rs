use super::*;

impl Data {
    async fn handle(&self, w: WebviewWindow, c: &str, p: Value) -> Res<Value> {
        let yes = json!({"ok":true});
        if !matches!(c,"check-updates"|"install-update"|"account"|"appeal"|"logout"|"finish-exit"|"window-close"|"window-minimize"|"window-toggle-maximize"|"get-settings"|"memory-saver") && self.active_user().is_none(){
            return Err("UNAUTHORIZED".into());
        }
        if !self.account_linked.load(Ordering::SeqCst) && !matches!(c,"account"|"appeal"|"logout"|"finish-exit"|"window-close"|"window-minimize"|"window-toggle-maximize"|"get-settings"|"memory-saver"|"device-login"|"device-cancel"|"check-updates"|"install-update")
            && !(c=="open-external" && field(&p)=="https://oauth.yandex.ru/device") {
            return Err("YANDEX_REQUIRED".into());
        }
        match c {
            "appeal" => {
                let url=account::appeal_url(p["userId"].as_str().unwrap_or(""));
                if url!="https://t.me/meoWWave_SupportBot" && !url.starts_with("https://t.me/meoWWave_SupportBot?start=appeal_"){return Err("INVALID".into())}
                let explorer=PathBuf::from(std::env::var_os("SystemRoot").ok_or("Windows")?).join("explorer.exe");
                std::process::Command::new(explorer).arg(url).spawn().map_err(|e|e.to_string())?;
                Ok(yes)
            }
            "rooms-http" => {
                let rooms = endpoints::Service::Rooms;
                let urls = rooms.urls();
                if let Some(id)=p["profile"].as_str(){
                    let id=uuid::Uuid::parse_str(id).map_err(|_|"INVALID")?;
                    let client=endpoints::builder().build().map_err(|_|"NETWORK")?;
                    for base in urls{
                        let req=client.get(format!("{base}/profiles/{id}")).build().map_err(|_|"CONFIG")?;
                        if let Ok(res)=endpoints::execute(&client,req).await && !res.status().is_server_error(){
                            let status=res.status().as_u16();
                            let data=res.json::<Value>().await.map_err(|_|"ACCOUNT_BODY")?;
                            rooms.success(&base);
                            return Ok(json!({"status":status,"data":data}))
                        }
                    }
                    return Err("NETWORK".into())
                }
                if let Some(base) = p["success"].as_str() && urls.iter().any(|url|url==base) {
                    rooms.success(base);
                }
                Ok(json!(urls))
            }
            "profile-view" => self.profile_view(&p),
            "account" => self.account(&p).await,
            "configure-hotkeys" | "hotkey-status" => w.state::<keys::Keys>().request((c=="configure-hotkeys").then_some(p)).await,
            "download"=>self.download_track(&p).await,
            "export-library"|"import-library"=>self.transfer(c,&p).await,
            "show-item"|"open-path"|"open-log"=>self.local(c,p).await,
            "discord-update"=>{let s=self.settings.lock().unwrap().clone();w.state::<desktop::Presence>().update(s,&p).await},
            "ai-track"|"ai-artist"|"genius-artist"|"genius-check"|"genius-search"|"genius-song"|"censor-ids"|"censor-titles"=>self.metadata(c,&p).await,
            "check-updates"|"install-update"=>self.update(&w,c=="install-update",&p).await,
            "censor-map" => Ok(json!({"ok":true,"value":self.markers().await?})),
            "spotify-search" => self.spotify_search(&p).await,
            "spotify-logout" => self.spotify_logout().await,
            "get-stream" if field(&p["trackId"]).starts_with("sp_") => self.spotify_track(&field(&p["trackId"]),true).await,
            "room-track" if p["source"]=="spotify"=>self.spotify_track(&field(&p["trackId"]),false).await,
            "room-track" => self.room_track(&p).await,
            "get-bootstrap" | "auth-status" => Ok(self.status()),
            "get-settings" => Ok(self.settings.lock().unwrap().clone()),
            "set-settings" => Ok(json!({"ok":true,"settings":self.patch(&p)?})),
            "memory-saver" => {
                let low=p==true;
                let (tx,rx)=tokio::sync::oneshot::channel();
                w.with_webview(move |native|{
                    use windows_core::Interface;
                    use webview2_com::Microsoft::Web::WebView2::Win32::{ICoreWebView2_19,COREWEBVIEW2_MEMORY_USAGE_TARGET_LEVEL_LOW as LOW,COREWEBVIEW2_MEMORY_USAGE_TARGET_LEVEL_NORMAL as NORMAL};
                    let result=unsafe{native.controller().CoreWebView2().and_then(|v|v.cast::<ICoreWebView2_19>()).and_then(|v|v.SetMemoryUsageTargetLevel(if low{LOW}else{NORMAL}))};
                    let _=tx.send(result.is_ok());
                }).map_err(|e|e.to_string())?;
                Ok(json!({"ok":rx.await.unwrap_or(false)}))
            },
            "profile-photo" => self.profile_photo().await,
            "set-token" | "login" | "device-login" => {
                let seq = self.serial.fetch_add(1, Ordering::SeqCst) + 1;
                if c == "set-token" {
                    self.login(&w, field(&p), seq).await
                } else {
                    self.device(&w, seq).await
                }
            }
            "device-cancel" => {
                self.serial.fetch_add(1, Ordering::SeqCst);
                Ok(json!({"cancelled":true,"ok":true}))
            }
            "logout" => self.account(&json!({"action":"logout"})).await,
            "set-guest" => {
                self.serial.fetch_add(1, Ordering::SeqCst);
                self.patch(&json!({"guest":c=="set-guest"&&p==true}))?;
                let v = self.status();
                let _ = w.emit("volna:auth-changed", &v);
                Ok(v)
            }
            "finish-exit" => { desktop::finish_exit(w.app_handle()); Ok(yes) }
            "window-close" => {
                w.close().map_err(|e| e.to_string())?;
                Ok(yes)
            }
            "window-minimize" => {
                let tray = w.app_handle().tray_by_id("music").is_some()
                    && self.settings.lock().unwrap()["minimizeToTray"] == true;
                if tray {
                    w.hide().map_err(|e| e.to_string())?;
                    let _ = w.emit("volna:tray-hidden", ());
                } else {
                    w.minimize().map_err(|e| e.to_string())?;
                }
                Ok(yes)
            }
            "window-toggle-maximize" => {
                let m = w.is_maximized().unwrap_or(false);
                if m { w.unmaximize() } else { w.maximize() }.map_err(|e| e.to_string())?;
                let v = json!({"maximized":!m});
                let _ = w.emit("volna:window-state", &v);
                Ok(v)
            }
            "fetch-image-data-url" => {
                let url = reqwest::Url::parse(&field(&p)).map_err(|_| "Нет адреса")?;
                let host = url.host_str().unwrap_or("");
                if url.scheme() != "https"
                    || ![
                        "yandex.ru",
                        "yandex.net",
                        "yandex.com",
                        "yastatic.net",
                        "mzstatic.com",
                        "scdn.co",
                        "ytimg.com",
                    ]
                    .iter()
                    .any(|d| host == *d || host.ends_with(&format!(".{d}")))
                {
                    return Err("Недоступный адрес обложки".into());
                }
                let mut response=None;
                // The public image gateway never receives account/session headers.
                if matches!(host,"avatars.yandex.net"|"avatars.mds.yandex.net"|"avatars.yandex.ru"|"avatars.mds.yandex.ru")
                    && url.path().starts_with("/get-") && url.query().is_none() {
                    for base in endpoints::Service::Rooms.urls() {
                        let Some(origin)=base.strip_suffix("/rooms") else {break};
                        let request=self.client.get(format!("{origin}/media")).query(&[("url",url.as_str())])
                            .timeout(endpoints::TIMEOUT).build().map_err(|_|"CONFIG")?;
                        if let Ok(r)=endpoints::execute(&self.client,request).await && r.status().is_success()
                            && r.headers().get("content-type").is_some_and(|v|v.as_bytes().starts_with(b"image/")){
                            response=Some(r);
                            break;
                        }
                    }
                }
                let mut resp=match response {
                    Some(r)=>r,
                    None=>self.client.get(url).send().await.map_err(|_| "Обложка недоступна")?,
                };
                let mime = resp
                    .headers()
                    .get("content-type")
                    .and_then(|s| s.to_str().ok())
                    .unwrap_or("")
                    .split(';')
                    .next()
                    .unwrap_or("")
                    .to_string();
                if !mime.starts_with("image/") {
                    return Err("Нет изображения".into());
                }
                let mut b = Vec::new();
                while let Some(chunk) = resp.chunk().await.map_err(|_| "Ошибка загрузки")?
                {
                    if b.len() + chunk.len() > 6 * 1024 * 1024 {
                        return Err("Большая обложка".into());
                    }
                    b.extend_from_slice(&chunk)
                }
                Ok(json!({"ok":true,"dataUrl":format!("data:{mime};base64,{}",STANDARD.encode(b))}))
            }
            "get-lyrics" => self.song_text(&p).await,
            "list-outputs" => tauri::async_runtime::spawn_blocking(output::list).await.map_err(|e|e.to_string())?,
            "select-output" => tauri::async_runtime::spawn_blocking(move||output::select(p)).await.map_err(|e|e.to_string())?,
            "open-mixer" => {
                std::process::Command::new("explorer.exe")
                    .arg("ms-settings:apps-volume")
                    .spawn()
                    .map_err(|e| e.to_string())?;
                Ok(yes)
            }
            "open-external" => {
                let url = reqwest::Url::parse(&field(&p)).map_err(|_| "Неверная ссылка")?;
                if url.scheme() != "https" {
                    return Err("Только HTTPS".into());
                }
                std::process::Command::new("explorer.exe")
                    .arg(url.as_str())
                    .spawn()
                    .map_err(|e| e.to_string())?;
                Ok(yes)
            }
            "get-downloads" | "get-local-audio" | "find-local-track" | "pick-music-folder"
            | "pick-folder" | "open-folder" | "get-wallpaper" | "pick-wallpaper"
            | "clear-wallpaper" | "get-font" | "pick-font" | "clear-font" => self.local(c, p).await,

            "qa" if std::env::var_os("MEOW_QA").is_some() => {
                persist(&self.dir.join("qa.json"), &p)?;
                Ok(yes)
            }
            _ => self.music(c, &p).await,
        }
    }
}
#[tauri::command]
pub(super) async fn dispatch(
    window: WebviewWindow,
    state: tauri::State<'_, Data>,
    channel: String,
    payload: Value,
) -> Res<Value> {
    if window.label() != "main"
        || window.url().map_err(|e| e.to_string())?.host_str() != Some("tauri.localhost")
    {
        return Err("invalid window".into());
    }
    let c = channel.strip_prefix("volna:").unwrap_or(&channel);
    let result = if c == "get-stream" && payload["foreground"] == true {
        let (tx, rx) = tokio::sync::oneshot::channel();
        state.foreground.lock().map_err(|_| "stream lock")?.replace(tx);
        tokio::select! {
            result = state.handle(window, c, payload) => result,
            _ = rx => Err("Запрос заменён".into()),
        }
    } else {
        state.handle(window, c, payload).await
    };
    Ok(result
        .unwrap_or_else(|e| json!({"ok":false,"error":e,"tracks":[]})))
}

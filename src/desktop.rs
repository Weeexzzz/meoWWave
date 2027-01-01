use super::*;
use tauri::{
    menu::{Menu, MenuItem},
    tray::{MouseButton, MouseButtonState, TrayIconBuilder, TrayIconEvent},
};
use tokio::{
    io::{AsyncReadExt, AsyncWriteExt},
    net::windows::named_pipe::{ClientOptions, NamedPipeClient},
};

static EXIT_PENDING: std::sync::atomic::AtomicBool = std::sync::atomic::AtomicBool::new(false);

pub(super) fn request_exit(app: &tauri::AppHandle) {
    if EXIT_PENDING.swap(true, std::sync::atomic::Ordering::SeqCst) { return; }
    if app.state::<Data>().active_user().is_none() || app.emit_to("main", "volna:prepare-exit", ()).is_err() {
        app.exit(0);
        return;
    }
    let handle = app.clone();
    std::thread::spawn(move || {
        std::thread::sleep(std::time::Duration::from_secs(5));
        handle.exit(0);
    });
}

pub(super) fn finish_exit(app: &tauri::AppHandle) {
    if EXIT_PENDING.load(std::sync::atomic::Ordering::SeqCst) { app.exit(0); }
}

pub(super) fn restore(app: &tauri::AppHandle) {
    if let Some(window) = app.get_webview_window("main") {
        let _ = window.show();
        let _ = window.unminimize();
        let _ = window.set_focus();
        let _ = window.emit("volna:tray-shown", ());
    }
}
pub fn tray(app: &tauri::App) -> tauri::Result<()> {
    let show = MenuItem::with_id(app, "restore", "Открыть meoWWave", true, None::<&str>)?;
    let quit = MenuItem::with_id(app, "quit", "Выйти", true, None::<&str>)?;
    let menu = Menu::with_items(app, &[&show, &quit])?;
    let mut tray = TrayIconBuilder::with_id("music")
        .tooltip("meoWWave")
        .menu(&menu)
        .show_menu_on_left_click(false);
    if let Some(icon) = app.default_window_icon() {
        tray = tray.icon(icon.clone())
    }
    tray.on_menu_event(|app, event| match event.id.as_ref() {
        "restore" => restore(app),
        "quit" => request_exit(app),
        _ => {}
    })
    .on_tray_icon_event(|icon, event| {
        if matches!(
            event,
            TrayIconEvent::Click {
                button: MouseButton::Left,
                button_state: MouseButtonState::Up,
                ..
            }
        ) {
            restore(icon.app_handle())
        }
    })
    .build(app)?;
    Ok(())
}
#[derive(Default)]
pub struct Presence(tokio::sync::Mutex<Option<(String, NamedPipeClient)>>);
async fn send(pipe: &mut NamedPipeClient, op: u32, v: Value) -> Res<()> {
    let bytes = v.to_string().into_bytes();
    let mut packet = Vec::from(op.to_le_bytes());
    packet.extend_from_slice(&(bytes.len() as u32).to_le_bytes());
    packet.extend_from_slice(&bytes);
    pipe.write_all(&packet)
        .await
        .map_err(|_| "Discord отключён".to_string())?;
    loop {
        let kind = pipe.read_u32_le().await.map_err(|e| e.to_string())?;
        let size = pipe.read_u32_le().await.map_err(|e| e.to_string())?;
        if size > 1048576 || kind == 2 {
            return Err("Discord отклонил запрос".into());
        }
        let mut buf = vec![0; size as usize];
        pipe.read_exact(&mut buf).await.map_err(|e| e.to_string())?;
        if kind == 3 {
            let mut pong = Vec::from(4u32.to_le_bytes());
            pong.extend_from_slice(&size.to_le_bytes());
            pong.extend(buf);
            pipe.write_all(&pong).await.map_err(|e| e.to_string())?;
            continue;
        }
        let reply: Value = serde_json::from_slice(&buf).map_err(|e| e.to_string())?;
        if reply["evt"] == "ERROR" {
            return Err("Discord не принял статус".into());
        }
        if reply["evt"] == "READY" || reply["nonce"] == v["nonce"] {
            return Ok(());
        }
    }
}
/// Discord не принимает строки короче двух символов.
fn line(v: &Value) -> String {
    let mut s: String = field(v).chars().take(100).collect();
    while s.chars().count() < 2 {
        s.push('\u{2800}');
    }
    s
}
/// Карточка статуса: трек, обложка, полоса времени и до двух кнопок со ссылками.
fn activity(p: &Value, now: u64) -> Value {
    let track = &p["track"];
    let mut v = json!({"type":2,"name":"meoWWave","details":line(&track["title"]),"state":line(&track["artist"])});
    if p["playing"] == true {
        let start = now.saturating_sub((p["position"].as_f64().unwrap_or(0.) / 1000.) as u64);
        let length = track["duration"].as_u64().unwrap_or(0) / 1000;
        v["timestamps"] = if length > 0 {
            json!({"start":start,"end":start + length})
        } else {
            json!({"start":start})
        };
    } else {
        v["state"] = json!("На паузе");
    }
    let cover = field(&track["cover"]);
    if cover.starts_with("https://") && cover.len() <= 256 {
        v["assets"] = json!({"large_image":cover,"large_text":"meoWWave"});
    }
    let mut buttons = Vec::new();
    let room = &p["room"];
    if let Some(party) = room["party"].as_str().filter(|s| uuid::Uuid::parse_str(s).is_ok()) {
        let n = room["count"].as_u64().unwrap_or(1).clamp(1,32);
        let public = room["listed"] == true;
        let access = if public { "Открытая комната" } else { "Закрытая комната" };
        let name: String = field(&room["name"]).chars().filter(|c| !c.is_control()).take(42).collect();
        let capacity = room["capacity"].as_u64().unwrap_or(32).clamp(n,32);
        v["party"] = json!({"id":party,"size":[n,capacity]});
        let status = format!("{access} · {name} · {n}/{capacity}");
        if track.is_object() {
            let artist: String = field(&v["state"]).chars().take(48).collect();
            v["state"] = json!(format!("{artist} · {status}"));
        } else {
            v["details"] = json!("Совместное прослушивание");
            v["state"] = json!(status);
            if let Some(obj)=v.as_object_mut(){obj.remove("timestamps");}
        }
        if public && n < 32
            && let Some(url) = room["invite"].as_str().filter(|s| s.len() <= 512)
                && let Ok(parsed) = reqwest::Url::parse(url)
                    && parsed.scheme()=="https" && parsed.path()=="/invite" && parsed.query().is_none()
                        && parsed.username().is_empty() && parsed.password().is_none()
                        && parsed.fragment().is_some_and(crate::instance::valid_room) {
                        buttons.push(json!({"label":"Присоединиться","url":url}));
                    }
    }
    if !room.is_object()
    && let Some(list) = p["buttons"].as_array() {
        for b in list {
            let url = field(&b["url"]);
            let label: String = field(&b["label"]).chars().take(31).collect();
            if buttons.len() < 2 && !label.is_empty() && url.starts_with("https://") && url.len() <= 512 {
                buttons.push(json!({"label":label,"url":url}));
            }
        }
    }
    if !buttons.is_empty() {
        v["buttons"] = json!(buttons);
    }
    v
}
#[test]
fn activity_card() {
    let v = activity(&json!({"playing":true,"position":5000,"track":{"title":"A","artist":"BB","duration":60000,"cover":"https://x/y"},
        "buttons":[{"label":"Discord","url":"https://discord.gg/x"},{"label":"bad","url":"http://x"}]}), 100);
    assert_eq!(v["timestamps"], json!({"start":95,"end":155}));
    assert_eq!(v["buttons"].as_array().unwrap().len(), 1);
    assert_eq!(field(&v["details"]).chars().count(), 2);
}
#[test]
fn room_cards() {
    let mut p=json!({"track":{"title":"Music","artist":"Group","duration":60000,"cover":"https://x/y"},
        "playing":true,"position":5000,"room":{"party":uuid::Uuid::new_v4().to_string(),
        "listed":true,"name":"Тест","count":3,"invite":"https://example.org/invite#ABCDE1"}});
    let v=activity(&p,100);
    assert_eq!(v["party"]["size"],json!([3,32]));
    assert_eq!(v["buttons"][0]["label"],"Присоединиться");
    assert_eq!(v["timestamps"],json!({"start":95,"end":155}));
    assert_eq!(v["assets"]["large_image"],"https://x/y");
    assert!(v.get("secrets").is_none());
    p["room"]["count"]=json!(32);
    assert!(activity(&p,100).get("buttons").is_none());
    p["room"]["count"]=json!(1);
    p["room"]["listed"]=json!(false);
    let private=activity(&p,100);
    assert!(!private.to_string().contains("ABCDE1"));
    assert!(private["state"].as_str().unwrap().contains("Закрытая комната"));
    p["room"]=Value::Null;
    assert!(activity(&p,100).get("party").is_none());
}
impl Presence {
    pub async fn update(&self, s: Value, p: &Value) -> Res<Value> {
        let mut guard = self.0.lock().await;
        if s["discordActivity"] != true || (!p["track"].is_object() && !p["room"].is_object()) {
            *guard = None;
            return Ok(json!({"ok":true}));
        }
        let id = field(&s["discordClientId"]);
        let id = if id.is_empty() || id == "1532382113821753354" {
            "1586743319554429031"
        } else {
            &id
        };
        if id.parse::<u64>().is_err() {
            return Err("Проверьте Discord Client ID".into());
        }
        let now = std::time::UNIX_EPOCH.elapsed().unwrap_or_default();
        let activity = activity(p, now.as_secs());
        let mut pipe = guard.take().filter(|(k, _)| k == id).map(|(_, pipe)| pipe);
        tokio::time::timeout(Duration::from_secs(3),async{
 if pipe.is_none(){
 let mut client=(0..10).find_map(|i|ClientOptions::new().open(format!(r"\\.\pipe\discord-ipc-{i}")).ok()).ok_or("Discord не запущен")?;
 send(&mut client,0,json!({"v":1,"client_id":id})).await?;
 pipe=Some(client);
 }
 send(pipe.as_mut().unwrap(),1,json!({"cmd":"SET_ACTIVITY","args":{"pid":std::process::id(),"activity":activity},"nonce":now.as_nanos().to_string()})).await
 }).await.map_err(|_|"Discord не отвечает")??;
        *guard = pipe.map(|v| (id.into(), v));
        Ok(json!({"ok":true}))
    }
}

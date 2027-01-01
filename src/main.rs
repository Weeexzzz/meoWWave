#![windows_subsystem = "windows"]
use base64::{Engine, engine::general_purpose::STANDARD};
use music::field;
use serde_json::{Value, json};
use std::{
    fs,
    path::{Path, PathBuf},
    sync::{
        Mutex,
        atomic::{AtomicU64, Ordering},
    },
    time::Duration,
};
use tauri::{Emitter, Manager, WebviewWindow};
type Res<T> = Result<T, String>;
mod catalog;
mod discovery;
mod collection;
mod local;
mod update;
mod metadata;
mod desktop;
mod instance;
mod library_io;
mod keys;
mod output;
mod music;
mod guest;
mod stream;
mod spotify;
mod text;
mod auth;
mod account;
mod profile_view;
mod stats;
mod endpoints;
mod storage;
mod upgrade;
mod ipc;
mod lyrics;
mod mini;
use storage::{read, persist, merge};
use lyrics::lyrics;
struct Data {
    account_lock: tokio::sync::Mutex<()>,
    foreground: std::sync::Mutex<Option<tokio::sync::oneshot::Sender<()>>>,
    favorites: catalog::Cache,
    dislikes: catalog::Cache,
    streams: stream::Streams,
    spotify: spotify::Spotify,
    dir: PathBuf,
    settings: Mutex<Value>,
    account_linked: std::sync::atomic::AtomicBool,
    account_user: Mutex<Option<(String,u64)>>,
    auth: Mutex<Value>,
    client: reqwest::Client,
    keys: Value,
    wave: tokio::sync::Mutex<music::Wave>,
    serial: AtomicU64,
    downloads: PathBuf,
}
fn main() {
    if std::env::args_os().nth(1).is_some_and(|s|s=="--spotify-pcm"){spotify::child()}
    let instance = if std::env::var_os("MEOW_QA").is_none() {
        instance::queue_link();
        let event = match instance::acquire() {
            Ok(Some(event)) => event,
            Ok(None) => return,
            Err(error) => {
                eprintln!("Не удалось проверить запуск meoWWave: {error}");
                return;
            }
        };
        endpoints::start();
        stats::send_daily_ping();
        Some(event)
    } else {
        None
    };
    tauri::Builder::default()
        .register_asynchronous_uri_scheme_protocol("sound", stream::serve)
        .on_page_load(|view, p| {
            #[cfg(windows)]
            if p.event() == tauri::webview::PageLoadEvent::Started {
                let _ = view.with_webview(|native| {
                    use windows_core::Interface;
                    use webview2_com::Microsoft::Web::WebView2::Win32::ICoreWebView2Settings3;
                    // WebView2 owns the controller on this UI thread. Keep app and editing shortcuts.
                    let result = unsafe {
                        native.controller().CoreWebView2()
                            .and_then(|web| web.Settings())
                            .and_then(|settings| settings.cast::<ICoreWebView2Settings3>())
                            .and_then(|settings| settings.SetAreBrowserAcceleratorKeysEnabled(false))
                    };
                    if let Err(err) = result {
                        eprintln!("WebView2 accelerator settings: {err}");
                    }
                });
            }
            if std::env::var_os("MEOW_QA").is_some()
                && p.event() == tauri::webview::PageLoadEvent::Finished
            {
                let _ = view.eval(include_str!("../tools/qa.js"));
            }
        })
        .setup(move |app| {
            let dir = if std::env::var_os("MEOW_QA").is_some() {
                std::env::temp_dir().join("mw15test")
            } else {
                app.path().app_data_dir()?
            };
            fs::create_dir_all(&dir)?;
            let mut settings: Value = serde_json::from_str(include_str!("defaults.json"))?;
            if std::env::var_os("MEOW_QA").is_none() {
                upgrade::prepare(&dir, &mut settings).map_err(std::io::Error::other)?;
            }
            merge(&mut settings, &read(&dir.join("settings.json")));
            let downloads = read(&dir.join("paths.json"))["folder"]
                .as_str()
                .map(PathBuf::from)
                .unwrap_or(app.path().download_dir()?.join("meoWWave"));
            let data = Data {
                account_lock: Default::default(),
                foreground: Default::default(),
                favorites: Default::default(),
                dislikes: Default::default(),
                streams: Default::default(),
                spotify: Default::default(),
                auth: Mutex::new(Value::Null),
                account_linked: Default::default(),
                account_user: Default::default(),
                dir,
                settings: Mutex::new(settings),
                keys: serde_json::from_str(include_str!(env!("MEOW_CONFIG_PATH")))?,
                downloads,
                serial: AtomicU64::new(0),
                client: reqwest::Client::builder()
                    .user_agent("meoWWave/2.0")
                    .timeout(Duration::from_secs(16))
                    .build()?,
                wave: Default::default(),
            };
            let initial=data.settings.lock().unwrap().clone();
            app.manage(data);
            app.manage(desktop::Presence::default());
            if let Some(event) = instance { desktop::tray(app)?; instance::listen(event, app.handle().clone())?; }
            app.manage(keys::Keys::start(app.handle().clone(),initial));
            Ok(())
        })
        .on_window_event(|w,event|{
            mini::on_event(w,event);
            if w.label()=="main" {
                if let tauri::WindowEvent::CloseRequested{api,..}=event {
                    if w.app_handle().tray_by_id("music").is_some() && w.state::<Data>().settings.lock().unwrap()["minimizeToTray"]==true && w.hide().is_ok(){
                        api.prevent_close();
                        let _ = w.emit("volna:tray-hidden", ());
                    } else {
                        api.prevent_close();
                        desktop::request_exit(w.app_handle());
                    }
                }
                if let tauri::WindowEvent::Resized(_)=event{let _=w.emit("volna:window-state",json!({"maximized":w.is_maximized().unwrap_or(false)}));}
            }
        })
        .invoke_handler(tauri::generate_handler![instance::take_profile,instance::take_room,spotify::spotify_login,
            ipc::dispatch,output::output_pcm,mini::mini_open,mini::mini_close,mini::mini_state,mini::mini_command])
        .run(tauri::generate_context!())
        .expect("meoWWave");
}
#[test]
fn settings() {
    let mut d = json!({"winterMode":"auto"});
    merge(&mut d, &json!({"winterMode":"on","token":"ignored"}));
    assert_eq!(d, json!({"winterMode":"on"}))
}

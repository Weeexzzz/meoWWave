use std::io;
use tauri::Emitter;
use std::os::windows::io::{AsRawHandle, FromRawHandle, OwnedHandle};
use windows_sys::Win32::{
    Foundation::{GetLastError, ERROR_ALREADY_EXISTS, WAIT_OBJECT_0},
    System::Threading::{CreateEventW, SetEvent, WaitForSingleObject, INFINITE},
};

// Auto-reset keeps a launch request pending even while Tauri is still starting.
fn claim(name: &str) -> io::Result<Option<OwnedHandle>> {
    let wide: Vec<_> = name.encode_utf16().chain([0]).collect();
    // SAFETY: null security attributes select defaults, wide lives through the call.
    let raw = unsafe { CreateEventW(std::ptr::null(), 0, 0, wide.as_ptr()) };
    let status = unsafe { GetLastError() };
    if raw.is_null() {
        return Err(io::Error::from_raw_os_error(status as i32));
    }
    // SAFETY: CreateEventW returns an owned handle even for an existing event.
    let event = unsafe { OwnedHandle::from_raw_handle(raw) };
    if status == ERROR_ALREADY_EXISTS {
        if unsafe { SetEvent(event.as_raw_handle()) } == 0 {
            return Err(io::Error::last_os_error());
        }
        return Ok(None);
    }
    Ok(Some(event))
}

pub fn acquire() -> io::Result<Option<OwnedHandle>> {
    claim(r"Local\fun.meowwave.tauri.restore")
}

pub fn listen(event: OwnedHandle, app: tauri::AppHandle) -> io::Result<()> {
    std::thread::Builder::new()
        .name("restore-player".into())
        .spawn(move || {
            // The listener owns the event for the lifetime of the process.
            while unsafe { WaitForSingleObject(event.as_raw_handle(), INFINITE) } == WAIT_OBJECT_0 {
                super::desktop::restore(&app);
                let _ = app.emit_to("main", "profile-pending", ());
                let _ = app.emit_to("main", "room-pending", ());
            }
        })?;
    Ok(())
}

#[test]
fn repeated_launch_signals_first_and_allows_restart() {
    use windows_sys::Win32::Foundation::WAIT_TIMEOUT;
    let name = format!(r"Local\meowwave-test-{}", uuid::Uuid::new_v4());
    let first = claim(&name).unwrap().unwrap();
    for _ in 0..3 {
        assert!(claim(&name).unwrap().is_none());
        assert_eq!(
            unsafe { WaitForSingleObject(first.as_raw_handle(), 0) },
            WAIT_OBJECT_0
        );
        assert_eq!(
            unsafe { WaitForSingleObject(first.as_raw_handle(), 0) },
            WAIT_TIMEOUT
        );
    }
    drop(first);
    assert!(claim(&name).unwrap().is_some());
}

// Only transfer a validated profile UUID or room code across processes. The WebView resolves
// it against the configured rooms service, never a URL supplied on launch.
fn parse_profile(uri: &str) -> Option<uuid::Uuid> {
    let id = uri.strip_prefix("meowwave://profile/")?;
    let parsed = uuid::Uuid::parse_str(id).ok()?;
    (parsed.to_string() == id).then_some(parsed)
}

fn inbox() -> Option<std::path::PathBuf> {
    Some(std::path::PathBuf::from(std::env::var_os("LOCALAPPDATA")?)
        .join("meoWWave").join("pending-profile"))
}

pub(crate) fn valid_room(id: &str) -> bool {
    id.len()==6 && id.bytes().all(|b| b.is_ascii_uppercase() || b.is_ascii_digit())
}

fn parse_room(uri: &str) -> Option<&str> {
    uri.strip_prefix("meowwave://room/").filter(|id| valid_room(id))
}

pub fn queue_link() {
    let Some(arg) = std::env::args_os().nth(1) else {return};
    let Some(uri) = arg.to_str() else {return};
    let Some(mut file) = inbox() else {return};
    let id = if let Some(code)=parse_room(uri) {
        file.set_file_name("pending-room");
        code.to_owned()
    } else if let Some(uuid)=parse_profile(uri) {
        uuid.to_string()
    } else {return};
    let Some(dir) = file.parent() else { return };
    if std::fs::create_dir_all(dir).is_err() { return }
    let tmp = dir.join(uuid::Uuid::new_v4().to_string());
    if std::fs::write(&tmp, &id).is_err() || std::fs::rename(&tmp, file).is_err() {
        let _ = std::fs::remove_file(tmp);
    }
}

#[tauri::command]
pub fn take_profile(window: tauri::WebviewWindow) -> Option<String> {
    if window.label() != "main" { return None }
    take(inbox()?).and_then(|id| uuid::Uuid::parse_str(&id).ok().map(|v|v.to_string()))
}

#[tauri::command]
pub fn take_room(window: tauri::WebviewWindow) -> Option<String> {
    if window.label() != "main" {return None}
    let id=take(inbox()?.with_file_name("pending-room"))?;
    if !valid_room(&id){return None}
    use tauri::Manager;
    super::desktop::restore(window.app_handle());
    Some(id)
}

fn take(file: std::path::PathBuf) -> Option<String> {
    let reading = file.with_extension(uuid::Uuid::new_v4().to_string());
    std::fs::rename(file, &reading).ok()?;
    let raw = std::fs::read_to_string(&reading);
    let _ = std::fs::remove_file(reading);
    raw.ok()
}

#[test]
fn profile_protocol_only_accepts_canonical_ids() {
    let id = uuid::Uuid::new_v4();
    let link = format!("meowwave://profile/{id}");
    assert_eq!(parse_profile(&link), Some(id));
    for url in [format!("{link}?token=bad"), format!("{link}/extra"), format!("https://profile/{id}"), "meowwave://profile/../".to_owned()] {
        assert!(parse_profile(&url).is_none());
    }
}

#[test]
fn room_protocol_only_accepts_codes(){
    assert_eq!(parse_room("meowwave://room/AB123C"),Some("AB123C"));
    for id in ["ab123c","123","ABC123?x","ABC123/","../abc","12Д345","AB123CD"] {
        assert!(parse_room(&format!("meowwave://room/{id}")).is_none());
    }
}

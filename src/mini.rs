//! Мини-плеер: отдельное окно поверх остальных приложений.
use super::*;
use std::sync::atomic::AtomicBool;
use tauri::{LogicalSize, PhysicalPosition, WebviewUrl, WebviewWindowBuilder};
use windows_sys::Win32::UI::Input::KeyboardAndMouse::{GetAsyncKeyState, VK_LBUTTON, VK_RBUTTON};
use windows_sys::Win32::UI::WindowsAndMessaging::{
    HWND_TOPMOST, SWP_ASYNCWINDOWPOS, SWP_NOACTIVATE, SWP_NOZORDER, SWP_NOMOVE, SWP_NOSIZE, SetWindowPos,
};

const LABEL: &str = "mini";
const MIN_SIDE: f64 = 168.;
const MAX_SIDE: f64 = 420.;
const WIDTH: f64 = 260.;
const HEIGHT: f64 = WIDTH;
static KEEPER: AtomicBool = AtomicBool::new(false);
static MINIMIZED: AtomicBool = AtomicBool::new(false);

/// Прямоугольник рабочей области (x, y, ширина, высота) и размер окна в физических пикселях.
fn anchor(place: &str, area: (i32, i32, i32, i32), size: (i32, i32), gap: i32) -> (i32, i32) {
    let (left, top, width, height) = area;
    let x = if place.ends_with("left") {
        left + gap
    } else if place.ends_with("right") {
        left + width - size.0 - gap
    } else {
        left + (width - size.0) / 2
    };
    let y = if place.starts_with("top") {
        top + gap
    } else if place.starts_with("bottom") {
        top + height - size.1 - gap
    } else {
        top + (height - size.1) / 2
    };
    (x, y)
}

/// Сторона, к краю которой поднесли окно, или None, если оно далеко от всех краёв.
fn nearest(area: (i32, i32, i32, i32), pos: (i32, i32), size: (i32, i32), limit: i32) -> Option<&'static str> {
    let (left, top, width, height) = area;
    [
        ("top", pos.1 - top),
        ("left", pos.0 - left),
        ("right", left + width - pos.0 - size.0),
        ("bottom", top + height - pos.1 - size.1),
    ]
    .into_iter()
    .min_by_key(|side| side.1)
    .filter(|side| side.1 <= limit)
    .map(|side| side.0)
}

fn pressed() -> bool {
    // SAFETY: функция только читает состояние кнопок мыши.
    unsafe { GetAsyncKeyState(VK_LBUTTON as i32) < 0 || GetAsyncKeyState(VK_RBUTTON as i32) < 0 }
}

/// Угол, к которому поднесли окно: там плеер становится компактным.
fn corner(area: (i32, i32, i32, i32), pos: (i32, i32), size: (i32, i32), limit: i32) -> Option<&'static str> {
    let (left, top, width, height) = area;
    let (l, r) = (pos.0 - left, left + width - pos.0 - size.0);
    let (t, b) = (pos.1 - top, top + height - pos.1 - size.1);
    if l.min(r) > limit || t.min(b) > limit {
        return None;
    }
    Some(match (t <= b, l <= r) {
        (true, true) => "top-left",
        (true, false) => "top-right",
        (false, true) => "bottom-left",
        (false, false) => "bottom-right",
    })
}

/// Ждёт, пока отпустят мышь, и прилепляет плеер к углу или краю.
fn snap_after_drag(mini: WebviewWindow) {
    let (Ok(start), Ok(grab)) = (mini.outer_position(), mini.cursor_position()) else {
        return;
    };
    tauri::async_runtime::spawn(async move {
        // Двигаем окно сами: системное перетаскивание может рисовать вместо него пустую рамку.
        while pressed() {
            if let Ok(now) = mini.cursor_position() {
                let _ = mini.set_position(PhysicalPosition::new(
                    start.x + (now.x - grab.x) as i32,
                    start.y + (now.y - grab.y) as i32,
                ));
            }
            tokio::time::sleep(Duration::from_millis(8)).await;
        }
        tokio::time::sleep(Duration::from_millis(60)).await;
        let (Ok(pos), Ok(size), Ok(Some(monitor))) =
            (mini.outer_position(), mini.outer_size(), mini.current_monitor())
        else {
            return;
        };
        let area = monitor.work_area();
        let area = (area.position.x, area.position.y, area.size.width as i32, area.size.height as i32);
        let size = (size.width as i32, size.height as i32);
        let scale = monitor.scale_factor();
        let side = corner(area, (pos.x, pos.y), size, (140. * scale) as i32)
            .or_else(|| nearest(area, (pos.x, pos.y), size, (60. * scale) as i32))
            .unwrap_or("free");
        let _ = mini.app_handle().emit_to("main", "mini:command", json!({"name":"place","value":side,"x":pos.x,"y":pos.y}));
    });
}

fn only(window: &WebviewWindow, label: &str) -> Res<()> {
    if window.label() == label {
        Ok(())
    } else {
        Err("invalid window".into())
    }
}

fn put(main: &WebviewWindow, mini: &WebviewWindow, place: &str, x: Option<i32>, y: Option<i32>) -> Res<()> {
    let text = |e: tauri::Error| e.to_string();
    if let ("free", Some(x), Some(y)) = (place, x, y) {
        // Монитор могли отключить: тогда возвращаем окно наверх по центру.
        let size = mini.outer_size().map_err(text)?;
        for monitor in mini.available_monitors().map_err(text)? {
            let (p, s) = (monitor.position(), monitor.size());
            if x+40 < p.x || x+40 >= p.x+s.width as i32 || y+20 < p.y || y+20 >= p.y+s.height as i32 {
                continue;
            }
            // Keep the controls reachable when a square near the edge becomes wide.
            let area = monitor.work_area();
            let left = area.position.x;
            let top = area.position.y;
            let x = x.clamp(left, left + area.size.width.saturating_sub(size.width) as i32);
            let y = y.clamp(top, top + area.size.height.saturating_sub(size.height) as i32);
            return mini.set_position(PhysicalPosition::new(x, y)).map_err(text);
        }
    }
    let place = if place == "free" { "top" } else { place };
    let shown = if mini.is_visible().unwrap_or(false) {
        mini.current_monitor().map_err(text)?
    } else {
        None
    };
    let monitor = shown
        .or(main.current_monitor().map_err(text)?)
        .or(main.primary_monitor().map_err(text)?)
        .ok_or("Монитор не найден")?;
    let area = monitor.work_area();
    let size = mini.outer_size().map_err(text)?;
    let factor = mini.scale_factor().map_err(text)?;
    // Окно могло прийти с монитора с другим масштабом.
    let ratio = monitor.scale_factor() / factor;
    let size = ((size.width as f64 * ratio) as i32, (size.height as f64 * ratio) as i32);
    let gap = (12. * monitor.scale_factor()) as i32;
    let (x, y) = anchor(
        place,
        (area.position.x, area.position.y, area.size.width as i32, area.size.height as i32),
        size,
        gap,
    );
    mini.set_position(PhysicalPosition::new(x, y)).map_err(text)
}

/// Размер окна: слева и справа плеер вытянут в высоту, сверху и снизу в ширину.
const CAPSULE_HEIGHT: f64 = 50.;
fn dimensions(width: Option<f64>, wide: bool) -> (f64, f64) {
    if wide {
        let w = width.unwrap_or(640.).clamp(460.,900.);
        (w, CAPSULE_HEIGHT)
    } else {
        let side = width.unwrap_or(WIDTH).clamp(MIN_SIDE, MAX_SIDE);
        (side, side)
    }
}

#[test]
fn mini_formats() {
    assert_eq!(dimensions(Some(900.), false), (420.,420.));
    assert_eq!(dimensions(Some(120.), false), (168.,168.));
    assert_eq!(dimensions(Some(200.), true), (460.,50.));
    assert_eq!(dimensions(Some(720.), true), (720.,50.));
}

fn fit(mini: &WebviewWindow, width: Option<f64>, wide: bool) -> Res<()> {
    let (w,h) = dimensions(width, wide);
    mini.set_size(LogicalSize::new(w, h)).map_err(|e| e.to_string())
}

// Resize both axes in a single native operation. The opposite corner stays fixed.
fn resize_mini(mini: WebviewWindow, edge: &str) {
    let (Ok(pos), Ok(size), Ok(grab), Ok(hwnd)) =
        (mini.outer_position(), mini.outer_size(), mini.cursor_position(), mini.hwnd())
    else { return };
    let hwnd = hwnd.0 as isize;
    let west = edge.contains('w');
    let north = edge.contains('n');
    let horizontal = west || edge.contains('e');
    let vertical = north || edge.contains('s');
    let wide = size.width > size.height;
    let ratio = if wide { size.width as f64 / size.height.max(1) as f64 } else { 1. };
    let min = (dimensions(Some(0.),wide).0 * mini.scale_factor().unwrap_or(1.)).ceil() as i32;
    let max = if wide { (900. * mini.scale_factor().unwrap_or(1.)).round() as i32 } else { (MAX_SIDE * mini.scale_factor().unwrap_or(1.)).round() as i32 };
    let start = size.width as i32;
    tauri::async_runtime::spawn(async move {
        let mut last = start;
        while pressed() {
            let Ok(now) = mini.cursor_position() else { break };
            let dx = (now.x - grab.x) as i32 * if west { -1 } else { 1 };
            let dy = ((now.y - grab.y) * ratio).round() as i32 * if north { -1 } else { 1 };
            let delta = if horizontal && (!vertical || dx.abs() >= dy.abs()) { dx } else { dy };
            let side = (start + delta).clamp(min, max);
            if side != last {
                let x = pos.x + if west { start-side } else { 0 };
                let height = if wide {size.height as i32} else {side};
                let y = pos.y + if north { size.height as i32-height } else { 0 };
                // SAFETY: HWND belongs to this WebView. Stop on window destruction.
                if unsafe { SetWindowPos(hwnd as _, std::ptr::null_mut(), x, y, side, height,
                    SWP_NOACTIVATE | SWP_ASYNCWINDOWPOS | SWP_NOZORDER) } == 0 { break }
                last = side;
            }
            tokio::time::sleep(Duration::from_millis(12)).await;
        }
    });
}

fn raise(window: &WebviewWindow) {
    if let Ok(hwnd) = window.hwnd() {
        // SAFETY: дескриптор получен у живого окна; Windows сама отклонит устаревший.
        unsafe {
            SetWindowPos(
                hwnd.0 as _,
                HWND_TOPMOST,
                0,
                0,
                0,
                0,
                SWP_NOMOVE | SWP_NOSIZE | SWP_NOACTIVATE | SWP_ASYNCWINDOWPOS,
            );
        }
    }
}

/// Другое окно «поверх всех» может перекрыть плеер, поэтому периодически поднимаем его.
fn keep_on_top(app: tauri::AppHandle) {
    if KEEPER.swap(true, Ordering::SeqCst) {
        return;
    }
    std::thread::spawn(move || {
        while let Some(window) = app.get_webview_window(LABEL) {
            raise(&window);
            std::thread::sleep(Duration::from_millis(1500));
        }
        KEEPER.store(false, Ordering::SeqCst);
    });
}

// Команды асинхронные: создание окна из синхронной команды блокирует WebView2.
#[tauri::command]
pub(super) async fn mini_open(
    passive: Option<bool>,
    window: WebviewWindow,
    place: String,
    x: Option<i32>,
    y: Option<i32>,
    width: Option<f64>,
    wide: Option<bool>,
) -> Res<()> {
    let wide = wide.unwrap_or(false);
    only(&window, "main")?;
    let app = window.app_handle().clone();
    if let Some(mini) = app.get_webview_window(LABEL) {
        mini.set_focusable(!passive.unwrap_or(true)).map_err(|e| e.to_string())?;
        let size = mini.outer_size().map_err(|e| e.to_string())?;
        if (size.width > size.height) != wide || wide || width.is_some_and(|w| (w*mini.scale_factor().unwrap_or(1.)-size.width as f64).abs()>1.) {
            fit(&mini, width, wide)?;
        }
        // Moving an existing window must preserve its current pixel size.
        put(&window, &mini, &place, x, y)?;
        return mini.show().map_err(|e| e.to_string());
    }
    let mini = WebviewWindowBuilder::new(&app, LABEL, WebviewUrl::App("mini.html".into()))
        .title("meoWWave · мини-плеер")
        .inner_size(WIDTH, HEIGHT)
        .resizable(false)
        .maximizable(false)
        .minimizable(false)
        .decorations(false)
        .transparent(true)
        .shadow(false)
        .always_on_top(true)
        .skip_taskbar(true)
        .focused(false)
        .focusable(!passive.unwrap_or(true))
        .visible(false)
        .build()
        .map_err(|e| e.to_string())?;
    fit(&mini, width, wide)?;
    put(&window, &mini, &place, x, y)?;
    mini.show().map_err(|e| e.to_string())?;
    keep_on_top(app);
    Ok(())
}

#[tauri::command]
pub(super) async fn mini_close(window: WebviewWindow) -> Res<()> {
    if let Some(mini) = window.app_handle().get_webview_window(LABEL) {
        mini.destroy().map_err(|e| e.to_string())?;
    }
    Ok(())
}

/// Главное окно → мини-плеер: что играет.
#[tauri::command]
pub(super) async fn mini_state(window: WebviewWindow, state: Value) -> Res<()> {
    only(&window, "main")?;
    window.app_handle().emit_to(LABEL, "mini:state", state).map_err(|e| e.to_string())
}

/// Мини-плеер → главное окно: нажатая кнопка.
#[tauri::command]
pub(super) async fn mini_command(window: WebviewWindow, command: Value) -> Res<()> {
    only(&window, LABEL)?;
    if command["name"] == "open-main" {
        desktop::restore(window.app_handle());
        return Ok(());
    }
    if command["name"] == "resize" {
        resize_mini(window.clone(), command["value"].as_str().unwrap_or("se"));
    }
    if command["name"] == "drag" {
        snap_after_drag(window.clone());
    }
    window.app_handle().emit_to("main", "mini:command", command).map_err(|e| e.to_string())
}

pub(super) fn on_event(window: &tauri::Window, event: &tauri::WindowEvent) {
    let app = window.app_handle();
    match (window.label(), event) {
        // Без этого приложение осталось бы жить ради одного мини-плеера.
        ("main", tauri::WindowEvent::Destroyed) => {
            if let Some(mini) = app.get_webview_window(LABEL) {
                let _ = mini.destroy();
            }
        }
        // Сворачивание на панель задач работает так же, как сворачивание в трей.
        ("main", tauri::WindowEvent::Resized(_)) => {
            let small = window.is_minimized().unwrap_or(false);
            if MINIMIZED.swap(small, Ordering::SeqCst) != small {
                let name = if small { "volna:tray-hidden" } else { "volna:tray-shown" };
                let _ = window.emit(name, ());
            }
        }
        (LABEL, tauri::WindowEvent::Moved(p)) => {
            let _ = app.emit_to("main", "mini:moved", json!({"x":p.x,"y":p.y}));
        }
        (LABEL, tauri::WindowEvent::Resized(s)) => {
            let k = window.scale_factor().unwrap_or(1.);
            let size = json!({"w":s.width as f64 / k,"h":s.height as f64 / k});
            let _ = app.emit_to("main", "mini:resized", size);
        }
        (LABEL, tauri::WindowEvent::Destroyed) => {
            let _ = app.emit_to("main", "mini:closed", Value::Null);
        }
        _ => {}
    }
}

#[test]
fn anchors() {
    let area = (0, 0, 1920, 1040);
    assert_eq!(anchor("top-center", area, (380, 96), 12), (770, 12));
    assert_eq!(anchor("middle-right", area, (380, 96), 12), (1528, 472));
    assert_eq!(anchor("bottom-left", area, (380, 96), 12), (12, 932));
    assert_eq!(anchor("top-right", (-1920, 0, 1920, 1080), (380, 96), 12), (-392, 12));
}

#[test]
fn snapping() {
    let area = (0, 0, 1920, 1040);
    assert_eq!(nearest(area, (700, 20), (380, 96), 60), Some("top"));
    assert_eq!(nearest(area, (-30, 400), (380, 96), 60), Some("left"));
    assert_eq!(nearest(area, (1530, 400), (380, 96), 60), Some("right"));
    assert_eq!(nearest(area, (700, 930), (380, 96), 60), Some("bottom"));
    assert_eq!(nearest(area, (700, 400), (380, 96), 60), None);
}

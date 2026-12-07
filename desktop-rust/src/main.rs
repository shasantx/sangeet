#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]

use serde::{Deserialize, Serialize};
use std::collections::HashMap;
use std::fs;
use std::path::{Path, PathBuf};
use std::sync::atomic::{AtomicBool, Ordering};
use std::sync::{Arc, Mutex, OnceLock};
use std::time::{Duration, SystemTime, UNIX_EPOCH};
use tauri::{
    menu::{Menu, MenuItem, PredefinedMenuItem},
    tray::{MouseButton, MouseButtonState, TrayIconBuilder, TrayIconEvent},
    window::Color,
    LogicalSize, Manager, PhysicalPosition, Theme, WebviewUrl, WebviewWindowBuilder, WindowEvent,
};

static MINI_MODE: AtomicBool = AtomicBool::new(false);
static REMOTE_APP_AVAILABLE: AtomicBool = AtomicBool::new(false);
static DESKTOP_PET_URL: OnceLock<String> = OnceLock::new();
static DESKTOP_PET_STATE: OnceLock<Mutex<DesktopPetState>> = OnceLock::new();
static ACTIVE_DOWNLOADS: OnceLock<Mutex<HashMap<String, Arc<AtomicBool>>>> = OnceLock::new();

fn active_downloads() -> &'static Mutex<HashMap<String, Arc<AtomicBool>>> {
    ACTIVE_DOWNLOADS.get_or_init(|| Mutex::new(HashMap::new()))
}

const PROD_APP_URL: &str = "https://sangeet.shasant.xyz/home";
const DEV_APP_URL: &str = "http://localhost:3000/home";
const MIN_MUSIC_BYTES: u64 = 180 * 1024;
const MAX_SCANNED_TRACKS: usize = 1500;

const DESKTOP_BRIDGE_INIT_SCRIPT: &str = r#"
(function() {
  if (window.SangeetDesktop) return;
  document.documentElement.dataset.platform = 'windows';
  document.addEventListener('keydown', (event) => {
    const key = String(event.key || '').toLowerCase();
    if (key === 'f5' || ((event.ctrlKey || event.metaKey) && key === 'r')) {
      event.preventDefault();
      event.stopImmediatePropagation();
    }
  }, true);
  document.addEventListener('contextmenu', (event) => event.preventDefault(), true);
  const invoke = (cmd, args, options) => {
    const fn = (window.__TAURI__ && window.__TAURI__.core && window.__TAURI__.core.invoke)
      || (window.__TAURI_INTERNALS__ && window.__TAURI_INTERNALS__.invoke);
    if (typeof fn !== 'function') return Promise.reject(new Error('Tauri bridge unavailable'));
    return options ? fn(cmd, args || {}, options) : fn(cmd, args || {});
  };
  const invokeWithFallback = (primaryCmd, primaryArgs, fallbackCmd, fallbackArgs) =>
    invoke(primaryCmd, primaryArgs).catch(() => invoke(fallbackCmd, fallbackArgs));
  window.SangeetDesktop = {
    isNativeApp: () => true,
    platform: 'windows',
    setSystemTheme: (theme) => {
      const t = String(theme || 'dark');
      return invokeWithFallback('set_window_theme', { theme: t }, 'plugin:window|set_theme', { value: t }).catch(() => {});
    },
    scanLocalAudio: () => invoke('scan_local_audio'),
    readLocalAudio: (path) => invoke('read_local_audio', { path: String(path || '') }),
    downloadAudioTrack: (payload) => invoke('download_audio_track', { payload }),
    cancelAudioDownload: (trackId) => invoke('cancel_audio_download', { trackId: String(trackId || '') }),
    saveAudioBytes: (meta, bytes) => invoke('save_audio_bytes', bytes, {
      headers: {
        'x-sangeet-track-id': encodeURIComponent(meta.trackId || ''),
        'x-sangeet-filename': encodeURIComponent(meta.filename || '')
      }
    }),
    openDownloadsFolder: () => invoke('open_downloads_folder'),
    reconnectOnline: () => invoke('reconnect_online'),
    startGoogleLogin: () => invoke('start_google_login'),
    minimizeWindow: () => invokeWithFallback('window_minimize', {}, 'plugin:window|minimize', {}),
    toggleMaximizeWindow: () => invokeWithFallback('window_toggle_maximize', {}, 'plugin:window|toggle_maximize', {}),
    closeWindow: () => invokeWithFallback('window_close', {}, 'plugin:window|hide', {}),
    startDragging: () => invokeWithFallback('window_start_dragging', {}, 'plugin:window|start_dragging', {}),
    moveDesktopPet: (dx, dy) => invoke('move_desktop_pet', { dx, dy }),
    openDesktopPet: () => invoke('open_desktop_pet'),
    closeDesktopPet: () => invoke('close_desktop_pet'),
    setDesktopPetState: (state) => invoke('desktop_pet_set_state', { state }),
    getDesktopPetState: () => invoke('desktop_pet_get_state'),
    desktopPetControl: (action) => invoke('desktop_pet_control', { action })
  };

  // Native frameless window drag + double-click maximize on [data-tauri-drag-region]
  // while never swallowing clicks on interactive buttons, links, inputs, or glass controls.
  document.addEventListener('mousedown', (e) => {
    if (e.button !== 0) return;
    const target = e.target;
    if (!(target instanceof Element)) return;
    if (!target.closest('[data-tauri-drag-region]')) return;
    if (target.closest('button, a, input, textarea, select, [role="button"], .lg-surface, [data-no-drag]')) return;
    if (e.detail === 2) {
      window.SangeetDesktop.toggleMaximizeWindow().catch(() => {});
    } else {
      window.SangeetDesktop.startDragging().catch(() => {});
    }
  });
})();
"#;

#[derive(Debug, Serialize)]
#[serde(rename_all = "camelCase")]
struct ScannedAudioTrack {
    id: String,
    title: String,
    artist: String,
    album: String,
    duration: f64,
    uri: String,
    path: String,
    size_bytes: u64,
}

#[derive(Debug, Deserialize)]
#[serde(rename_all = "camelCase")]
struct DownloadPayload {
    track_id: String,
    url: String,
    title: String,
    artist: String,
    filename: String,
}

#[derive(Debug, Serialize)]
#[serde(rename_all = "camelCase")]
struct DownloadResult {
    ok: bool,
    path: Option<String>,
    size_bytes: Option<u64>,
    error: Option<String>,
}

#[derive(Debug, Clone, Default, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
struct DesktopPetState {
    title: String,
    artist: String,
    has_track: bool,
    is_playing: bool,
}

fn desktop_pet_state() -> &'static Mutex<DesktopPetState> {
    DESKTOP_PET_STATE.get_or_init(|| Mutex::new(DesktopPetState::default()))
}

fn is_audio_extension(path: &Path) -> bool {
    match path.extension().and_then(|e| e.to_str()) {
        Some(ext) => matches!(
            ext.to_ascii_lowercase().as_str(),
            "mp3" | "flac" | "wav" | "m4a" | "aac" | "ogg" | "opus"
        ),
        None => false,
    }
}

fn is_excluded_non_music(path: &Path) -> bool {
    let lower = path.to_string_lossy().to_ascii_lowercase();
    const EXCLUDED: &[&str] = &[
        "ringtone",
        "notification",
        "alarm",
        "recording",
        "soundrecorder",
        "voicerecorder",
        "callrecord",
        "voicemail",
        "whatsapp",
        "telegram",
        "messenger",
        "dictaphone",
        "screenrecord",
        "audiorecord",
        "ptt-",
        "aud-",
        "voice note",
        "voicenote",
    ];
    EXCLUDED.iter().any(|tok| lower.contains(tok))
}

fn collect_music_files(dir: &Path, out: &mut Vec<ScannedAudioTrack>, depth: usize) {
    if depth > 4 || out.len() >= MAX_SCANNED_TRACKS {
        return;
    }
    let Ok(entries) = fs::read_dir(dir) else {
        return;
    };
    for entry in entries.flatten() {
        if out.len() >= MAX_SCANNED_TRACKS {
            break;
        }
        let path = entry.path();
        if is_excluded_non_music(&path) {
            continue;
        }
        if path.is_dir() {
            collect_music_files(&path, out, depth + 1);
            continue;
        }
        if !is_audio_extension(&path) {
            continue;
        }
        let Ok(meta) = entry.metadata() else {
            continue;
        };
        if meta.len() < MIN_MUSIC_BYTES {
            continue;
        }
        let stem = path
            .file_stem()
            .and_then(|s| s.to_str())
            .unwrap_or("Unknown Track")
            .trim()
            .to_string();
        let (artist, title) = if let Some((a, t)) = stem.split_once(" - ") {
            (a.trim().to_string(), t.trim().to_string())
        } else {
            ("Local Music".to_string(), stem)
        };
        let path_str = path.to_string_lossy().to_string();
        let uri = format!("file:///{}", path_str.replace('\\', "/"));
        out.push(ScannedAudioTrack {
            id: format!("win_{}", out.len() + 1),
            title,
            artist,
            album: dir
                .file_name()
                .and_then(|n| n.to_str())
                .unwrap_or("Music")
                .to_string(),
            duration: 0.0,
            uri,
            path: path_str,
            size_bytes: meta.len(),
        });
    }
}

fn resolve_sangeet_music_dir() -> PathBuf {
    let base = std::env::var("USERPROFILE")
        .or_else(|_| std::env::var("HOME"))
        .map(PathBuf::from)
        .unwrap_or_else(|_| PathBuf::from("."));
    base.join("Music").join("Sangeet")
}

fn sanitize_file_component(input: &str) -> String {
    input
        .chars()
        .map(|c| match c {
            '\\' | '/' | ':' | '*' | '?' | '"' | '<' | '>' | '|' => '_',
            c if c.is_control() => '_',
            _ => c,
        })
        .collect::<String>()
        .trim()
        .trim_start_matches('.')
        .to_string()
}

fn filename_with_track_id(requested: &str, track_id: &str, default_ext: &str) -> String {
    let clean_name = sanitize_file_component(requested);
    let clean_id = sanitize_file_component(track_id);
    if clean_name.is_empty() {
        return format!(
            "{}.{default_ext}",
            if clean_id.is_empty() { "track" } else { &clean_id }
        );
    }
    let path = Path::new(&clean_name);
    let stem = path
        .file_stem()
        .and_then(|s| s.to_str())
        .unwrap_or(&clean_name);
    let ext = path
        .extension()
        .and_then(|e| e.to_str())
        .filter(|e| !e.is_empty())
        .unwrap_or(default_ext);
    if !clean_id.is_empty() && !stem.contains(&clean_id) {
        format!("{stem} [{clean_id}].{ext}")
    } else {
        format!("{stem}.{ext}")
    }
}

fn is_valid_audio_file(path: &Path) -> Option<u64> {
    let size = fs::metadata(path).map(|m| m.len()).unwrap_or(0);
    if size < 1024 {
        return None;
    }
    let is_html = fs::File::open(path)
        .and_then(|mut f| {
            use std::io::Read;
            let mut buf = [0u8; 64];
            let n = f.read(&mut buf)?;
            let head = String::from_utf8_lossy(&buf[..n]).to_ascii_lowercase();
            let trimmed = head.trim_start();
            Ok(trimmed.starts_with("<!doctype") || trimmed.starts_with("<html"))
        })
        .unwrap_or(true);
    if is_html {
        None
    } else {
        Some(size)
    }
}

fn atomic_finalize_part(tmp_dest: &Path, dest: &Path) -> std::io::Result<()> {
    if dest.exists() {
        let _ = fs::remove_file(dest);
    }
    fs::rename(tmp_dest, dest)
}

#[tauri::command]
async fn scan_local_audio() -> Result<Vec<ScannedAudioTrack>, String> {
    tauri::async_runtime::spawn_blocking(|| {
        let mut tracks = Vec::new();
        let home = std::env::var("USERPROFILE")
            .or_else(|_| std::env::var("HOME"))
            .map(PathBuf::from)
            .unwrap_or_else(|_| PathBuf::from("."));
        let music_dir = home.join("Music");
        if music_dir.is_dir() {
            collect_music_files(&music_dir, &mut tracks, 0);
        }
        let downloads_sangeet = home.join("Downloads").join("Sangeet");
        if downloads_sangeet.is_dir() {
            collect_music_files(&downloads_sangeet, &mut tracks, 0);
        }
        tracks
    })
    .await
    .map_err(|e| format!("Audio scan failed: {e}"))
}

#[tauri::command]
fn cancel_audio_download(track_id: String) -> bool {
    if let Ok(map) = active_downloads().lock() {
        if let Some(flag) = map.get(&track_id) {
            flag.store(true, Ordering::Relaxed);
            return true;
        }
    }
    false
}

#[tauri::command]
async fn download_audio_track(app: tauri::AppHandle, payload: DownloadPayload) -> DownloadResult {
    if !(payload.url.starts_with("https://") || payload.url.starts_with("http://")) {
        return save_error("Unsupported download URL.");
    }
    let track_key = if payload.track_id.trim().is_empty() {
        payload.url.clone()
    } else {
        payload.track_id.trim().to_string()
    };

    let cancel_flag = Arc::new(AtomicBool::new(false));
    {
        let Ok(mut map) = active_downloads().lock() else {
            return save_error("Download state lock unavailable.");
        };
        if map.contains_key(&track_key) {
            return save_error("This track is already downloading.");
        }
        map.insert(track_key.clone(), cancel_flag.clone());
    }

    let result = tauri::async_runtime::spawn_blocking(move || {
        let target_dir = resolve_sangeet_music_dir();
        if let Err(err) = fs::create_dir_all(&target_dir) {
            return save_error(&format!("Could not create Music/Sangeet folder: {err}"));
        }

        let filename = filename_with_track_id(&payload.filename, &payload.track_id, "mp3");
        let dest = target_dir.join(&filename);
        if let Some(existing_size) = is_valid_audio_file(&dest) {
            return DownloadResult {
                ok: true,
                path: Some(dest.to_string_lossy().to_string()),
                size_bytes: Some(existing_size),
                error: None,
            };
        }

        let nonce = SystemTime::now()
            .duration_since(UNIX_EPOCH)
            .map(|d| d.as_millis())
            .unwrap_or(0);
        let tmp_dest = target_dir.join(format!("{filename}.{nonce}.part"));
        let hdr_dest = target_dir.join(format!("{filename}.{nonce}.hdr"));

        let mut cmd = std::process::Command::new("curl");
        cmd.args([
            "-fsSL",
            "--retry",
            "2",
            "--max-time",
            "120",
            "--connect-timeout",
            "12",
            "-D",
            hdr_dest.to_string_lossy().as_ref(),
            "-A",
            "Sangeet-Desktop/3.0",
            "-o",
            tmp_dest.to_string_lossy().as_ref(),
            &payload.url,
        ]);
        #[cfg(target_os = "windows")]
        {
            use std::os::windows::process::CommandExt;
            const CREATE_NO_WINDOW: u32 = 0x0800_0000;
            cmd.creation_flags(CREATE_NO_WINDOW);
        }

        let mut child = match cmd.spawn() {
            Ok(c) => c,
            Err(err) => {
                let _ = fs::remove_file(&tmp_dest);
                let _ = fs::remove_file(&hdr_dest);
                return save_error(&format!("Failed to start download: {err}"));
            }
        };

        let mut exit_status = None;
        loop {
            if cancel_flag.load(Ordering::Relaxed) {
                let _ = child.kill();
                let _ = child.wait();
                let _ = fs::remove_file(&tmp_dest);
                let _ = fs::remove_file(&hdr_dest);
                return save_error("Download cancelled.");
            }

            let received = fs::metadata(&tmp_dest).map(|m| m.len()).unwrap_or(0);
            let total = fs::read_to_string(&hdr_dest)
                .ok()
                .and_then(|raw| {
                    raw.lines().rev().find_map(|line| {
                        let lower = line.to_ascii_lowercase();
                        lower
                            .strip_prefix("content-length:")
                            .and_then(|v| v.trim().parse::<u64>().ok())
                    })
                })
                .unwrap_or(0);

            if let Some(win) = app.get_webview_window("main") {
                if let Ok(json) = serde_json::to_string(&serde_json::json!({
                    "trackId": payload.track_id,
                    "receivedBytes": received,
                    "totalBytes": total
                })) {
                    let _ = win.eval(&format!("window.__sangeetDesktopDownloadProgress?.({json});"));
                }
            }

            match child.try_wait() {
                Ok(Some(status)) => {
                    exit_status = Some(status);
                    break;
                }
                Ok(None) => std::thread::sleep(Duration::from_millis(220)),
                Err(_) => break,
            }
        }

        let _ = fs::remove_file(&hdr_dest);

        match exit_status {
            Some(exit) if exit.success() => {
                let Some(size) = is_valid_audio_file(&tmp_dest) else {
                    let _ = fs::remove_file(&tmp_dest);
                    return save_error("Downloaded audio response was invalid or empty.");
                };
                if let Err(err) = atomic_finalize_part(&tmp_dest, &dest) {
                    let _ = fs::remove_file(&tmp_dest);
                    return save_error(&format!("Could not finalize downloaded file: {err}"));
                }
                DownloadResult {
                    ok: true,
                    path: Some(dest.to_string_lossy().to_string()),
                    size_bytes: Some(size),
                    error: None,
                }
            }
            _ => {
                let _ = fs::remove_file(&tmp_dest);
                save_error(&format!(
                    "Could not download {} - {}.",
                    payload.artist, payload.title
                ))
            }
        }
    })
    .await
    .unwrap_or_else(|e| save_error(&format!("Download task failed: {e}")));

    if let Ok(mut map) = active_downloads().lock() {
        map.remove(&track_key);
    }
    result
}

const MAX_SAVED_AUDIO_BYTES: usize = 200 * 1024 * 1024;

fn save_error(message: &str) -> DownloadResult {
    DownloadResult {
        ok: false,
        path: None,
        size_bytes: None,
        error: Some(message.to_string()),
    }
}

fn percent_decode(input: &str) -> String {
    fn hex(b: u8) -> Option<u8> {
        match b {
            b'0'..=b'9' => Some(b - b'0'),
            b'a'..=b'f' => Some(b - b'a' + 10),
            b'A'..=b'F' => Some(b - b'A' + 10),
            _ => None,
        }
    }
    let bytes = input.as_bytes();
    let mut out = Vec::with_capacity(bytes.len());
    let mut i = 0;
    while i < bytes.len() {
        if bytes[i] == b'%' && i + 2 < bytes.len() {
            if let (Some(h), Some(l)) = (hex(bytes[i + 1]), hex(bytes[i + 2])) {
                out.push(h * 16 + l);
                i += 3;
                continue;
            }
        }
        out.push(bytes[i]);
        i += 1;
    }
    String::from_utf8_lossy(&out).into_owned()
}

/// Saves audio bytes that were already converted in the WebView (e.g. AAC `.m4a`)
/// into Music/Sangeet. The body is the raw file; name and id come in headers.
#[tauri::command]
async fn save_audio_bytes(request: tauri::ipc::Request<'_>) -> DownloadResult {
    let tauri::ipc::InvokeBody::Raw(data) = request.body() else {
        return save_error("Expected raw audio bytes.");
    };
    if data.is_empty() || data.len() > MAX_SAVED_AUDIO_BYTES {
        return save_error("Audio file is empty or too large.");
    }
    let bytes = data.clone();
    let header = |name: &str| {
        request
            .headers()
            .get(name)
            .and_then(|v| v.to_str().ok())
            .map(percent_decode)
            .unwrap_or_default()
    };
    let track_id = header("x-sangeet-track-id");
    let requested = header("x-sangeet-filename");

    tauri::async_runtime::spawn_blocking(move || {
        let mut filename = filename_with_track_id(&requested, &track_id, "m4a");
        let lower = filename.to_lowercase();
        if !(lower.ends_with(".m4a") || lower.ends_with(".aac") || lower.ends_with(".mp3")) {
            filename.push_str(".m4a");
        }

        let target_dir = resolve_sangeet_music_dir();
        if let Err(err) = fs::create_dir_all(&target_dir) {
            return save_error(&format!("Could not create Music/Sangeet folder: {err}"));
        }
        let dest = target_dir.join(&filename);
        let nonce = SystemTime::now()
            .duration_since(UNIX_EPOCH)
            .map(|d| d.as_millis())
            .unwrap_or(0);
        let tmp_dest = target_dir.join(format!("{filename}.{nonce}.part"));

        if let Err(err) = fs::write(&tmp_dest, &bytes) {
            let _ = fs::remove_file(&tmp_dest);
            return save_error(&format!("Could not write {filename}: {err}"));
        }
        if is_valid_audio_file(&tmp_dest).is_none() {
            let _ = fs::remove_file(&tmp_dest);
            return save_error("Saved audio bytes were invalid or empty.");
        }
        match atomic_finalize_part(&tmp_dest, &dest) {
            Ok(()) => DownloadResult {
                ok: true,
                path: Some(dest.to_string_lossy().to_string()),
                size_bytes: Some(bytes.len() as u64),
                error: None,
            },
            Err(err) => {
                let _ = fs::remove_file(&tmp_dest);
                save_error(&format!("Could not save {filename}: {err}"))
            }
        }
    })
    .await
    .unwrap_or_else(|e| save_error(&format!("Save audio task failed: {e}")))
}

#[tauri::command]
fn set_window_theme(window: tauri::WebviewWindow, theme: String) {
    let is_light = theme.eq_ignore_ascii_case("light");
    let _ = window.set_theme(Some(if is_light { Theme::Light } else { Theme::Dark }));
    let _ = window.set_background_color(Some(if is_light {
        Color(255, 255, 255, 255)
    } else {
        Color(15, 15, 15, 255)
    }));
}

#[tauri::command]
fn window_minimize(window: tauri::WebviewWindow) {
    let _ = window.minimize();
}

#[tauri::command]
fn window_toggle_maximize(window: tauri::WebviewWindow) {
    if window.is_maximized().unwrap_or(false) {
        let _ = window.unmaximize();
    } else {
        let _ = window.maximize();
    }
}

#[tauri::command]
fn window_close(window: tauri::WebviewWindow) {
    let _ = window.hide();
}

#[tauri::command]
fn window_start_dragging(window: tauri::WebviewWindow) {
    let _ = window.start_dragging();
}

#[tauri::command]
async fn open_desktop_pet(app: tauri::AppHandle) -> Result<(), String> {
    if let Some(window) = app.get_webview_window("desktop-pet") {
        let _ = window.show();
        let _ = window.set_focus();
        return Ok(());
    }

    let url = DESKTOP_PET_URL
        .get()
        .and_then(|value| value.parse::<tauri::Url>().ok());
    let source = if REMOTE_APP_AVAILABLE.load(Ordering::Relaxed) {
        url.map(WebviewUrl::External)
            .unwrap_or_else(|| WebviewUrl::App("pet.html".into()))
    } else {
        WebviewUrl::App("pet.html".into())
    };
    let pet = WebviewWindowBuilder::new(&app, "desktop-pet", source)
        .title("Sangeet Pet")
        .decorations(false)
        .transparent(true)
        .always_on_top(true)
        .skip_taskbar(true)
        .resizable(false)
        .shadow(false)
        .inner_size(272.0, 210.0)
        .background_color(Color(0, 0, 0, 0))
        .initialization_script(DESKTOP_BRIDGE_INIT_SCRIPT)
        .on_navigation(|url| {
            if let Some(host) = url.host_str() {
                if is_allowed_webview_host(host) {
                    return true;
                }
            }
            false
        })
        .build()
        .map_err(|error| error.to_string())?;

    // Put the companion on the desktop edge so it reads as an independent window.
    if let Ok(Some(monitor)) = pet.current_monitor() {
        let scale = pet.scale_factor().unwrap_or(1.0);
        let pet_width = (272.0 * scale).round() as i32;
        let margin = (24.0 * scale).round() as i32;
        let monitor_position = monitor.position();
        let monitor_size = monitor.size();
        let x = (monitor_position.x + monitor_size.width as i32 - pet_width - margin)
            .max(monitor_position.x + margin);
        let y = monitor_position.y + margin;
        let _ = pet.set_position(PhysicalPosition::new(x, y));
    }

    let close_handle = pet.clone();
    let app_handle = app.clone();
    pet.on_window_event(move |event| {
        if let WindowEvent::CloseRequested { api, .. } = event {
            api.prevent_close();
            let _ = close_handle.hide();
            notify_main_pet_docked(&app_handle);
        }
    });

    let state = desktop_pet_state().lock().map(|state| state.clone()).unwrap_or_default();
    if let Ok(payload) = serde_json::to_string(&state) {
        let _ = pet.eval(&format!("window.__sangeetDesktopPetState?.({payload});"));
    }
    Ok(())
}

#[tauri::command]
fn close_desktop_pet(app: tauri::AppHandle) {
    if let Some(window) = app.get_webview_window("desktop-pet") {
        let _ = window.hide();
    }
    notify_main_pet_docked(&app);
}

#[tauri::command]
fn move_desktop_pet(window: tauri::WebviewWindow, dx: i32, dy: i32) -> Result<(), String> {
    let position = window.outer_position().map_err(|error| error.to_string())?;
    window
        .set_position(PhysicalPosition::new(position.x + dx, position.y + dy))
        .map_err(|error| error.to_string())
}

fn notify_main_pet_docked(app: &tauri::AppHandle) {
    if let Some(window) = app.get_webview_window("main") {
        let _ = window.eval(
            "window.dispatchEvent(new Event('sangeet:desktop-pet-docked'));",
        );
    }
}

#[tauri::command]
fn desktop_pet_get_state() -> DesktopPetState {
    desktop_pet_state().lock().map(|state| state.clone()).unwrap_or_default()
}

#[tauri::command]
fn desktop_pet_set_state(app: tauri::AppHandle, state: DesktopPetState) {
    if let Ok(mut current) = desktop_pet_state().lock() {
        *current = state.clone();
    }
    let Some(window) = app.get_webview_window("desktop-pet") else {
        return;
    };
    if let Ok(payload) = serde_json::to_string(&state) {
        let _ = window.eval(&format!("window.__sangeetDesktopPetState?.({payload});"));
    }
}

#[tauri::command]
fn desktop_pet_control(app: tauri::AppHandle, action: String) {
    match action.as_str() {
        "play_pause" | "previous" | "next" => {
            if let Some(window) = app.get_webview_window("main") {
                if let Ok(payload) = serde_json::to_string(&action) {
                    let _ = window.eval(&format!(
                        "window.dispatchEvent(new CustomEvent('sangeet:desktop-pet-control', {{detail:{payload}}}));"
                    ));
                }
            }
        }
        "open_app" => show_main_window(&app),
        _ => {}
    }
}

#[tauri::command]
fn open_downloads_folder() {
    let dir = resolve_sangeet_music_dir();
    let _ = fs::create_dir_all(&dir);
    #[cfg(target_os = "windows")]
    {
        let _ = std::process::Command::new("explorer").arg(dir).spawn();
    }
}

#[tauri::command]
async fn read_local_audio(path: String) -> Result<tauri::ipc::Response, String> {
    tauri::async_runtime::spawn_blocking(move || {
        let candidate = PathBuf::from(path.trim());
        if !is_audio_extension(&candidate) {
            return Err("Unsupported audio file type.".to_string());
        }
        let canonical = fs::canonicalize(&candidate).map_err(|_| "Audio file not found.".to_string())?;
        let home = std::env::var("USERPROFILE")
            .or_else(|_| std::env::var("HOME"))
            .map(PathBuf::from)
            .unwrap_or_else(|_| PathBuf::from("."));
        let allowed_roots = [home.join("Music"), home.join("Downloads").join("Sangeet")];
        let is_allowed = allowed_roots
            .iter()
            .filter_map(|root| fs::canonicalize(root).ok())
            .any(|root| canonical.starts_with(&root));
        if !is_allowed {
            return Err("Audio path is outside allowed music folders.".to_string());
        }
        let bytes = fs::read(&canonical).map_err(|e| format!("Failed to read audio file: {e}"))?;
        Ok(tauri::ipc::Response::new(bytes))
    })
    .await
    .map_err(|e| format!("Audio read task failed: {e}"))?
}

#[tauri::command]
fn reconnect_online(window: tauri::WebviewWindow) {
    let url_str = resolve_app_url();
    if let Ok(url) = url_str.parse::<tauri::Url>() {
        let _ = window.navigate(url);
    }
}

#[tauri::command]
fn start_google_login(window: tauri::WebviewWindow) -> Result<(), String> {
    use std::io::{Read, Write};
    use std::net::TcpListener;
    use std::time::{Duration, Instant};

    let listener = TcpListener::bind("127.0.0.1:0")
        .map_err(|e| format!("Failed to start local login callback listener: {e}"))?;
    let port = listener
        .local_addr()
        .map_err(|e| format!("Failed to read listener port: {e}"))?
        .port();
    let _ = listener.set_nonblocking(true);

    let app_url_str = resolve_app_url();
    let parsed_base = app_url_str
        .parse::<tauri::Url>()
        .unwrap_or_else(|_| PROD_APP_URL.parse().expect("valid fallback URL"));
    let base_origin = format!(
        "{}://{}{}",
        parsed_base.scheme(),
        parsed_base.host_str().unwrap_or("sangeet.shasant.xyz"),
        parsed_base
            .port()
            .map(|p| format!(":{p}"))
            .unwrap_or_default()
    );

    let auth_url = format!(
        "{}/api/auth/google?app=desktop&desktopPort={}",
        base_origin, port
    );
    open_in_default_browser(&auth_url);

    let win = window.clone();
    std::thread::spawn(move || {
        let deadline = Instant::now() + Duration::from_secs(180);
        while Instant::now() < deadline {
            match listener.accept() {
                Ok((mut stream, _)) => {
                    let _ = stream.set_read_timeout(Some(Duration::from_secs(5)));
                    let mut buf = [0u8; 8192];
                    let n = stream.read(&mut buf).unwrap_or(0);
                    let req = String::from_utf8_lossy(&buf[..n]);
                    let first_line = req.lines().next().unwrap_or("");
                    let path_and_query = first_line.split_whitespace().nth(1).unwrap_or("");

                    let mut session_val = String::new();
                    let mut return_to_val = String::from("%2Fhome");
                    if let Some((_, query)) = path_and_query.split_once('?') {
                        for pair in query.split('&') {
                            if let Some((k, v)) = pair.split_once('=') {
                                if k == "session" {
                                    session_val = v.to_string();
                                } else if k == "returnTo" {
                                    return_to_val = v.to_string();
                                }
                            }
                        }
                    }

                    let html = "<!doctype html><html><head><meta charset='utf-8'><title>Signed in to Sangeet</title><style>body{margin:0;min-height:100vh;display:grid;place-items:center;background:#0f0f0f;color:#fff;font-family:system-ui,-apple-system,sans-serif}div{text-align:center;padding:28px 36px;border-radius:18px;background:#181818;border:1px solid rgba(255,255,255,.1)}h1{margin:0 0 8px;font-size:18px}p{margin:0;font-size:13px;color:#aaa}</style></head><body><div><h1>Signed in to Sangeet</h1><p>Returning to the app. You can close this browser tab.</p></div><script>setTimeout(function(){window.close()},1200);</script></body></html>";
                    let response = format!(
                        "HTTP/1.1 200 OK\r\nContent-Type: text/html; charset=utf-8\r\nContent-Length: {}\r\nConnection: close\r\n\r\n{}",
                        html.len(),
                        html
                    );
                    let _ = stream.write_all(response.as_bytes());
                    let _ = stream.flush();

                    if !session_val.is_empty() {
                        let complete_url = format!(
                            "{}/api/auth/desktop-complete?session={}&returnTo={}",
                            base_origin, session_val, return_to_val
                        );
                        if let Ok(url) = complete_url.parse::<tauri::Url>() {
                            let _ = win.navigate(url);
                            let _ = win.show();
                            let _ = win.unminimize();
                            let _ = win.set_focus();
                        }
                    }
                    break;
                }
                Err(ref e) if e.kind() == std::io::ErrorKind::WouldBlock => {
                    std::thread::sleep(Duration::from_millis(120));
                }
                Err(_) => break,
            }
        }
    });

    Ok(())
}

fn is_app_url_reachable(url: &tauri::Url) -> bool {
    use std::net::{TcpStream, ToSocketAddrs};
    use std::time::Duration;
    let Some(host) = url.host_str() else {
        return false;
    };
    let port = url.port_or_known_default().unwrap_or(443);
    let Ok(addrs) = (host, port).to_socket_addrs() else {
        return false;
    };
    for addr in addrs.take(3) {
        if TcpStream::connect_timeout(&addr, Duration::from_millis(1800)).is_ok() {
            return true;
        }
    }
    false
}

fn resolve_app_url() -> String {
    if let Ok(custom) = std::env::var("SANGEET_APP_URL") {
        let trimmed = custom.trim();
        if trimmed.starts_with("https://") || trimmed.starts_with("http://") {
            return trimmed.to_string();
        }
    }
    if cfg!(debug_assertions) {
        DEV_APP_URL.to_string()
    } else {
        PROD_APP_URL.to_string()
    }
}

fn is_allowed_webview_host(host: &str) -> bool {
    let h = host.to_ascii_lowercase();
    h == "sangeet.shasant.xyz"
        || h.ends_with(".sangeet.shasant.xyz")
        || h == "localhost"
        || h == "127.0.0.1"
        || h == "google.com"
        || h.ends_with(".google.com")
        || h.ends_with(".gstatic.com")
        || h.ends_with(".googleusercontent.com")
        || h == "youtube.com"
        || h.ends_with(".youtube.com")
        || h == "youtu.be"
}

fn open_in_default_browser(url: &str) {
    if !(url.starts_with("https://") || url.starts_with("http://")) {
        return;
    }
    #[cfg(target_os = "windows")]
    {
        let _ = std::process::Command::new("rundll32")
            .args(["url.dll,FileProtocolHandler", url])
            .spawn();
    }
    #[cfg(target_os = "macos")]
    {
        let _ = std::process::Command::new("open").arg(url).spawn();
    }
    #[cfg(target_os = "linux")]
    {
        let _ = std::process::Command::new("xdg-open").arg(url).spawn();
    }
}

fn trigger_web_control(app: &tauri::AppHandle, script: &str) {
    if let Some(window) = app.get_webview_window("main") {
        let _ = window.eval(script);
    }
}

fn toggle_mini_player(app: &tauri::AppHandle) {
    if let Some(window) = app.get_webview_window("main") {
        let next = !MINI_MODE.load(Ordering::Relaxed);
        MINI_MODE.store(next, Ordering::Relaxed);
        let _ = window.set_always_on_top(next);
        if next {
            let _ = window.set_size(LogicalSize::new(420.0, 680.0));
        } else {
            let _ = window.set_size(LogicalSize::new(1280.0, 820.0));
        }
        let _ = window.show();
        let _ = window.set_focus();
    }
}

fn show_main_window(app: &tauri::AppHandle) {
    if let Some(window) = app.get_webview_window("main") {
        let _ = window.show();
        let _ = window.unminimize();
        let _ = window.set_focus();
    }
}

fn main() {
    let app_url_str = resolve_app_url();
    let app_url: tauri::Url = app_url_str
        .parse()
        .unwrap_or_else(|_| PROD_APP_URL.parse().expect("valid fallback URL"));

    tauri::Builder::default()
        .plugin(tauri_plugin_single_instance::init(|app, _args, _cwd| {
            show_main_window(app);
        }))
        .invoke_handler(tauri::generate_handler![
            scan_local_audio,
            read_local_audio,
            download_audio_track,
            cancel_audio_download,
            save_audio_bytes,
            set_window_theme,
            window_minimize,
            window_toggle_maximize,
            window_close,
            window_start_dragging,
            move_desktop_pet,
            open_desktop_pet,
            close_desktop_pet,
            desktop_pet_get_state,
            desktop_pet_set_state,
            desktop_pet_control,
            open_downloads_folder,
            reconnect_online,
            start_google_login
        ])
        .setup(move |app| {
            let remote_app_available = is_app_url_reachable(&app_url);
            REMOTE_APP_AVAILABLE.store(remote_app_available, Ordering::Relaxed);
            let mut pet_url = app_url.clone();
            pet_url.set_path("/pet");
            let _ = DESKTOP_PET_URL.set(pet_url.to_string());
            let initial_url = if remote_app_available {
                WebviewUrl::External(app_url.clone())
            } else {
                WebviewUrl::App("index.html".into())
            };
            let main_window = WebviewWindowBuilder::new(
                app,
                "main",
                initial_url,
            )
            .title("Sangeet")
            .decorations(false)
            .inner_size(1280.0, 820.0)
            .min_inner_size(400.0, 600.0)
            .background_color(Color(15, 15, 15, 255))
            .theme(Some(Theme::Dark))
            .resizable(true)
            .center()
            .initialization_script(DESKTOP_BRIDGE_INIT_SCRIPT)
            .on_navigation(|url| {
                let scheme = url.scheme();
                if scheme == "about" || scheme == "blob" || scheme == "data" {
                    return true;
                }
                if let Some(host) = url.host_str() {
                    if is_allowed_webview_host(host) {
                        return true;
                    }
                }
                open_in_default_browser(url.as_str());
                false
            })
            .build()?;

            // Hide to system tray when the window close button is clicked so music keeps playing.
            let win_handle = main_window.clone();
            main_window.on_window_event(move |event| {
                if let WindowEvent::CloseRequested { api, .. } = event {
                    api.prevent_close();
                    let _ = win_handle.hide();
                }
            });

            // Build native system tray menu for background playback control
            let show_item = MenuItem::with_id(app, "show", "Open Sangeet", true, None::<&str>)?;
            let mini_item = MenuItem::with_id(app, "mini_player", "Toggle Mini Player", true, None::<&str>)?;
            let sep1 = PredefinedMenuItem::separator(app)?;
            let play_pause_item =
                MenuItem::with_id(app, "play_pause", "Play / Pause", true, None::<&str>)?;
            let next_item = MenuItem::with_id(app, "next", "Next Track", true, None::<&str>)?;
            let prev_item = MenuItem::with_id(app, "prev", "Previous Track", true, None::<&str>)?;
            let sep2 = PredefinedMenuItem::separator(app)?;
            let quit_item = MenuItem::with_id(app, "quit", "Quit Sangeet", true, None::<&str>)?;

            let tray_menu = Menu::with_items(
                app,
                &[
                    &show_item,
                    &mini_item,
                    &sep1,
                    &play_pause_item,
                    &next_item,
                    &prev_item,
                    &sep2,
                    &quit_item,
                ],
            )?;

            let mut tray_builder = TrayIconBuilder::new()
                .tooltip("Sangeet — Music Studio")
                .menu(&tray_menu)
                .show_menu_on_left_click(false)
                .on_menu_event(|app, event| match event.id.as_ref() {
                    "show" => show_main_window(app),
                    "mini_player" => toggle_mini_player(app),
                    "play_pause" => trigger_web_control(
                        app,
                        "document.querySelector('[aria-label=\"Pause\"], [aria-label=\"Play\"]')?.click();",
                    ),
                    "next" => trigger_web_control(
                        app,
                        "document.querySelector('[aria-label=\"Next\"]')?.click();",
                    ),
                    "prev" => trigger_web_control(
                        app,
                        "document.querySelector('[aria-label=\"Previous\"]')?.click();",
                    ),
                    "quit" => app.exit(0),
                    _ => {}
                })
                .on_tray_icon_event(|tray, event| {
                    if let TrayIconEvent::Click {
                        button: MouseButton::Left,
                        button_state: MouseButtonState::Up,
                        ..
                    } = event
                    {
                        show_main_window(tray.app_handle());
                    }
                });

            if let Some(icon) = app.default_window_icon() {
                tray_builder = tray_builder.icon(icon.clone());
            }

            tray_builder.build(app)?;
            Ok(())
        })
        .run(tauri::generate_context!())
        .expect("error while running Sangeet desktop application");
}

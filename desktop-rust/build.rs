fn main() {
    tauri_build::try_build(
        tauri_build::Attributes::new().app_manifest(
            tauri_build::AppManifest::new().commands(&[
                "scan_local_audio",
                "read_local_audio",
                "download_audio_track",
                "save_audio_bytes",
                "set_window_theme",
                "window_minimize",
                "window_toggle_maximize",
                "window_close",
                "window_start_dragging",
                "open_downloads_folder",
                "reconnect_online",
            ]),
        ),
    )
    .expect("failed to run tauri-build");
}

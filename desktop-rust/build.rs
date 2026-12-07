fn main() {
    tauri_build::try_build(
        tauri_build::Attributes::new().app_manifest(
            tauri_build::AppManifest::new().commands(&[
                "scan_local_audio",
                "read_local_audio",
                "download_audio_track",
                "cancel_audio_download",
                "save_audio_bytes",
                "set_window_theme",
                "window_minimize",
                "window_toggle_maximize",
                "window_close",
                "window_start_dragging",
                "move_desktop_pet",
                "open_desktop_pet",
                "close_desktop_pet",
                "desktop_pet_get_state",
                "desktop_pet_set_state",
                "desktop_pet_control",
                "open_downloads_folder",
                "reconnect_online",
            ]),
        ),
    )
    .expect("failed to run tauri-build");
}

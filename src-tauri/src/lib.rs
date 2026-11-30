mod desktop;
mod updater;

pub fn run() {
    desktop::start_key_counter();
    tauri::Builder::default()
        .plugin(tauri_plugin_updater::Builder::new().build())
        .setup(|app| {
            updater::start(app.handle().clone());
            Ok(())
        })
        .invoke_handler(tauri::generate_handler![
            desktop::foreground_window,
            desktop::window_rect,
            desktop::windows_list,
            desktop::key_presses
        ])
        .run(tauri::generate_context!())
        .expect("error while running desk pet");
}

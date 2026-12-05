#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
  tauri::Builder::default()
    .setup(|app| {
      if cfg!(debug_assertions) {
        app.handle().plugin(
          tauri_plugin_log::Builder::default()
            .level(log::LevelFilter::Info)
            .build(),
        )?;
      }
      Ok(())
    })
    // Windows: closing used to make the system "ding". The window was torn
    // down while still visible and active, so Windows had to move the
    // keyboard focus out of the WebView2 while it was being destroyed. Hide
    // the window first (focus leaves the intact webview the normal way), then
    // destroy it a moment later.
    .on_window_event(|window, event| {
      #[cfg(windows)]
      if let tauri::WindowEvent::CloseRequested { api, .. } = event {
        api.prevent_close();
        let _ = window.hide();
        let window = window.clone();
        std::thread::spawn(move || {
          std::thread::sleep(std::time::Duration::from_millis(100));
          let _ = window.destroy();
        });
      }
      #[cfg(not(windows))]
      let _ = (window, event);
    })
    .run(tauri::generate_context!())
    .expect("error while building tauri application");
}

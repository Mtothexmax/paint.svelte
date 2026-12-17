#[cfg(desktop)]
mod updates;

/// Desktop only: saving into the Downloads folder (see src/lib/platform/saveFile.ts).
#[cfg(desktop)]
mod downloads {
  use std::path::{Path, PathBuf};
  use tauri::Manager;

  #[derive(serde::Serialize)]
  pub struct Saved {
    path: String,
    copied: bool,
  }

  /// Decodes the `encodeURIComponent` file name sent in the header.
  pub fn percent_decode(s: &str) -> String {
    let bytes = s.as_bytes();
    let mut out = Vec::with_capacity(bytes.len());
    let mut i = 0;
    while i < bytes.len() {
      if bytes[i] == b'%' && i + 2 < bytes.len() {
        if let Ok(b) = u8::from_str_radix(&s[i + 1..i + 3], 16) {
          out.push(b);
          i += 3;
          continue;
        }
      }
      out.push(bytes[i]);
      i += 1;
    }
    String::from_utf8_lossy(&out).into_owned()
  }

  /// A plain file name: no folders, no characters Windows rejects.
  fn sanitize(name: &str) -> String {
    let cleaned: String = name
      .chars()
      .map(|c| if c.is_control() || r#"<>:"/\|?*"#.contains(c) { '_' } else { c })
      .collect();
    let cleaned = cleaned.trim().trim_end_matches(['.', ' ']).to_string();
    if cleaned.is_empty() { "image.png".into() } else { cleaned }
  }

  /// `dir/name`, or `dir/stem (1).ext`, `(2)`, … if that already exists.
  fn unique_path(dir: &Path, name: &str) -> PathBuf {
    let first = dir.join(name);
    if !first.exists() {
      return first;
    }
    let (stem, ext) = match name.rfind('.') {
      Some(i) if i > 0 => (&name[..i], &name[i..]),
      _ => (name, ""),
    };
    (1..)
      .map(|n| dir.join(format!("{stem} ({n}){ext}")))
      .find(|p| !p.exists())
      .expect("unbounded counter")
  }

  /// Writes the raw request body to the Downloads folder and copies the
  /// resulting path to the clipboard.
  #[tauri::command]
  pub fn save_download(app: tauri::AppHandle, request: tauri::ipc::Request<'_>) -> Result<Saved, String> {
    let tauri::ipc::InvokeBody::Raw(bytes) = request.body() else {
      return Err("expected the file bytes as the request body".into());
    };
    let name = request
      .headers()
      .get("x-file-name")
      .and_then(|v| v.to_str().ok())
      .map(percent_decode)
      .unwrap_or_else(|| "image.png".into());
    let dir = app.path().download_dir().map_err(|e| format!("no Downloads folder: {e}"))?;
    std::fs::create_dir_all(&dir).map_err(|e| e.to_string())?;
    let path = unique_path(&dir, &sanitize(&name));
    std::fs::write(&path, bytes).map_err(|e| format!("could not write {}: {e}", path.display()))?;
    let path = path.to_string_lossy().into_owned();
    let copied = arboard::Clipboard::new().and_then(|mut c| c.set_text(path.clone())).is_ok();
    Ok(Saved { path, copied })
  }
}

/// Desktop only: files on disk — the images Windows / the file manager asks us
/// to open ("Open with", double click), native Open / Save As dialogs, and
/// reading / writing image files (see src/lib/platform/desktopFiles.ts).
#[cfg(desktop)]
mod files {
  use std::path::{Path, PathBuf};
  use std::sync::Mutex;
  use tauri::{Emitter, Manager};

  /// Files waiting to be opened by the page. Filled from the command line at
  /// startup and by later launches (single instance); drained by the page.
  #[derive(Default)]
  pub struct OpenQueue(pub Mutex<Vec<String>>);

  /// The existing files among `args` (a program's own flags are skipped),
  /// relative paths resolved against `cwd`.
  pub fn file_args<I: IntoIterator<Item = String>>(args: I, cwd: &Path) -> Vec<String> {
    args
      .into_iter()
      .filter(|a| !a.starts_with('-'))
      .map(|a| {
        let p = PathBuf::from(&a);
        if p.is_absolute() { p } else { cwd.join(p) }
      })
      .filter(|p| p.is_file())
      .map(|p| p.to_string_lossy().into_owned())
      .collect()
  }

  /// Queues `paths` and tells the page to fetch them.
  pub fn enqueue(app: &tauri::AppHandle, paths: Vec<String>) {
    if paths.is_empty() {
      return;
    }
    if let Ok(mut q) = app.state::<OpenQueue>().0.lock() {
      q.extend(paths);
    }
    let _ = app.emit("open-paths", ());
    if let Some(w) = app.get_webview_window("main") {
      let _ = w.eval("window.__paintOpenPaths && window.__paintOpenPaths()");
    }
  }

  /// The image on the OS clipboard as `[width u32 LE][height u32 LE][RGBA…]`,
  /// or an empty response when there is none. WebView2 often hands the page no
  /// image for a picture copied in a browser (only its HTML / URL), so the
  /// page asks for the pixels here (src/lib/platform/desktopClipboard.ts).
  #[tauri::command]
  pub fn read_clipboard_image() -> tauri::ipc::Response {
    let Ok(img) = arboard::Clipboard::new().and_then(|mut c| c.get_image()) else {
      return tauri::ipc::Response::new(Vec::new());
    };
    let mut out = Vec::with_capacity(8 + img.bytes.len());
    out.extend_from_slice(&(img.width as u32).to_le_bytes());
    out.extend_from_slice(&(img.height as u32).to_le_bytes());
    out.extend_from_slice(&img.bytes);
    tauri::ipc::Response::new(out)
  }

  #[tauri::command]
  pub fn take_open_paths(queue: tauri::State<'_, OpenQueue>) -> Vec<String> {
    queue.0.lock().map(|mut q| std::mem::take(&mut *q)).unwrap_or_default()
  }

  #[tauri::command]
  pub fn path_exists(path: String) -> bool {
    Path::new(&path).is_file()
  }

  #[tauri::command]
  pub fn read_file(path: String) -> Result<tauri::ipc::Response, String> {
    std::fs::read(&path)
      .map(tauri::ipc::Response::new)
      .map_err(|e| format!("could not read {path}: {e}"))
  }

  /// Writes the raw request body to the path in the `x-file-path` header
  /// (percent-encoded). Writes a temporary file first and renames it, so a
  /// failed save never leaves the original half-written.
  #[tauri::command]
  pub fn write_file(request: tauri::ipc::Request<'_>) -> Result<(), String> {
    let tauri::ipc::InvokeBody::Raw(bytes) = request.body() else {
      return Err("expected the file bytes as the request body".into());
    };
    let path = request
      .headers()
      .get("x-file-path")
      .and_then(|v| v.to_str().ok())
      .map(crate::downloads::percent_decode)
      .ok_or("missing x-file-path header")?;
    let path = PathBuf::from(path);
    let tmp = path.with_extension(format!(
      "{}.part",
      path.extension().and_then(|e| e.to_str()).unwrap_or("tmp")
    ));
    std::fs::write(&tmp, bytes).map_err(|e| format!("could not write {}: {e}", path.display()))?;
    std::fs::rename(&tmp, &path).map_err(|e| {
      let _ = std::fs::remove_file(&tmp);
      format!("could not write {}: {e}", path.display())
    })
  }

  const OPEN_EXTENSIONS: &[&str] = &["png", "jpg", "jpeg", "webp", "gif", "bmp", "svg", "avif", "ico", "tif", "tiff", "tga", "psd", "pdn"];

  /// Open: `dir` is the folder to start in (the last one used), if it
  /// still exists.
  #[tauri::command]
  pub async fn pick_open_files(window: tauri::WebviewWindow, dir: Option<String>) -> Vec<String> {
    let mut dialog = rfd::AsyncFileDialog::new()
      .set_parent(&window)
      .set_title("Open")
      .add_filter("Images", OPEN_EXTENSIONS)
      .add_filter("All files", &["*"]);
    if let Some(dir) = dir.filter(|d| Path::new(d).is_dir()) {
      dialog = dialog.set_directory(dir);
    }
    dialog
      .pick_files()
      .await
      .unwrap_or_default()
      .into_iter()
      .map(|f| f.path().to_string_lossy().into_owned())
      .collect()
  }

  /// Save As: `name` is the suggested file name, `dir` the folder to start
  /// in (the current file's), `ext` the extension whose filter comes first.
  #[tauri::command]
  pub async fn pick_save_file(
    window: tauri::WebviewWindow,
    name: String,
    dir: Option<String>,
    ext: String,
  ) -> Option<String> {
    let filters: [(&str, &[&str]); 7] = [
      ("PNG image", &["png"]),
      ("JPEG image", &["jpg", "jpeg"]),
      ("WebP image", &["webp"]),
      ("TIFF image", &["tiff", "tif"]),
      ("TGA image", &["tga"]),
      ("Photoshop document (keeps layers)", &["psd"]),
      ("Paint.NET document (keeps layers)", &["pdn"]),
    ];
    let mut dialog = rfd::AsyncFileDialog::new()
      .set_parent(&window)
      .set_title("Save As")
      .set_file_name(&name);
    if let Some(dir) = dir.filter(|d| Path::new(d).is_dir()) {
      dialog = dialog.set_directory(dir);
    }
    // The current format first: Windows preselects the first filter.
    let first = filters.iter().position(|(_, exts)| exts.contains(&ext.as_str())).unwrap_or(0);
    dialog = dialog.add_filter(filters[first].0, filters[first].1);
    for (i, (label, exts)) in filters.iter().enumerate() {
      if i != first {
        dialog = dialog.add_filter(*label, exts);
      }
    }
    dialog.save_file().await.map(|f| f.path().to_string_lossy().into_owned())
  }
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
  let builder = tauri::Builder::default();
  #[cfg(desktop)]
  let builder = builder
    // Must be the first plugin: a second launch exits right here and its
    // files go to the window that is already open.
    .plugin(tauri_plugin_single_instance::init(|app, argv, cwd| {
      use tauri::Manager;
      files::enqueue(app, files::file_args(argv.into_iter().skip(1), std::path::Path::new(&cwd)));
      if let Some(w) = app.get_webview_window("main") {
        let _ = w.unminimize();
        let _ = w.set_focus();
      }
    }))
    .manage(files::OpenQueue::default())
    // Files dropped on the window (from Explorer / the file manager) open
    // like "Open with": by path, so Save writes back to them.
    .on_window_event(|window, event| {
      if let tauri::WindowEvent::DragDrop(tauri::DragDropEvent::Drop { paths, .. }) = event {
        use tauri::Manager;
        let paths = paths
          .iter()
          .filter(|p| p.is_file())
          .map(|p| p.to_string_lossy().into_owned())
          .collect();
        files::enqueue(window.app_handle(), paths);
      }
    })
    .invoke_handler(tauri::generate_handler![
      downloads::save_download,
      files::take_open_paths,
      files::read_file,
      files::path_exists,
      files::write_file,
      files::pick_open_files,
      files::pick_save_file,
      files::read_clipboard_image,
      updates::install_kind,
      updates::install_update,
      updates::open_link
    ]);
  let app = builder
    .setup(|app| {
      if cfg!(debug_assertions) {
        app.handle().plugin(
          tauri_plugin_log::Builder::default()
            .level(log::LevelFilter::Info)
            .build(),
        )?;
      }
      // Files from the command line ("Open with", double click on an image).
      #[cfg(desktop)]
      {
        use tauri::Manager;
        let cwd = std::env::current_dir().unwrap_or_default();
        let paths = files::file_args(std::env::args().skip(1), &cwd);
        if let Ok(mut q) = app.state::<files::OpenQueue>().0.lock() {
          q.extend(paths);
        }
      }
      Ok(())
    })
    .build(tauri::generate_context!())
    .expect("error while building tauri application");
  app.run(|_app, _event| {
    // macOS hands files over as an event instead of arguments.
    #[cfg(target_os = "macos")]
    if let tauri::RunEvent::Opened { urls } = _event {
      let paths = urls
        .into_iter()
        .filter_map(|u| u.to_file_path().ok())
        .map(|p| p.to_string_lossy().into_owned())
        .collect();
      files::enqueue(_app, paths);
    }
  });
}

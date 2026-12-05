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
  fn percent_decode(s: &str) -> String {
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

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
  let builder = tauri::Builder::default();
  #[cfg(desktop)]
  let builder = builder.invoke_handler(tauri::generate_handler![downloads::save_download]);
  builder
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
    .run(tauri::generate_context!())
    .expect("error while building tauri application");
}

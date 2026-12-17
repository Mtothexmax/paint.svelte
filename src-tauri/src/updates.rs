//! Desktop only: new versions (the page looks for them, see
//! src/lib/services/updateService.ts) and links into the user's browser.

use std::path::{Path, PathBuf};
use std::process::Command;

/// Only our own release files are ever downloaded and started.
const RELEASES: &str = "https://github.com/Mtothexmax/paint.svelte/releases/download/";

/// How this copy was installed: "store" (a store updates it), "setup" (the
/// Windows setup program, which can update it in place) or "manual".
#[tauri::command]
pub fn install_kind() -> &'static str {
  if from_store() {
    return "store";
  }
  // The setup program puts its uninstaller beside the app; the .msi does not.
  let setup = cfg!(windows)
    && std::env::current_exe().is_ok_and(|exe| exe.with_file_name("uninstall.exe").is_file());
  if setup { "setup" } else { "manual" }
}

#[cfg(windows)]
fn from_store() -> bool {
  #[link(name = "kernel32")]
  unsafe extern "system" {
    fn GetCurrentPackageFullName(length: *mut u32, name: *mut u16) -> i32;
  }
  const APPMODEL_ERROR_NO_PACKAGE: i32 = 15700;
  let mut length = 0u32;
  // SAFETY: with a length of 0 the function only reports the length it needs.
  unsafe { GetCurrentPackageFullName(&mut length, std::ptr::null_mut()) != APPMODEL_ERROR_NO_PACKAGE }
}

#[cfg(not(windows))]
fn from_store() -> bool {
  std::env::var_os("SNAP").is_some() || std::env::var_os("FLATPAK_ID").is_some()
}

/// The file name of a release file; an error for any other address.
fn release_file(url: &str) -> Result<&str, String> {
  let plain = |s: &str| !s.is_empty() && !s.contains("..") && s.chars().all(|c| c.is_ascii_alphanumeric() || "._-".contains(c));
  match url.strip_prefix(RELEASES).and_then(|rest| rest.split_once('/')) {
    Some((tag, name)) if plain(tag) && plain(name) && name.ends_with("-setup.exe") => Ok(name),
    _ => Err("not a setup program of this app".into()),
  }
}

fn sha256(path: &Path) -> Result<String, String> {
  use sha2::{Digest, Sha256};
  let bytes = std::fs::read(path).map_err(|e| e.to_string())?;
  Ok(Sha256::digest(&bytes).iter().map(|b| format!("{b:02x}")).collect())
}

/// Downloads the setup program into a folder of its own and checks it against
/// the checksum GitHub lists for it. Uses the curl that is part of Windows.
fn download(url: &str, checksum: &str) -> Result<PathBuf, String> {
  let name = release_file(url)?;
  let stamp = std::time::SystemTime::now().duration_since(std::time::UNIX_EPOCH).map_or(0, |d| d.as_nanos());
  let dir = std::env::temp_dir().join(format!("paint-update-{stamp}"));
  std::fs::create_dir(&dir).map_err(|e| e.to_string())?;
  let path = dir.join(name);
  let root = std::env::var_os("SystemRoot").unwrap_or_else(|| r"C:\Windows".into());
  let mut curl = Command::new(Path::new(&root).join("System32").join("curl.exe"));
  curl.args(["--fail", "--silent", "--show-error", "--location", "--proto", "=https", "--connect-timeout", "20", "--output"]);
  curl.arg(&path).arg("--url").arg(url);
  #[cfg(windows)]
  {
    use std::os::windows::process::CommandExt;
    curl.creation_flags(0x0800_0000); // CREATE_NO_WINDOW
  }
  let result = curl
    .output()
    .map_err(|e| e.to_string())
    .and_then(|out| if out.status.success() { Ok(()) } else { Err(String::from_utf8_lossy(&out.stderr).trim().to_string()) })
    .and_then(|()| sha256(&path))
    .and_then(|sum| if sum.eq_ignore_ascii_case(checksum) { Ok(()) } else { Err("the download is damaged".into()) });
  if let Err(e) = result {
    let _ = std::fs::remove_dir_all(&dir);
    return Err(e);
  }
  Ok(path)
}

/// Downloads the setup program, starts it and closes the app; the setup
/// program replaces the app and opens it again.
#[tauri::command(async)]
pub fn install_update(app: tauri::AppHandle, url: String, checksum: String) -> Result<(), String> {
  if install_kind() != "setup" {
    return Err("this copy cannot update itself".into());
  }
  let setup = download(&url, &checksum)?;
  // /P: progress window only, /R: open the app again (Tauri's setup program).
  Command::new(&setup).args(["/P", "/R", "/UPDATE"]).spawn().map_err(|e| e.to_string())?;
  app.exit(0);
  Ok(())
}

/// Opens a web page in the user's browser.
#[tauri::command(async)]
pub fn open_link(url: String) -> Result<(), String> {
  if !url.starts_with("https://") || url.chars().any(|c| c.is_whitespace() || c.is_control() || c == '"') {
    return Err("not a web address".into());
  }
  let mut open = if cfg!(windows) {
    let mut c = Command::new("rundll32.exe");
    c.arg("url.dll,FileProtocolHandler");
    c
  } else if cfg!(target_os = "macos") {
    Command::new("open")
  } else {
    Command::new("xdg-open")
  };
  open.arg(&url).spawn().map(|_| ()).map_err(|e| e.to_string())
}

#[cfg(test)]
mod tests {
  use super::*;

  #[test]
  fn only_our_setup_program() {
    let ok = format!("{RELEASES}v0.4.0/paint.svelte_0.4.0_x64-setup.exe");
    assert_eq!(release_file(&ok), Ok("paint.svelte_0.4.0_x64-setup.exe"));
    for bad in [
      "https://example.com/v1/x-setup.exe".to_string(),
      format!("{RELEASES}v1/../../../../other/x-setup.exe"),
      format!("{RELEASES}v1/a/b-setup.exe"),
      format!("{RELEASES}v1/x.msi"),
      format!("{RELEASES}v1/..\\x-setup.exe"),
      format!("{RELEASES}v1/%2e%2e-setup.exe"),
    ] {
      assert!(release_file(&bad).is_err(), "{bad}");
    }
  }

  /// Needs the network: `cargo test -- --ignored`.
  #[test]
  #[ignore]
  #[cfg(windows)]
  fn downloads_and_checks() {
    let url = format!("{RELEASES}v0.3.9/paint.svelte_0.3.9_x64-setup.exe");
    let sum = std::env::var("SETUP_SHA256").expect("SETUP_SHA256");
    let path = download(&url, &sum).unwrap();
    assert!(path.is_file());
    std::fs::remove_dir_all(path.parent().unwrap()).unwrap();
    assert!(download(&url, &"0".repeat(64)).unwrap_err().contains("damaged"));
  }
}

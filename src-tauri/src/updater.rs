//! Quiet self-update. Every few hours look for a newer signed build, fetch it in the background,
//! and put it in while nobody is at the keyboard or mouse, or straight away at the next start-up.
//! The installer runs silently and starts the pet again; nothing is ever shown.
//!
//! GitHub is the source of truth, but it is often slow or unreachable from mainland China, so the
//! same release is tried through a list of public GitHub proxies as well. Proxies cannot tamper
//! with the package: it is verified against the minisign public key in `tauri.conf.json` before it
//! is cached and again before it is installed.

use std::path::PathBuf;
use std::time::Duration;
use tauri::{AppHandle, Emitter, Manager, Url};
use tauri_plugin_updater::{Update, UpdaterExt};

/// Public GitHub proxies, tried in order after the direct connection. They come and go: edit
/// freely, a new list only reaches users with the next release (or a self-hosted endpoint in
/// `tauri.conf.json`, which is tried last and is never rewritten).
const MIRRORS: &[&str] = &["https://ghfast.top/", "https://gh-proxy.com/"];

const FIRST_CHECK: Duration = Duration::from_secs(3);
const RECHECK: Duration = Duration::from_secs(4 * 60 * 60);
const RETRY: Duration = Duration::from_secs(30 * 60);
const IDLE: Duration = Duration::from_secs(10 * 60);
// a blocked host can hang a request for ever, so every source gets a short leash for the manifest
// and a longer one for the installer itself
const CHECK_TIMEOUT: Duration = Duration::from_secs(20);
const DOWNLOAD_TIMEOUT: Duration = Duration::from_secs(300);

enum Found {
    Nothing,
    Failed,
    Ready { update: Update, bytes: Vec<u8>, cached: bool },
}

pub fn start(app: AppHandle) {
    // `tauri dev` must never install the published build over itself
    if cfg!(debug_assertions) {
        return;
    }
    std::thread::spawn(move || {
        std::thread::sleep(FIRST_CHECK);
        // the check made right after launch installs at once: opening the pet is the update moment
        let mut at_launch = true;
        loop {
            let wait = match tauri::async_runtime::block_on(find(&app)) {
                Found::Nothing => {
                    if let Some(p) = cache_file(&app) {
                        let _ = std::fs::remove_file(p);
                    }
                    RECHECK
                }
                Found::Failed => RETRY,
                Found::Ready { update, bytes, cached } => {
                    let _ = app.emit("update-ready", update.version.clone());
                    // a package fetched in an earlier run goes in at once (the pet has only just
                    // appeared); a fresh one waits until the user has stepped away
                    if !cached && !at_launch {
                        while idle_for() < IDLE {
                            std::thread::sleep(Duration::from_secs(30));
                        }
                    }
                    // on Windows this starts the installer and exits; we only get here on failure
                    if update.install(&bytes).is_err() {
                        if let Some(p) = cache_file(&app) {
                            let _ = std::fs::remove_file(p);
                        }
                    }
                    RETRY
                }
            };
            at_launch = false;
            std::thread::sleep(wait);
        }
    });
}

/// (manifest url, prefix to put in front of a github.com download url)
fn sources(app: &AppHandle) -> Vec<(Url, &'static str)> {
    let configured: Vec<Url> = app
        .config()
        .plugins
        .0
        .get("updater")
        .and_then(|u| u.get("endpoints"))
        .and_then(|e| e.as_array())
        .map(|a| a.iter().filter_map(|v| Url::parse(v.as_str()?).ok()).collect())
        .unwrap_or_default();
    let mut out = Vec::new();
    // the GitHub manifest(s), direct and through each proxy
    let github: Vec<&Url> = configured.iter().filter(|u| u.host_str() == Some("github.com")).collect();
    for u in &github {
        out.push(((*u).clone(), ""));
    }
    for prefix in MIRRORS {
        for u in &github {
            if let Ok(m) = Url::parse(&format!("{prefix}{u}")) {
                out.push((m, *prefix));
            }
        }
    }
    // self-hosted manifests (object storage, own server): their download url is already local
    for u in configured.iter().filter(|u| u.host_str() != Some("github.com")) {
        out.push((u.clone(), ""));
    }
    out
}

/// Walk the sources in order; a source that fails half-way (manifest fine, download blocked) is
/// skipped as a whole.
async fn find(app: &AppHandle) -> Found {
    let mut found = Found::Failed;
    for (manifest, prefix) in sources(app) {
        let Ok(updater) = app
            .updater_builder()
            .endpoints(vec![manifest])
            .and_then(|b| b.timeout(CHECK_TIMEOUT).build())
        else {
            continue;
        };
        match updater.check().await {
            Ok(Some(mut update)) => {
                if let Some(bytes) = read_cache(app).filter(|b| update.verify(b).is_ok()) {
                    return Found::Ready { update, bytes, cached: true };
                }
                if !prefix.is_empty() && update.download_url.host_str() == Some("github.com") {
                    if let Ok(u) = Url::parse(&format!("{prefix}{}", update.download_url)) {
                        update.download_url = u;
                    }
                }
                update.timeout = Some(DOWNLOAD_TIMEOUT);
                if let Ok(bytes) = update.download(|_, _| {}, || {}).await {
                    // a proxy that answers with an error page must not poison the cache
                    if update.verify(&bytes).is_ok() {
                        write_cache(app, &bytes);
                        return Found::Ready { update, bytes, cached: false };
                    }
                }
            }
            // keep going: a mirror that missed a sync must not hide a newer release elsewhere
            Ok(None) => found = Found::Nothing,
            Err(_) => {}
        }
    }
    found
}

fn cache_file(app: &AppHandle) -> Option<PathBuf> {
    Some(app.path().app_cache_dir().ok()?.join("pending-update.bin"))
}

fn read_cache(app: &AppHandle) -> Option<Vec<u8>> {
    std::fs::read(cache_file(app)?).ok()
}

fn write_cache(app: &AppHandle, bytes: &[u8]) {
    if let Some(p) = cache_file(app) {
        if let Some(dir) = p.parent() {
            let _ = std::fs::create_dir_all(dir);
        }
        let _ = std::fs::write(p, bytes);
    }
}

/// How long since the last keyboard or mouse input anywhere on the desktop.
#[cfg(windows)]
fn idle_for() -> Duration {
    use windows_sys::Win32::System::SystemInformation::GetTickCount;
    use windows_sys::Win32::UI::Input::KeyboardAndMouse::{GetLastInputInfo, LASTINPUTINFO};
    let mut li = LASTINPUTINFO { cbSize: std::mem::size_of::<LASTINPUTINFO>() as u32, dwTime: 0 };
    unsafe {
        if GetLastInputInfo(&mut li) == 0 {
            return Duration::ZERO;
        }
        Duration::from_millis(GetTickCount().wrapping_sub(li.dwTime) as u64)
    }
}

#[cfg(not(windows))]
fn idle_for() -> Duration {
    IDLE
}

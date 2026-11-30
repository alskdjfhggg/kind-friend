//! A little knowledge of the desktop for the pets: where the window in front is (so the cat can
//! sit on its top edge) and how busy the keyboard is (only a running count of key presses; which
//! keys were pressed is never looked at or stored).

use serde::Serialize;
use std::sync::atomic::{AtomicU64, Ordering};

static KEY_PRESSES: AtomicU64 = AtomicU64::new(0);

/// A top-level window, in physical screen pixels.
#[derive(Serialize, Clone, Copy)]
pub struct WinRect {
    pub id: i64,
    pub x: i32,
    pub y: i32,
    pub w: i32,
    pub h: i32,
}

/// The window the user is working in, unless it is the pet itself, the desktop, the taskbar,
/// or minimised / maximised (a maximised window has no top edge to sit on).
#[tauri::command]
pub fn foreground_window() -> Option<WinRect> {
    imp::foreground_window()
}

/// Where a given window is now (`None` once it is closed, hidden, minimised or maximised).
#[tauri::command]
pub fn window_rect(id: i64) -> Option<WinRect> {
    imp::window_rect(id)
}

/// Total key presses since start-up.
/// Visible windows, front to back (for landing the cat on one).
#[tauri::command]
pub fn windows_list() -> Vec<WinRect> {
    imp::windows_list()
}

#[tauri::command]
pub fn key_presses() -> u64 {
    KEY_PRESSES.load(Ordering::Relaxed)
}

pub fn start_key_counter() {
    imp::start_key_counter();
}

#[cfg(windows)]
mod imp {
    use super::{WinRect, KEY_PRESSES};
    use std::sync::atomic::Ordering;
    use std::time::Duration;
    use windows_sys::core::BOOL;
    use windows_sys::Win32::Foundation::{HWND, LPARAM, RECT};
    use windows_sys::Win32::Graphics::Dwm::{DwmGetWindowAttribute, DWMWA_CLOAKED, DWMWA_EXTENDED_FRAME_BOUNDS};
    use windows_sys::Win32::System::Threading::GetCurrentProcessId;
    use windows_sys::Win32::UI::Input::KeyboardAndMouse::GetAsyncKeyState;
    use windows_sys::Win32::UI::WindowsAndMessaging::{
        EnumWindows, GetClassNameW, GetForegroundWindow, GetWindowLongPtrW, GetWindowRect, GetWindowThreadProcessId, IsIconic, IsWindow,
        IsWindowVisible, IsZoomed, GWL_EXSTYLE, WS_EX_TOOLWINDOW,
    };

    fn usable(hwnd: HWND, allow_zoomed: bool) -> Option<WinRect> {
        if hwnd.is_null() {
            return None;
        }
        unsafe {
            if IsWindow(hwnd) == 0 || IsWindowVisible(hwnd) == 0 || IsIconic(hwnd) != 0 || (!allow_zoomed && IsZoomed(hwnd) != 0) {
                return None;
            }
            let mut cloaked: u32 = 0;
            let ok = DwmGetWindowAttribute(hwnd, DWMWA_CLOAKED as u32, &mut cloaked as *mut u32 as *mut _, std::mem::size_of::<u32>() as u32);
            if ok == 0 && cloaked != 0 {
                return None;
            }
            // the visible frame (GetWindowRect includes the invisible resize borders)
            let mut r = RECT { left: 0, top: 0, right: 0, bottom: 0 };
            let ok = DwmGetWindowAttribute(hwnd, DWMWA_EXTENDED_FRAME_BOUNDS as u32, &mut r as *mut RECT as *mut _, std::mem::size_of::<RECT>() as u32);
            if ok != 0 && GetWindowRect(hwnd, &mut r) == 0 {
                return None;
            }
            Some(WinRect { id: hwnd as i64, x: r.left, y: r.top, w: r.right - r.left, h: r.bottom - r.top })
        }
    }

    /// Not ours, and not the desktop or the taskbar.
    fn foreign(hwnd: HWND) -> bool {
        unsafe {
            let mut pid: u32 = 0;
            GetWindowThreadProcessId(hwnd, &mut pid);
            if pid == GetCurrentProcessId() {
                return false;
            }
            let mut buf = [0u16; 64];
            let n = GetClassNameW(hwnd, buf.as_mut_ptr(), buf.len() as i32);
            let class = String::from_utf16_lossy(&buf[..n.max(0) as usize]);
            !matches!(class.as_str(), "Progman" | "WorkerW" | "Shell_TrayWnd" | "Shell_SecondaryTrayWnd")
        }
    }

    pub fn foreground_window() -> Option<WinRect> {
        let hwnd = unsafe { GetForegroundWindow() };
        if hwnd.is_null() || !foreign(hwnd) {
            return None;
        }
        // maximised windows are reported too (they cover whatever the cat was sitting on)
        usable(hwnd, true)
    }

    unsafe extern "system" fn collect(hwnd: HWND, lp: LPARAM) -> BOOL {
        let out = &mut *(lp as *mut Vec<WinRect>);
        let ex = GetWindowLongPtrW(hwnd, GWL_EXSTYLE) as u32;
        if ex & WS_EX_TOOLWINDOW == 0 && foreign(hwnd) {
            if let Some(r) = usable(hwnd, true) {
                if r.w >= 100 && r.h >= 60 {
                    out.push(r);
                }
            }
        }
        (out.len() < 40) as BOOL
    }

    pub fn windows_list() -> Vec<WinRect> {
        let mut out: Vec<WinRect> = Vec::new();
        // top-level windows come in z-order, front first
        unsafe { EnumWindows(Some(collect), &mut out as *mut Vec<WinRect> as LPARAM) };
        out
    }

    pub fn window_rect(id: i64) -> Option<WinRect> {
        usable(id as HWND, false)
    }

    /// Polls the key states (no keyboard hook): counts presses of any keyboard key.
    pub fn start_key_counter() {
        std::thread::spawn(|| {
            let mut down = [false; 256];
            loop {
                // 0x01-0x06 are mouse buttons; 0x10-0x12 (shift/ctrl/alt) also show up as their left/right keys
                for vk in (0x08..=0xFEusize).filter(|v| !(0x10..=0x12).contains(v)) {
                    let pressed = unsafe { GetAsyncKeyState(vk as i32) } as u16 & 0x8000 != 0;
                    if pressed && !down[vk] {
                        KEY_PRESSES.fetch_add(1, Ordering::Relaxed);
                    }
                    down[vk] = pressed;
                }
                std::thread::sleep(Duration::from_millis(25));
            }
        });
    }
}

#[cfg(not(windows))]
mod imp {
    use super::WinRect;

    pub fn foreground_window() -> Option<WinRect> {
        None
    }

    pub fn windows_list() -> Vec<WinRect> {
        Vec::new()
    }

    pub fn window_rect(_id: i64) -> Option<WinRect> {
        None
    }

    pub fn start_key_counter() {}
}

//! A Aether window that shows a store's own sign-in page. Pages in it must be
//! HTTPS and it has no access to the app's commands (capabilities name only
//! the main window). Aether reads at most a one-time code from the address the
//! store finishes on; the password stays between the user and the store.

use std::sync::atomic::{AtomicBool, Ordering};
use std::sync::{Arc, Mutex};
use tauri::webview::PageLoadEvent;
use tauri::{AppHandle, Manager, Url, WebviewUrl, WebviewWindowBuilder, WindowEvent};
use tokio::sync::oneshot;

/// Reads the code from an address, or None when the address is not the
/// store's "signed in" page.
pub type Capture = fn(&Url) -> Option<String>;

/// A script to run once a page that `on` accepts has loaded. Used by Epic,
/// whose sign-in ends on a page that shows the code as text: the script moves
/// the window to an address that `Capture` can read (no IPC needed).
pub struct Script {
    pub on: fn(&Url) -> bool,
    pub js: &'static str,
}

type Pending = Arc<Mutex<Option<oneshot::Sender<Option<String>>>>>;

fn finish(pending: &Pending, code: Option<String>) {
    if let Some(tx) = pending.lock().unwrap_or_else(|e| e.into_inner()).take() {
        let _ = tx.send(code);
    }
}

/// An open sign-in window.
pub struct Login {
    app: AppHandle,
    label: &'static str,
    rx: oneshot::Receiver<Option<String>>,
}

impl Login {
    /// Opens the window (closing an older one with the same label).
    pub fn open(
        app: &AppHandle,
        label: &'static str,
        name: &'static str,
        start: Url,
        capture: Option<Capture>,
        script: Option<Script>,
    ) -> Result<Login, String> {
        if let Some(old) = app.get_webview_window(label) {
            let _ = old.close();
        }
        let (tx, rx) = oneshot::channel();
        let pending: Pending = Arc::new(Mutex::new(Some(tx)));
        let (on_nav, on_load, on_close) = (pending.clone(), pending.clone(), pending);
        // With a script, a code is only taken after the script has run.
        let armed = Arc::new(AtomicBool::new(script.is_none()));
        let armed_nav = armed.clone();
        let host = start.host_str().unwrap_or_default().to_string();

        let window = WebviewWindowBuilder::new(app, label, WebviewUrl::External(start))
            .title(format!("Sign in to {name} · {host}"))
            .inner_size(520.0, 760.0)
            .center()
            .on_navigation(move |url| {
                if let Some(code) = capture.and_then(|c| c(url)) {
                    if armed_nav.load(Ordering::SeqCst) {
                        finish(&on_nav, Some(code));
                    }
                    return false;
                }
                url.scheme() == "https"
            })
            .on_page_load(move |window, payload| {
                let url = payload.url();
                if let Some(code) = capture.and_then(|c| c(url)) {
                    if armed.load(Ordering::SeqCst) {
                        finish(&on_load, Some(code));
                    }
                    return;
                }
                if let Some(host) = url.host_str() {
                    let _ = window.set_title(&format!("Sign in to {name} · {host}"));
                }
                if let Some(script) = &script {
                    if payload.event() == PageLoadEvent::Finished && (script.on)(url) {
                        armed.store(true, Ordering::SeqCst);
                        let _ = window.eval(script.js);
                    }
                }
            })
            .build()
            .map_err(|e| format!("The {name} sign-in window could not open: {e}"))?;
        window.on_window_event(move |event| {
            if matches!(event, WindowEvent::Destroyed) {
                finish(&on_close, None);
            }
        });
        Ok(Login {
            app: app.clone(),
            label,
            rx,
        })
    }

    /// Waits for the code; None when the user closed the window first.
    pub async fn code(self) -> Option<String> {
        let label = self.label;
        let app = self.app.clone();
        let code = self.rx.await.ok().flatten();
        close(&app, label);
        code
    }

    /// True once the user has closed the window.
    pub fn closed(&mut self) -> bool {
        !matches!(self.rx.try_recv(), Err(oneshot::error::TryRecvError::Empty))
    }

    pub fn close(&self) {
        close(&self.app, self.label);
    }
}

pub fn close(app: &AppHandle, label: &str) {
    if let Some(w) = app.get_webview_window(label) {
        let _ = w.close();
    }
}

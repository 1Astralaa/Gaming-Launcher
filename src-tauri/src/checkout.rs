//! A Aether window showing a store's own page, where the user signs in and
//! buys with the store's own checkout. Aether never sees payment details: the
//! window loads the store's site directly and has no access to the app's
//! commands (capabilities grant IPC to the "main" window only).

use crate::games::{parse_store, Store};
use tauri::webview::NewWindowResponse;
use tauri::{AppHandle, Manager, Url, WebviewUrl, WebviewWindowBuilder};

const LABEL: &str = "checkout";

fn store_name(store: Store) -> &'static str {
    match store {
        Store::Steam => "Steam",
        Store::Epic => "Epic Games Store",
        Store::Itch => "itch.io",
        Store::Xbox => "Microsoft Store",
        Store::Gog => "GOG",
    }
}

fn is_slug(s: &str) -> bool {
    !s.is_empty()
        && s.len() <= 100
        && s.bytes()
            .all(|b| b.is_ascii_alphanumeric() || matches!(b, b'-' | b'_'))
}

/// The store page for a product, built only from a well-formed product id
/// (the same pages "Open in browser" uses).
pub fn store_page(store: Store, product_id: &str) -> Option<Url> {
    let url = match store {
        Store::Steam
            if !product_id.is_empty() && product_id.bytes().all(|b| b.is_ascii_digit()) =>
        {
            format!("https://store.steampowered.com/app/{product_id}")
        }
        Store::Epic if is_slug(product_id) => format!("https://store.epicgames.com/p/{product_id}"),
        Store::Gog if is_slug(product_id) => format!("https://www.gog.com/game/{product_id}"),
        Store::Xbox
            if (1..=20).contains(&product_id.len())
                && product_id.bytes().all(|b| b.is_ascii_alphanumeric()) =>
        {
            format!("https://www.xbox.com/games/store/_/{product_id}")
        }
        Store::Itch => {
            // "creator/game": the page lives on the creator's subdomain.
            let (creator, game) = product_id.split_once('/')?;
            let creator_ok = is_slug(creator) && !creator.contains('_') && creator.len() <= 63;
            if !creator_ok || !is_slug(game) {
                return None;
            }
            format!("https://{}.itch.io/{game}", creator.to_ascii_lowercase())
        }
        _ => return None,
    };
    Url::parse(&url).ok()
}

/// Pages in the window must be HTTPS. Store and payment sites (banks' card
/// checks, PayPal) vary too much to list, so the window title always shows
/// the site the user is on instead.
fn allowed(url: &Url) -> bool {
    url.scheme() == "https" || url.as_str() == "about:blank"
}

/// "Steam · store.steampowered.com": with no address bar, the title is how
/// the user sees which site is asking for their details.
fn title_for(store: Store, url: &Url) -> String {
    match url.host_str() {
        Some(host) => format!("{} · {host}", store_name(store)),
        None => store_name(store).to_string(),
    }
}

/// A store's own search page for `query`, or its game listings when the
/// query is empty. The query is URL-encoded, so it cannot change the link.
pub fn store_search_page(store: Store, query: &str) -> Option<Url> {
    let query = query.trim();
    if query.chars().count() > 100 || query.chars().any(char::is_control) {
        return None;
    }
    let (search, param, home) = match store {
        Store::Steam => (
            "https://store.steampowered.com/search/",
            "term",
            "https://store.steampowered.com/",
        ),
        Store::Epic => (
            "https://store.epicgames.com/browse",
            "q",
            "https://store.epicgames.com/",
        ),
        Store::Gog => (
            "https://www.gog.com/en/games",
            "query",
            "https://www.gog.com/en/games",
        ),
        Store::Itch => ("https://itch.io/search", "q", "https://itch.io/games"),
        Store::Xbox => (
            "https://www.xbox.com/search/results/games",
            "q",
            "https://www.xbox.com/games/all-games",
        ),
    };
    if query.is_empty() {
        return Url::parse(home).ok();
    }
    Url::parse_with_params(search, [(param, query)]).ok()
}

/// Shows `url` in the checkout window, creating it the first time.
fn show(app: &AppHandle, store: Store, url: Url) -> Result<(), String> {
    if let Some(window) = app.get_webview_window(LABEL) {
        window.navigate(url.clone()).map_err(|e| e.to_string())?;
        let _ = window.set_title(&title_for(store, &url));
        let _ = window.unminimize();
        let _ = window.set_focus();
        return Ok(());
    }

    WebviewWindowBuilder::new(app, LABEL, WebviewUrl::External(url.clone()))
        .title(title_for(store, &url))
        .inner_size(1100.0, 820.0)
        .min_inner_size(480.0, 480.0)
        .center()
        .on_navigation(allowed)
        .on_new_window(|url, _| {
            // Sign-in and payment pop-ups (PayPal, card checks) open as their own windows.
            if allowed(&url) {
                NewWindowResponse::Allow
            } else {
                NewWindowResponse::Deny
            }
        })
        .on_page_load(move |window, payload| {
            let _ = window.set_title(&title_for(store, payload.url()));
        })
        .build()
        .map_err(|e| format!("The store window could not open: {e}"))?;
    Ok(())
}

/// Opens (or reuses) the checkout window at the store's page for a game.
#[tauri::command]
pub fn open_checkout(app: AppHandle, store: String, product_id: String) -> Result<(), String> {
    let store = parse_store(&store).ok_or("Unknown store.")?;
    let url = store_page(store, &product_id).ok_or("This game has no store page.")?;
    show(&app, store, url)
}

/// Opens the store's own search for `query` in the same window.
#[tauri::command]
pub fn open_store_search(app: AppHandle, store: String, query: String) -> Result<(), String> {
    let store = parse_store(&store).ok_or("Unknown store.")?;
    let url = store_search_page(store, &query).ok_or("Search for up to 100 characters.")?;
    show(&app, store, url)
}

#[cfg(test)]
mod tests {
    use super::*;

    fn page(store: Store, id: &str) -> Option<String> {
        store_page(store, id).map(|u| u.to_string())
    }

    #[test]
    fn builds_store_pages_from_well_formed_ids() {
        assert_eq!(
            page(Store::Steam, "620").as_deref(),
            Some("https://store.steampowered.com/app/620")
        );
        assert_eq!(
            page(Store::Epic, "hollow-tide").as_deref(),
            Some("https://store.epicgames.com/p/hollow-tide")
        );
        assert_eq!(
            page(Store::Gog, "moss_and_mortar").as_deref(),
            Some("https://www.gog.com/game/moss_and_mortar")
        );
        assert_eq!(
            page(Store::Xbox, "9NX4IRONVERGE").as_deref(),
            Some("https://www.xbox.com/games/store/_/9NX4IRONVERGE")
        );
        assert_eq!(
            page(Store::Itch, "Halfmoon/paper-comets").as_deref(),
            Some("https://halfmoon.itch.io/paper-comets")
        );
    }

    #[test]
    fn refuses_ids_that_could_change_the_link() {
        for (store, id) in [
            (Store::Steam, ""),
            (Store::Steam, "620/../../login"),
            (Store::Epic, "a?b=c"),
            (Store::Epic, "x/../y"),
            (Store::Gog, "a b"),
            (Store::Xbox, "9NX4#frag"),
            (Store::Itch, "evil.com/game"),
            (Store::Itch, "creator"),
            (Store::Itch, "a/b/c"),
            (Store::Itch, "@host/game"),
        ] {
            assert_eq!(page(store, id), None, "{id}");
        }
    }

    #[test]
    fn builds_encoded_search_pages() {
        let search = |store, q| store_search_page(store, q).map(|u| u.to_string());
        assert_eq!(
            search(Store::Epic, "hades & co").as_deref(),
            Some("https://store.epicgames.com/browse?q=hades+%26+co")
        );
        assert_eq!(
            search(Store::Itch, "a/../b?x=1#y").as_deref(),
            Some("https://itch.io/search?q=a%2F..%2Fb%3Fx%3D1%23y")
        );
        assert_eq!(
            search(Store::Xbox, "  ").as_deref(),
            Some("https://www.xbox.com/games/all-games")
        );
        assert_eq!(search(Store::Steam, "a\nb"), None);
        assert_eq!(search(Store::Gog, &"x".repeat(101)), None);
    }

    #[test]
    fn keeps_the_window_on_https() {
        let ok = |s: &str| allowed(&Url::parse(s).unwrap());
        assert!(ok("https://store.steampowered.com/cart"));
        assert!(ok("https://www.paypal.com/checkoutnow"));
        assert!(!ok("http://store.steampowered.com/"));
        assert!(!ok("file:///C:/Windows/"));
        assert!(!ok("javascript:alert(1)"));
    }

    #[test]
    fn titles_name_the_store_and_the_site() {
        let url = Url::parse("https://checkout.steampowered.com/checkout").unwrap();
        assert_eq!(
            title_for(Store::Steam, &url),
            "Steam · checkout.steampowered.com"
        );
    }
}

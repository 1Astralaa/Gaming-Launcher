//! Store catalogs: what Steam and GOG sell, with real prices for the user's
//! region. Both stores publish these listings for any client without a key
//! (Steam's store API and GOG's catalog API, the same ones their own sites
//! and other launchers use). Requests are made here because neither allows
//! requests from another site's web page. Parsing is in `steam.rs` and
//! `gog.rs` and is tested against recorded responses.

pub mod gog;
pub mod steam;

use crate::games::{parse_store, Store};
use serde::Serialize;
use std::collections::HashMap;
use std::sync::Mutex;
use std::time::{Duration, Instant};

/// How long a catalog answer is reused before asking the store again.
const CACHE_FOR: Duration = Duration::from_secs(15 * 60);

/// Prices in minor units (pence, cents), as the UI's `Money` expects.
#[derive(Serialize, Clone, Debug, PartialEq, Eq)]
#[serde(rename_all = "camelCase")]
pub struct Price {
    pub final_minor: u64,
    pub initial_minor: u64,
    pub currency: String,
}

/// One game for sale on one store.
#[derive(Serialize, Clone, Debug, PartialEq, Eq)]
#[serde(rename_all = "camelCase")]
pub struct Listing {
    /// Steam app id, or the GOG page slug.
    pub product_id: String,
    pub title: String,
    pub cover_url: Option<String>,
    pub genres: Vec<String>,
    /// None when the store shows no price (not yet released, or not sold in the region).
    pub price: Option<Price>,
}

#[derive(Serialize, Clone, Debug, PartialEq, Eq)]
pub struct VideoSource {
    pub url: String,
    #[serde(rename = "type")]
    pub kind: String,
}

#[derive(Serialize, Clone, Debug, PartialEq, Eq)]
#[serde(rename_all = "camelCase")]
pub struct Trailer {
    pub sources: Vec<VideoSource>,
    pub poster_url: Option<String>,
}

/// A store page's details: the listing plus description and trailer.
#[derive(Serialize, Clone, Debug, PartialEq, Eq)]
#[serde(rename_all = "camelCase")]
pub struct Details {
    #[serde(flatten)]
    pub listing: Listing,
    pub description: String,
    pub trailer: Option<Trailer>,
}

/// Country (two letters) and the currency GOG should price in.
#[derive(Clone, Debug, PartialEq, Eq)]
pub struct Region {
    pub country: String,
    pub currency: &'static str,
}

const EURO: &[&str] = &[
    "AT", "BE", "CY", "DE", "EE", "ES", "FI", "FR", "GR", "HR", "IE", "IT", "LT", "LU", "LV", "MT",
    "NL", "PT", "SI", "SK",
];

impl Region {
    /// From the UI's country code. Anything malformed falls back to the US.
    pub fn from_country(country: &str) -> Region {
        let country = country.trim().to_ascii_uppercase();
        if country.len() != 2 || !country.bytes().all(|b| b.is_ascii_uppercase()) {
            return Region::from_country("US");
        }
        let currency = match country.as_str() {
            "GB" => "GBP",
            "CA" => "CAD",
            "AU" => "AUD",
            "NZ" => "NZD",
            "PL" => "PLN",
            "CH" => "CHF",
            "SE" => "SEK",
            "NO" => "NOK",
            "DK" => "DKK",
            "BR" => "BRL",
            c if EURO.contains(&c) => "EUR",
            _ => "USD",
        };
        Region { country, currency }
    }
}

/// "4.99" to 499. Stores send decimal strings; floats would round badly.
pub fn minor_units(amount: &str) -> Option<u64> {
    let amount = amount.trim();
    let (whole, frac) = amount.split_once('.').unwrap_or((amount, ""));
    if whole.is_empty() || !whole.bytes().all(|b| b.is_ascii_digit()) || frac.len() > 2 {
        return None;
    }
    if !frac.bytes().all(|b| b.is_ascii_digit()) {
        return None;
    }
    let cents = format!("{frac:0<2}");
    Some(whole.parse::<u64>().ok()? * 100 + cents.parse::<u64>().ok()?)
}

/// Store text sometimes carries HTML tags and entities; the UI shows plain text.
pub fn plain_text(html: &str) -> String {
    let mut out = String::with_capacity(html.len());
    let mut in_tag = false;
    for c in html.chars() {
        match c {
            '<' => in_tag = true,
            '>' if in_tag => {
                in_tag = false;
                out.push(' ');
            }
            _ if !in_tag => out.push(c),
            _ => {}
        }
    }
    let decoded = out
        .replace("&quot;", "\"")
        .replace("&#39;", "'")
        .replace("&apos;", "'")
        .replace("&nbsp;", " ")
        .replace("&lt;", "<")
        .replace("&gt;", ">")
        .replace("&amp;", "&");
    decoded.split_whitespace().collect::<Vec<_>>().join(" ")
}

fn valid_query(query: &str) -> Option<&str> {
    let q = query.trim();
    (!q.is_empty() && q.chars().count() <= 100 && !q.chars().any(char::is_control)).then_some(q)
}

pub struct Storefront {
    http: reqwest::Client,
    cache: Mutex<HashMap<String, (Instant, String)>>,
}

impl Default for Storefront {
    fn default() -> Self {
        let http = reqwest::Client::builder()
            .timeout(Duration::from_secs(20))
            .user_agent("Aether game launcher")
            .build()
            .unwrap_or_default();
        Storefront {
            http,
            cache: Mutex::new(HashMap::new()),
        }
    }
}

const UNREACHABLE: &str = "The store could not be reached. Check your internet connection.";
const UNEXPECTED: &str = "The store sent an unexpected answer. Try again later.";

impl Storefront {
    /// GET with a short-lived cache, keyed by the full URL.
    async fn get<P: Serialize + ?Sized>(&self, url: &str, params: &P) -> Result<String, String> {
        let request = self
            .http
            .get(url)
            .query(params)
            .build()
            .map_err(|_| UNEXPECTED.to_string())?;
        let key = request.url().to_string();
        if let Some((at, body)) = self
            .cache
            .lock()
            .unwrap_or_else(|e| e.into_inner())
            .get(&key)
        {
            if at.elapsed() < CACHE_FOR {
                return Ok(body.clone());
            }
        }
        let response = self
            .http
            .execute(request)
            .await
            .map_err(|_| UNREACHABLE.to_string())?;
        if response.status().as_u16() == 429 {
            return Err("The store is limiting requests. Try again in a few minutes.".into());
        }
        if !response.status().is_success() {
            return Err(UNEXPECTED.into());
        }
        let body = response.text().await.map_err(|_| UNREACHABLE.to_string())?;
        let mut cache = self.cache.lock().unwrap_or_else(|e| e.into_inner());
        cache.retain(|_, (at, _)| at.elapsed() < CACHE_FOR);
        cache.insert(key, (Instant::now(), body.clone()));
        Ok(body)
    }
}

fn catalog_store(store: &str) -> Result<Store, String> {
    match parse_store(store) {
        Some(s @ (Store::Steam | Store::Gog)) => Ok(s),
        _ => Err("Aether can only list games from Steam and GOG.".into()),
    }
}

/// Featured and trending games on a store.
#[tauri::command]
pub async fn store_featured(
    store: String,
    country: String,
    state: tauri::State<'_, Storefront>,
) -> Result<Vec<Listing>, String> {
    let region = Region::from_country(&country);
    match catalog_store(&store)? {
        Store::Steam => {
            let body = state
                .get(
                    steam::FEATURED,
                    &[("cc", region.country.as_str()), ("l", "english")],
                )
                .await?;
            steam::parse_featured(&body).ok_or_else(|| UNEXPECTED.into())
        }
        _ => {
            let body = state
                .get(gog::CATALOG, &gog::params(&region, "desc:trending", None))
                .await?;
            gog::parse_catalog(&body).ok_or_else(|| UNEXPECTED.into())
        }
    }
}

/// Games on a store matching a search.
#[tauri::command]
pub async fn store_search(
    store: String,
    query: String,
    country: String,
    state: tauri::State<'_, Storefront>,
) -> Result<Vec<Listing>, String> {
    let region = Region::from_country(&country);
    let store = catalog_store(&store)?;
    let query = valid_query(&query).ok_or("Enter up to 100 characters to search.")?;
    match store {
        Store::Steam => {
            let body = state
                .get(
                    steam::SEARCH,
                    &[
                        ("term", query),
                        ("cc", region.country.as_str()),
                        ("l", "english"),
                    ],
                )
                .await?;
            steam::parse_search(&body).ok_or_else(|| UNEXPECTED.into())
        }
        _ => {
            let body = state
                .get(
                    gog::CATALOG,
                    &gog::params(&region, "desc:score", Some(query)),
                )
                .await?;
            gog::parse_catalog(&body).ok_or_else(|| UNEXPECTED.into())
        }
    }
}

/// A game's store page details. Steam only: GOG listings carry what the UI needs.
#[tauri::command]
pub async fn store_details(
    store: String,
    product_id: String,
    country: String,
    state: tauri::State<'_, Storefront>,
) -> Result<Option<Details>, String> {
    let region = Region::from_country(&country);
    if catalog_store(&store)? != Store::Steam {
        return Ok(None);
    }
    if product_id.is_empty()
        || product_id.len() > 10
        || !product_id.bytes().all(|b| b.is_ascii_digit())
    {
        return Err("This game has no store page.".into());
    }
    let body = state
        .get(
            steam::DETAILS,
            &[
                ("appids", product_id.as_str()),
                ("cc", region.country.as_str()),
                ("l", "english"),
            ],
        )
        .await?;
    Ok(steam::parse_details(&body, &product_id))
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn reads_decimal_amounts_exactly() {
        assert_eq!(minor_units("4.99"), Some(499));
        assert_eq!(minor_units("10"), Some(1000));
        assert_eq!(minor_units("0.5"), Some(50));
        assert_eq!(minor_units("0.00"), Some(0));
        assert_eq!(minor_units("-1.00"), None);
        assert_eq!(minor_units("1.234"), None);
        assert_eq!(minor_units("abc"), None);
        assert_eq!(minor_units(""), None);
    }

    #[test]
    fn picks_a_currency_for_the_country() {
        assert_eq!(Region::from_country("gb").currency, "GBP");
        assert_eq!(Region::from_country("DE").currency, "EUR");
        assert_eq!(Region::from_country("JP").currency, "USD");
        assert_eq!(Region::from_country("x1").country, "US");
        assert_eq!(Region::from_country("GBR").country, "US");
    }

    #[test]
    fn turns_store_html_into_plain_text() {
        assert_eq!(
            plain_text("A <b>bold</b>&nbsp;game &amp; more &quot;fun&quot;"),
            "A bold game & more \"fun\""
        );
    }

    #[test]
    fn checks_search_text() {
        assert_eq!(valid_query("  portal "), Some("portal"));
        assert_eq!(valid_query("   "), None);
        assert_eq!(valid_query(&"a".repeat(101)), None);
        assert_eq!(valid_query("a\nb"), None);
    }

    #[test]
    fn only_steam_and_gog_have_catalogs() {
        assert!(catalog_store("steam").is_ok());
        assert!(catalog_store("gog").is_ok());
        assert!(catalog_store("epic").is_err());
        assert!(catalog_store("nope").is_err());
    }
}

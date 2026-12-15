//! Steam's store API (store.steampowered.com/api): featured games, search
//! and app details. Pure parsing, tested with recorded responses.

use super::{plain_text, Details, Listing, Price, Trailer, VideoSource};
use serde::Deserialize;
use std::collections::HashSet;

pub const FEATURED: &str = "https://store.steampowered.com/api/featuredcategories";
pub const SEARCH: &str = "https://store.steampowered.com/api/storesearch/";
pub const DETAILS: &str = "https://store.steampowered.com/api/appdetails";

#[derive(Deserialize)]
struct Featured {
    specials: Option<Category>,
    top_sellers: Option<Category>,
    new_releases: Option<Category>,
}

#[derive(Deserialize)]
struct Category {
    #[serde(default)]
    items: Vec<FeaturedItem>,
}

#[derive(Deserialize)]
struct FeaturedItem {
    id: u64,
    /// 0 for games and other apps; bundles and packages use other numbers.
    #[serde(rename = "type", default)]
    kind: u8,
    #[serde(default)]
    name: String,
    original_price: Option<u64>,
    final_price: Option<u64>,
    currency: Option<String>,
    header_image: Option<String>,
    large_capsule_image: Option<String>,
}

/// Specials first (the featured slot shows a sale), then top sellers and new
/// releases. Each game once.
pub fn parse_featured(body: &str) -> Option<Vec<Listing>> {
    let parsed: Featured = serde_json::from_str(body).ok()?;
    let mut seen = HashSet::new();
    Some(
        [parsed.specials, parsed.top_sellers, parsed.new_releases]
            .into_iter()
            .flatten()
            .flat_map(|c| c.items)
            .filter(|i| i.kind == 0 && !i.name.trim().is_empty() && seen.insert(i.id))
            .map(|i| {
                let price = match (i.final_price, i.currency) {
                    (Some(final_minor), Some(currency)) if !currency.is_empty() => Some(Price {
                        final_minor,
                        initial_minor: i.original_price.unwrap_or(final_minor).max(final_minor),
                        currency,
                    }),
                    _ => None,
                };
                Listing {
                    product_id: i.id.to_string(),
                    title: i.name.trim().to_string(),
                    cover_url: i.header_image.or(i.large_capsule_image),
                    genres: Vec::new(),
                    price,
                }
            })
            .collect(),
    )
}

#[derive(Deserialize)]
struct Search {
    #[serde(default)]
    items: Vec<SearchItem>,
}

#[derive(Deserialize)]
struct SearchItem {
    id: u64,
    #[serde(rename = "type", default)]
    kind: String,
    #[serde(default)]
    name: String,
    tiny_image: Option<String>,
    price: Option<SearchPrice>,
}

#[derive(Deserialize)]
struct SearchPrice {
    currency: String,
    initial: u64,
    #[serde(rename = "final")]
    final_minor: u64,
}

/// Search results. Free games come without a price; their details say they are free.
pub fn parse_search(body: &str) -> Option<Vec<Listing>> {
    let parsed: Search = serde_json::from_str(body).ok()?;
    Some(
        parsed
            .items
            .into_iter()
            .filter(|i| i.kind == "app" && !i.name.trim().is_empty())
            .map(|i| Listing {
                product_id: i.id.to_string(),
                title: i.name.trim().to_string(),
                cover_url: i.tiny_image,
                genres: Vec::new(),
                price: i.price.map(|p| Price {
                    final_minor: p.final_minor,
                    initial_minor: p.initial.max(p.final_minor),
                    currency: p.currency,
                }),
            })
            .collect(),
    )
}

#[derive(Deserialize)]
struct AppEntry {
    success: bool,
    data: Option<AppData>,
}

#[derive(Deserialize)]
struct AppData {
    #[serde(default)]
    name: String,
    #[serde(default)]
    is_free: bool,
    #[serde(default)]
    short_description: String,
    header_image: Option<String>,
    #[serde(default)]
    genres: Vec<Genre>,
    price_overview: Option<PriceOverview>,
    #[serde(default)]
    movies: Vec<Movie>,
}

#[derive(Deserialize)]
struct Genre {
    description: String,
}

#[derive(Deserialize)]
struct PriceOverview {
    currency: String,
    initial: u64,
    #[serde(rename = "final")]
    final_minor: u64,
}

#[derive(Deserialize)]
struct Movie {
    thumbnail: Option<String>,
    webm: Option<Renditions>,
    mp4: Option<Renditions>,
}

#[derive(Deserialize)]
struct Renditions {
    max: Option<String>,
    #[serde(rename = "480")]
    small: Option<String>,
}

fn https(url: Option<String>) -> Option<String> {
    url.map(|u| u.replacen("http://", "https://", 1))
        .filter(|u| u.starts_with("https://"))
}

/// The first trailer in a format a web view plays directly (WebM, then MP4).
/// Newer Steam trailers that only come as streaming playlists are skipped.
fn trailer(movies: Vec<Movie>) -> Option<Trailer> {
    movies.into_iter().find_map(|m| {
        let mut sources = Vec::new();
        if let Some(url) = https(m.webm.and_then(|r| r.max.or(r.small))) {
            sources.push(VideoSource {
                url,
                kind: "video/webm".into(),
            });
        }
        if let Some(url) = https(m.mp4.and_then(|r| r.max.or(r.small))) {
            sources.push(VideoSource {
                url,
                kind: "video/mp4".into(),
            });
        }
        (!sources.is_empty()).then(|| Trailer {
            sources,
            poster_url: https(m.thumbnail),
        })
    })
}

/// One app's details. None when Steam has no page for it in this region.
pub fn parse_details(body: &str, app_id: &str) -> Option<Details> {
    let mut parsed: std::collections::HashMap<String, AppEntry> =
        serde_json::from_str(body).ok()?;
    let entry = parsed.remove(app_id)?;
    let data = entry.data.filter(|_| entry.success)?;
    let price = match data.price_overview {
        Some(p) => Some(Price {
            final_minor: p.final_minor,
            initial_minor: p.initial.max(p.final_minor),
            currency: p.currency,
        }),
        None if data.is_free => Some(Price {
            final_minor: 0,
            initial_minor: 0,
            // Free games carry no currency; the UI shows "Free" for zero.
            currency: String::new(),
        }),
        None => None,
    };
    Some(Details {
        listing: Listing {
            product_id: app_id.to_string(),
            title: data.name.trim().to_string(),
            cover_url: https(data.header_image),
            genres: data.genres.into_iter().map(|g| g.description).collect(),
            price,
        },
        description: plain_text(&data.short_description),
        trailer: trailer(data.movies),
    })
}

#[cfg(test)]
mod tests {
    use super::*;

    const FEATURED_SAMPLE: &str = r#"{
      "specials": {"id": "cat_specials", "name": "Specials", "items": [
        {"id": 620, "type": 0, "name": "Portal 2", "discounted": true, "discount_percent": 90,
         "original_price": 799, "final_price": 79, "currency": "GBP",
         "large_capsule_image": "https://shared.akamai.steamstatic.com/store_item_assets/steam/apps/620/capsule_616x353.jpg",
         "header_image": "https://shared.akamai.steamstatic.com/store_item_assets/steam/apps/620/header.jpg"},
        {"id": 7, "type": 1, "name": "Some Bundle", "final_price": 100, "currency": "GBP"}
      ]},
      "top_sellers": {"id": "cat_topsellers", "name": "Top Sellers", "items": [
        {"id": 730, "type": 0, "name": "Counter-Strike 2", "discounted": false, "discount_percent": 0,
         "original_price": null, "final_price": 0, "currency": "GBP",
         "header_image": "https://shared.akamai.steamstatic.com/store_item_assets/steam/apps/730/header.jpg"},
        {"id": 620, "type": 0, "name": "Portal 2", "final_price": 79, "currency": "GBP"}
      ]},
      "coming_soon": {"id": "cat_comingsoon", "items": []},
      "status": 1
    }"#;

    #[test]
    fn reads_featured_games_once_each() {
        let list = parse_featured(FEATURED_SAMPLE).unwrap();
        assert_eq!(list.len(), 2);
        assert_eq!(list[0].title, "Portal 2");
        assert_eq!(
            list[0].price,
            Some(Price {
                final_minor: 79,
                initial_minor: 799,
                currency: "GBP".into()
            })
        );
        assert!(list[0]
            .cover_url
            .as_deref()
            .unwrap()
            .ends_with("620/header.jpg"));
        assert_eq!(list[1].product_id, "730");
        assert_eq!(list[1].price.as_ref().unwrap().final_minor, 0);
    }

    #[test]
    fn reads_search_results() {
        let body = r#"{"total": 3, "items": [
          {"type": "app", "name": "Hades", "id": 1145360,
           "price": {"currency": "GBP", "initial": 1899, "final": 949},
           "tiny_image": "https://shared.akamai.steamstatic.com/store_item_assets/steam/apps/1145360/capsule_231x87.jpg",
           "metascore": "93", "platforms": {"windows": true, "mac": true, "linux": false}},
          {"type": "app", "name": "Hades II", "id": 1145350,
           "tiny_image": "https://shared.akamai.steamstatic.com/x.jpg"},
          {"type": "sub", "name": "Hades Bundle", "id": 5}
        ]}"#;
        let list = parse_search(body).unwrap();
        assert_eq!(list.len(), 2);
        assert_eq!(list[0].price.as_ref().unwrap().initial_minor, 1899);
        assert_eq!(list[1].price, None);
    }

    #[test]
    fn reads_app_details_with_trailer() {
        let body = r#"{"620": {"success": true, "data": {
          "type": "game", "name": "Portal 2", "steam_appid": 620, "is_free": false,
          "short_description": "The &quot;Perpetual Testing Initiative&quot; has been expanded.",
          "header_image": "https://shared.akamai.steamstatic.com/store_item_assets/steam/apps/620/header.jpg",
          "price_overview": {"currency": "GBP", "initial": 799, "final": 79, "discount_percent": 90,
            "initial_formatted": "£7.99", "final_formatted": "£0.79"},
          "genres": [{"id": "1", "description": "Action"}, {"id": "25", "description": "Adventure"}],
          "movies": [
            {"id": 1, "name": "Stream only", "thumbnail": "https://a/t0.jpg",
             "hls_h264": "https://video.akamai.steamstatic.com/store_trailers/620/1/hls.m3u8"},
            {"id": 2, "name": "Trailer", "thumbnail": "http://cdn.akamai.steamstatic.com/steam/apps/2/movie.jpg",
             "webm": {"480": "http://video.akamai.steamstatic.com/2/movie480.webm", "max": "http://video.akamai.steamstatic.com/2/movie_max.webm"},
             "mp4": {"480": "http://video.akamai.steamstatic.com/2/movie480.mp4", "max": "http://video.akamai.steamstatic.com/2/movie_max.mp4"}}
          ]}}}"#;
        let d = parse_details(body, "620").unwrap();
        assert_eq!(d.listing.title, "Portal 2");
        assert_eq!(d.listing.genres, vec!["Action", "Adventure"]);
        assert_eq!(
            d.description,
            "The \"Perpetual Testing Initiative\" has been expanded."
        );
        let t = d.trailer.unwrap();
        assert_eq!(t.sources.len(), 2);
        assert_eq!(
            t.sources[0].url,
            "https://video.akamai.steamstatic.com/2/movie_max.webm"
        );
        assert_eq!(t.sources[1].kind, "video/mp4");
        assert_eq!(
            t.poster_url.as_deref(),
            Some("https://cdn.akamai.steamstatic.com/steam/apps/2/movie.jpg")
        );
    }

    #[test]
    fn free_games_cost_nothing_and_missing_pages_are_none() {
        let free =
            r#"{"730": {"success": true, "data": {"name": "Counter-Strike 2", "is_free": true}}}"#;
        let d = parse_details(free, "730").unwrap();
        assert_eq!(d.listing.price.unwrap().final_minor, 0);
        assert!(d.trailer.is_none());
        assert_eq!(parse_details(r#"{"1": {"success": false}}"#, "1"), None);
        assert_eq!(parse_details("not json", "1"), None);
    }
}

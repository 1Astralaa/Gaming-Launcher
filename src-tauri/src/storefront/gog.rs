//! GOG's public catalog API (catalog.gog.com/v1/catalog), which the GOG site
//! itself uses for browsing and search. Pure parsing, tested with a recorded
//! response.

use super::{minor_units, Listing, Price, Region};
use serde::Deserialize;

pub const CATALOG: &str = "https://catalog.gog.com/v1/catalog";

/// Query parameters for one page of the catalog.
pub fn params<'a>(
    region: &'a Region,
    order: &'a str,
    query: Option<&str>,
) -> Vec<(&'a str, String)> {
    let mut p = vec![
        ("limit", "24".to_string()),
        ("order", order.to_string()),
        ("productType", "in:game,pack".to_string()),
        ("page", "1".to_string()),
        ("countryCode", region.country.clone()),
        ("locale", "en-US".to_string()),
        ("currencyCode", region.currency.to_string()),
    ];
    if let Some(q) = query {
        p.push(("query", format!("like:{q}")));
    }
    p
}

#[derive(Deserialize)]
struct Catalog {
    #[serde(default)]
    products: Vec<Product>,
}

#[derive(Deserialize)]
#[serde(rename_all = "camelCase")]
struct Product {
    #[serde(default)]
    slug: String,
    #[serde(default)]
    title: String,
    cover_horizontal: Option<String>,
    #[serde(default)]
    genres: Vec<Genre>,
    price: Option<GogPrice>,
}

#[derive(Deserialize)]
struct Genre {
    name: String,
}

#[derive(Deserialize)]
#[serde(rename_all = "camelCase")]
struct GogPrice {
    final_money: Option<Amount>,
    base_money: Option<Amount>,
}

#[derive(Deserialize)]
struct Amount {
    amount: String,
    currency: String,
}

fn is_slug(s: &str) -> bool {
    !s.is_empty()
        && s.len() <= 100
        && s.bytes()
            .all(|b| b.is_ascii_alphanumeric() || matches!(b, b'-' | b'_'))
}

pub fn parse_catalog(body: &str) -> Option<Vec<Listing>> {
    let parsed: Catalog = serde_json::from_str(body).ok()?;
    Some(
        parsed
            .products
            .into_iter()
            .filter(|p| is_slug(&p.slug) && !p.title.trim().is_empty())
            .map(|p| {
                let price = p.price.and_then(|price| {
                    let fin = price.final_money?;
                    let final_minor = minor_units(&fin.amount)?;
                    let initial_minor = price
                        .base_money
                        .and_then(|b| minor_units(&b.amount))
                        .unwrap_or(final_minor)
                        .max(final_minor);
                    Some(Price {
                        final_minor,
                        initial_minor,
                        currency: fin.currency,
                    })
                });
                Listing {
                    product_id: p.slug,
                    title: p.title.trim().to_string(),
                    cover_url: p
                        .cover_horizontal
                        .map(|u| {
                            if u.starts_with("//") {
                                format!("https:{u}")
                            } else {
                                u
                            }
                        })
                        .filter(|u| u.starts_with("https://")),
                    genres: p.genres.into_iter().map(|g| g.name).collect(),
                    price,
                }
            })
            .collect(),
    )
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn reads_catalog_products() {
        let body = r#"{"pages": 10, "productCount": 2, "products": [
          {"id": "1207658930", "slug": "the_witcher_3_wild_hunt_game_of_the_year_edition_game",
           "title": "The Witcher 3: Wild Hunt - Game of the Year Edition",
           "coverHorizontal": "https://images.gog-statics.com/abc.png",
           "genres": [{"name": "Role-playing", "slug": "rpg"}],
           "price": {"final": "£6.99", "base": "£34.99", "discount": "-80%",
             "finalMoney": {"amount": "6.99", "currency": "GBP", "discount": "28.00"},
             "baseMoney": {"amount": "34.99", "currency": "GBP"}},
           "storeLink": "https://www.gog.com/en/game/the_witcher_3_wild_hunt_game_of_the_year_edition_game"},
          {"id": "2", "slug": "coming_soon_game", "title": "Coming Soon", "price": null},
          {"id": "3", "slug": "bad slug", "title": "Bad"}
        ]}"#;
        let list = parse_catalog(body).unwrap();
        assert_eq!(list.len(), 2);
        assert_eq!(list[0].genres, vec!["Role-playing"]);
        assert_eq!(
            list[0].price,
            Some(Price {
                final_minor: 699,
                initial_minor: 3499,
                currency: "GBP".into()
            })
        );
        assert_eq!(list[1].price, None);
    }

    #[test]
    fn builds_search_parameters() {
        let region = Region::from_country("GB");
        let p = params(&region, "desc:score", Some("witcher"));
        assert!(p.contains(&("currencyCode", "GBP".to_string())));
        assert!(p.contains(&("query", "like:witcher".to_string())));
    }
}

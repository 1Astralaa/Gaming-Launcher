//! itch.io: the itch app keeps installs ("caves") in its butler SQLite
//! database. Games start through the app's `itch://caves/<id>/launch` link,
//! which handles prerequisites and sandboxing.

use super::{Found, Launch, Store};
use std::path::Path;

fn is_cave_id(id: &str) -> bool {
    !id.is_empty() && id.bytes().all(|b| b.is_ascii_hexdigit() || b == b'-')
}

/// Reads installed games. The database is opened read-only; the itch app may
/// be running and writing to it.
pub fn scan(db_path: &Path) -> Result<Vec<Found>, String> {
    use rusqlite::{Connection, OpenFlags};
    if !db_path.exists() {
        return Ok(Vec::new());
    }
    let conn = Connection::open_with_flags(
        db_path,
        OpenFlags::SQLITE_OPEN_READ_ONLY | OpenFlags::SQLITE_OPEN_NO_MUTEX,
    )
    .map_err(|e| format!("itch.io database: {e}"))?;
    let mut stmt = conn
        .prepare(
            "SELECT caves.id, games.id, games.title FROM caves \
             JOIN games ON games.id = caves.game_id \
             WHERE games.classification IS NULL OR games.classification = 'game' \
             ORDER BY games.title",
        )
        .map_err(|e| format!("itch.io database: {e}"))?;
    let rows = stmt
        .query_map([], |row| {
            Ok((
                row.get::<_, String>(0)?,
                row.get::<_, i64>(1)?,
                row.get::<_, String>(2)?,
            ))
        })
        .map_err(|e| format!("itch.io database: {e}"))?;
    Ok(rows
        .flatten()
        .filter(|(cave, _, title)| is_cave_id(cave) && !title.is_empty())
        .map(|(cave, game_id, title)| Found {
            store: Store::Itch,
            product_id: game_id.to_string(),
            title,
            install_dir: None,
            launch: Launch::Uri(format!("itch://caves/{cave}/launch")),
        })
        .collect())
}

#[cfg(test)]
mod tests {
    use super::*;
    use rusqlite::Connection;

    #[test]
    fn reads_caves_joined_to_games() {
        let dir = tempfile::tempdir().unwrap();
        let db = dir.path().join("butler.db");
        let conn = Connection::open(&db).unwrap();
        conn.execute_batch(
            "CREATE TABLE games (id INTEGER PRIMARY KEY, title TEXT, classification TEXT);
             CREATE TABLE caves (id TEXT PRIMARY KEY, game_id INTEGER);
             INSERT INTO games VALUES (1, 'A Short Hike', 'game'), (2, 'Pixel Brushes', 'assets'),
                                      (3, 'Celeste Classic', NULL);
             INSERT INTO caves VALUES ('0b8a3c1e-1111-4222-8333-944455556666', 1),
                                      ('1c9b4d2f-1111-4222-8333-944455556666', 2),
                                      ('2dac5e30-1111-4222-8333-944455556666', 3),
                                      ('bad id; rm', 1);",
        )
        .unwrap();
        drop(conn);

        let found = scan(&db).unwrap();
        let titles: Vec<_> = found.iter().map(|f| f.title.as_str()).collect();
        assert_eq!(titles, ["A Short Hike", "Celeste Classic"]);
        assert_eq!(found[0].product_id, "1");
        assert_eq!(
            found[0].launch,
            Launch::Uri("itch://caves/0b8a3c1e-1111-4222-8333-944455556666/launch".into())
        );
    }

    #[test]
    fn reports_an_unreadable_database() {
        let dir = tempfile::tempdir().unwrap();
        let db = dir.path().join("butler.db");
        std::fs::write(&db, "not sqlite").unwrap();
        assert!(scan(&db).is_err());
        assert_eq!(scan(&dir.path().join("missing.db")).unwrap().len(), 0);
    }
}

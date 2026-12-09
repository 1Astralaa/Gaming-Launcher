//! Minimal reader for Valve's text KeyValues format (`libraryfolders.vdf`,
//! `appmanifest_*.acf`). Only quoted keys and values, nested blocks and `//`
//! comments are supported, which is all Steam writes to these files.

#[derive(Debug, Clone, PartialEq)]
pub enum Vdf {
    Str(String),
    Obj(Vec<(String, Vdf)>),
}

impl Vdf {
    /// Child by key, ignoring case (Steam is not consistent about it).
    pub fn get(&self, key: &str) -> Option<&Vdf> {
        match self {
            Vdf::Obj(entries) => entries
                .iter()
                .find(|(k, _)| k.eq_ignore_ascii_case(key))
                .map(|(_, v)| v),
            Vdf::Str(_) => None,
        }
    }

    pub fn str(&self, key: &str) -> Option<&str> {
        match self.get(key) {
            Some(Vdf::Str(s)) => Some(s),
            _ => None,
        }
    }

    pub fn entries(&self) -> &[(String, Vdf)] {
        match self {
            Vdf::Obj(entries) => entries,
            Vdf::Str(_) => &[],
        }
    }
}

#[derive(Debug, PartialEq)]
enum Token {
    Str(String),
    Open,
    Close,
}

fn tokenize(text: &str) -> Option<Vec<Token>> {
    let mut tokens = Vec::new();
    let mut chars = text.chars().peekable();
    while let Some(c) = chars.next() {
        match c {
            '{' => tokens.push(Token::Open),
            '}' => tokens.push(Token::Close),
            '"' => {
                let mut s = String::new();
                loop {
                    match chars.next()? {
                        '"' => break,
                        '\\' => match chars.next()? {
                            'n' => s.push('\n'),
                            't' => s.push('\t'),
                            other => s.push(other),
                        },
                        other => s.push(other),
                    }
                }
                tokens.push(Token::Str(s));
            }
            '/' if chars.peek() == Some(&'/') => {
                for next in chars.by_ref() {
                    if next == '\n' {
                        break;
                    }
                }
            }
            c if c.is_whitespace() => {}
            // Unquoted tokens are not used by the files we read.
            _ => return None,
        }
    }
    Some(tokens)
}

fn parse_entries(tokens: &[Token], pos: &mut usize, nested: bool) -> Option<Vec<(String, Vdf)>> {
    let mut entries = Vec::new();
    while *pos < tokens.len() {
        match &tokens[*pos] {
            Token::Close if nested => {
                *pos += 1;
                return Some(entries);
            }
            Token::Str(key) => {
                *pos += 1;
                let value = match tokens.get(*pos)? {
                    Token::Str(v) => {
                        *pos += 1;
                        Vdf::Str(v.clone())
                    }
                    Token::Open => {
                        *pos += 1;
                        Vdf::Obj(parse_entries(tokens, pos, true)?)
                    }
                    Token::Close => return None,
                };
                entries.push((key.clone(), value));
            }
            _ => return None,
        }
    }
    if nested {
        None
    } else {
        Some(entries)
    }
}

/// Parses a whole file. Returns `None` for malformed input.
pub fn parse(text: &str) -> Option<Vdf> {
    let tokens = tokenize(text)?;
    let mut pos = 0;
    parse_entries(&tokens, &mut pos, false).map(Vdf::Obj)
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn parses_nested_blocks_comments_and_escapes() {
        let doc = parse(
            r#"
            // written by Steam
            "AppState"
            {
                "appid"   "620"
                "Name"    "Portal \"2\""
                "UserConfig" { "language" "english" }
            }"#,
        )
        .unwrap();
        let app = doc.get("appstate").unwrap();
        assert_eq!(app.str("AppID"), Some("620"));
        assert_eq!(app.str("name"), Some("Portal \"2\""));
        assert_eq!(
            app.get("userconfig").unwrap().str("language"),
            Some("english")
        );
    }

    #[test]
    fn rejects_unbalanced_input() {
        assert_eq!(parse(r#""a" { "b" "c""#), None);
        assert_eq!(parse(r#""a" }"#), None);
        assert_eq!(parse(r#""a""#), None);
    }
}

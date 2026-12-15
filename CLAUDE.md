# Aether

Desktop game launcher that brings games from Steam, Epic, itch.io, Xbox and GOG into one app.
Tauri 2 shell (Rust) with a React + TypeScript + Vite frontend. The visual spec is the HTML prototype supplied by the product owner.

## Commands

| Task                      | Command                                                                                   |
| ------------------------- | ----------------------------------------------------------------------------------------- |
| Install                   | `npm install` (Rust toolchain and Tauri system libraries also needed for the desktop app) |
| Run in browser (UI only)  | `npm run dev` then open http://localhost:1420                                             |
| Run desktop app           | `npm run app:dev`                                                                         |
| Build frontend            | `npm run build`                                                                           |
| Build Windows installer   | `npm run app:build` (NSIS, `src-tauri/target/release/bundle/nsis`)                        |
| Type check                | `npm run typecheck`                                                                       |
| Lint (ESLint + Stylelint) | `npm run lint`                                                                            |
| Format                    | `npm run format` / `npm run format:check`                                                 |
| Test (Vitest)             | `npm test`                                                                                |
| All checks                | `npm run check`                                                                           |
| Rust checks               | `cd src-tauri && cargo fmt --check && cargo clippy --all-targets -- -D warnings`          |
| Rust tests                | `cd src-tauri && cargo test`                                                              |
| Windows compile check     | `cd src-tauri && cargo clippy --target x86_64-pc-windows-msvc --no-default-features`      |

## Structure

```
src/
  app/            App, router (HashRouter), AppShell layout, routes.ts (menu entries)
  components/     Shared components, one folder each: Sidebar, PageHeader, Button, ChipGroup, Switch, Card,
                  Avatar, GameArt, Tag, ProgressBar, PlayButton, Notice, LoadFailures, Skeleton, ErrorBoundary,
                  keyboard/ (arrow-key focus helper), icons
  data/           Domain layer, no React
    types.ts        Shared types: Game, Achievement, Offer, Account, Money, StoreId
    stores.ts       Display names and initials per store
    format.ts       Money, discount, "last played" and hours formatting
    library.ts      Cross-store library loading (partial failures allowed), sort, filter
    installed.ts    mergeInstalled: install state on store games, plus installed games no store reported
    owned.ts        OwnedGame: store copies of one game grouped by canonicalId; which copy Play uses; stats
    offers.ts       Cheapest offer per game, sale/Game Pass tag label, cart totals per currency
    catalog.ts      Steam and GOG catalogs as Offers: featured, search, compare one title, store page details
    providers/      StoreProvider interface (account + library), SteamProvider (Web API), ShellAccountProvider
                    (GOG, itch.io, Epic, Xbox games from the shell), registry (createProviders, PURCHASE_TARGETS)
    index.ts        App-wide `providers` and `catalog` singletons (replaced by fixtures in tests)
    useResource.ts  Keyed async cache shared across screens (loading / success / error, reload, refreshResources)
    hooks.ts        useAccounts, useConnectedStores, useOwnedGames (one entry per game), useLibrary (store copies,
                    merged with install scan), useInstalled, useAchievements, useCatalog, useOfferComparison,
                    useOfferDetails, useUpdate
    greeting.ts     Greeting by time of day
  platform/       openExternal() (opener plugin / new tab), imageFileToAvatar() (crop + resize to 128px JPEG),
                  games.ts (scanInstalledGames, launchGame, installGame: Tauri commands, zod-validated),
                  steam.ts (steamStatus, linkSteam, unlinkSteam, steamLibrary, steamAchievements),
                  accounts.ts (bridge per store, linkGog, linkEpic, linkItch, Xbox start/finish/cancel),
                  checkout.ts (openCheckout: Aether checkout window, browser tab outside the desktop app),
                  storefront.ts (storeFeatured, storeSearch, storeDetails, openStoreSearch, storeCountry),
                  updates.ts (checkForUpdate, installUpdate: updater plugin, then relaunch)
  state/          Zustand store (settings, profile, playWith, cart), persisted schema and migrate, <html> binding
  screens/        One folder per screen: Home, Store (plus StoreGameScreen at /store/game/:title), Library,
                  Settings, Profile
  styles/         tokens.css (all design tokens), global.css (base, hover-lift, reduced-motion rules),
                  contrast.test.ts (WCAG AA check of token pairs in every theme and accent)
  test/           Vitest setup (mocks `@/data/index` with fixtures), renderApp() and disconnectStores() helpers,
                  fixtures/ (FixtureProvider, one JSON library + catalog per store; tests only), FirstLaunch.test.tsx
                  (real providers, nothing connected), media play() stub
src-tauri/        Rust shell: window config, opener plugin, capabilities (store-only URL scope), icons
  src/games/        Installed-game detection and launch: one module per store (steam, epic, gog, itch, xbox),
                    vdf.rs (Valve text format), windows.rs (registry and folder locations), mod.rs (commands)
  src/checkout.rs   Store checkout window (store page from a validated product id, HTTPS only)
  src/steam/        Steam Web API client: api.rs (pure response parsing, recorded-response tests),
                    mod.rs (key in OS credential store via keyring, reqwest calls, Tauri commands)
  src/accounts/     GOG, itch.io, Epic and Xbox accounts: mod.rs (credential vault, AccountStatus, LibraryGame),
                    login.rs (store sign-in window), gog.rs, epic.rs, xbox.rs (device code), itch.rs (API key);
                    pure parsing tested with recorded responses
docs/             Screenshot and app icon source
.github/workflows ci.yml (checks on PRs and main), release.yml (installer on PRs; signed GitHub Release on v* tags)
```

## Conventions

- Components: function components, named exports, `PascalCase.tsx` with a sibling `PascalCase.module.css`.
- CSS module class names are camelCase. Import as `styles`.
- Colours exist only in `src/styles/tokens.css`. Stylelint (`color-no-hex`, no `rgb()`) and ESLint (`no-restricted-syntax`) reject colours anywhere else.
- Theme, accent, hover and motion settings are attributes on `<html>`: `data-theme`, `data-accent`, `data-hover="off"`, `data-motion` (`system` / `reduce` / `full`). Components never branch on theme in JS.
- New colour pairs (text on a surface, a control's edge) go into `src/styles/contrast.test.ts` so AA is checked in every theme and accent.
- Animations and transitions need no per-component reduced-motion code: global.css shortens them under `data-motion`.
- Use real `<button>` and `<a>`/`NavLink`; icon-only buttons need `aria-label`. Icons are decorative (`aria-hidden`) unless labelled.
- Rows of related buttons and the side menu list take `onKeyDown={moveFocusWithArrows}`. Each screen's `h1` has `tabIndex={-1}` (PageHeader does this) so the shell can focus it after navigation.
- Hover lift applies automatically to `button` and `a` inside `<main>`; add class `lift` to opt in elsewhere.
- Side menu entries live in `src/app/routes.ts`. The highlight position is `--nav-index` times item height plus gap.
- No `any` without a comment explaining why.
- Adding or connecting a store: implement `StoreProvider` (`src/data/providers/StoreProvider.ts`), return it from `createProviders` in `registry.ts`, and add its sign-in form to `AccountsSection` (call `refreshAccount(store)` after linking). A new store also goes in `STORE_IDS`, `STORE_META`, `PURCHASE_TARGETS`, `store_page` and `store_search_page` in `src-tauri/src/checkout.rs` (keep them in step with the TS links). Set `capabilities` honestly.
- No sample or placeholder data in the app: every game, price, name and stat comes from a connected account, a store catalog or this PC. Test data lives only in `src/test/fixtures`.
- Screens read data through hooks in `src/data/hooks.ts` (or `providers` + `src/data/library.ts`). Each screen handles loading (Skeleton + visually hidden status), empty (Notice) and partial failure (LoadFailures). Skip the empty Notice when `emptyBecauseOfFailures` says the error already explains it.
- Screen-only components live in the screen's folder; anything used by two screens moves to `src/components`.
- Use `Button` for ordinary buttons, `ChipGroup` for single-choice pill rows (`aria-pressed`), `Switch` for on/off settings (`role="switch"`; its accessible name never includes the state), and `Card` for titled sections.
- Settings apply immediately on change; only the profile form has a Save button.
- Screen tests render the whole app with `renderApp(path)` and query by role and name.
- Global state goes in `src/state/appStore.ts` only. Read with selectors: `useAppStore((s) => s.settings.theme)`.
- Anything added to the persisted slice needs a field in `persistedSchema` (with `.catch(default)`) and, if the shape changes, a `STORAGE_VERSION` bump plus a `migrate` step.
- Anything that leaves the app goes through `openExternal`. A new store domain or client scheme must also be added to the `opener:allow-open-url` list in `src-tauri/capabilities/default.json`, or the desktop app will refuse it.
- Media elements render a captions `<track>` whenever the source has captions (Steam trailers have none); the trailer player reads volume and mute from settings on mount and on change.
- Screens show games through `useOwnedGames()` (one `OwnedGame` per canonicalId). Play, install and store links act on a copy (`game.primary` or one of `game.copies`), never on the group. Achievements shown for a game come from `progressCopy(game)`.
- Screens get install state from `LibraryGame.install` (`installed` / `notInstalled` / `unknown`) and `source` (`store` / `local`); never call the Tauri commands directly, use `src/platform/games.ts`.
- Rust store readers are pure: they take a folder, file or registry record and return `Found`. Only `games/windows.rs` touches the registry and drive letters. Test readers with `tempfile` fixtures.
- Launch details never cross to the UI. `launch_game` takes an id from the last scan; `install_game` builds the link from a validated product id. A new launch method needs input validation in Rust.
- Prices are integers in minor units (`Money.amountMinor`); format with `formatMoney`.
- Fixture dates are "days ago" so they never go stale; FixtureProvider turns them into ISO timestamps with an injectable clock.

## Decisions

- Tauri 2 + React chosen over Python/C# (owner confirmed): smallest native footprint, closest match to the prototype's CSS.
- TypeScript pinned to 6.0.x: typescript-eslint does not support TypeScript 7 yet.
- ESLint 9 rather than 10: eslint-plugin-jsx-a11y supports up to 9.
- `exactOptionalPropertyTypes` off: conflicts with react-router's prop types; other strict flags and `noUncheckedIndexedAccess` stay on.
- HashRouter: the bundled app is served from Tauri's custom protocol with no server fallback for deep links.
- Fonts (Inter, Space Grotesk) are bundled through Fontsource so the app works offline; no Google Fonts requests.
- Sidebar highlight is one absolutely positioned element moved with a CSS variable, not per-item backgrounds, so it can slide.
- Midnight and Light theme palettes were derived from the two colours each the prototype gives (background and text).
- Link colour is mixed from the accent and theme text colour so it stays readable when either changes.
- One Zustand store for settings and session data; `persist` saves settings, profile and playWith to localStorage (kept by the Tauri webview between launches). The cart (whole Offers, so it survives a new search) is session-only.
- Saved state is validated with zod on load; invalid fields fall back to defaults one by one.
- Connected means an account is linked: each provider reports it (`useAccounts`), so there is no separate show/hide toggle. Storage version 2 drops the old `connections` field and resets the old sample profile (Kestrel) to the plain default.
- Theme, accent and hover attributes are bound to `<html>` from `main.tsx` before the first render to avoid a flash of the wrong theme.
- Game art colours live in the fixtures as data (stand-ins for cover images), not as styling tokens.
- Data caching uses a small `useResource` hook instead of a query library: one data source, few calls, and it keeps Zustand the only state store.
- Library filter and sort live in the store's session slice, so they survive navigation but not restarts.
- Home search opens Library with `?q=` (title or genre) and resets the store filter; `?game=` preselects a game.
- "Buy" opens the store's web page in the checkout window (desktop) or a browser tab; the Library "more" menu also offers the store app link where one exists. A missing client would otherwise show an OS error.
- The opener capability allows only the five store domains, Steam's API key page, and the Steam, Epic and Microsoft Store schemes.
- The cart opens as an inline panel under the header (disclosure pattern), not a modal: no focus trap to manage and nothing hidden behind it.
- Store tabs are pressed-state buttons (`ChipGroup`), not ARIA tabs: they filter one grid rather than switch panels.
- The "All" grid shows each game once at its cheapest offer; the Steam and GOG tabs show that store's own listing.
- Autoplay is attempted when the Store opens if the setting is on; if the webview blocks sound autoplay, the player says so and waits for Play.
- Avatar is an optional 128px JPEG data URL in the persisted profile (validated, capped at 300k chars); without one the initial on the accent colour is shown.
- Profile stats, showcase and Home counts come from connected stores only, so disconnecting a store changes them.
- Theme picker swatches use named palette tokens (`--palette-*`) that the theme blocks also read, so a preview always matches its theme.
- Account connect/disconnect calls the provider, then records the result in the app store; failures leave the state unchanged and show an alert.
- Trailers come from Steam store pages: WebM first, MP4 second; trailers Steam only offers as streaming playlists (HLS/DASH) are skipped.
- itch.io has no achievement system, so its games show 0/0 and the provider reports `achievements: false` (the prototype showed some).

- Accent colours were darkened slightly from the prototype (violet #7c5cff to #7758f5, teal to #0e8378) so white button text reaches 4.5:1.
- The contrast test reads `tokens.css` as text, so Vitest is told to keep that one CSS file (`test.css.include`).
- Reduced motion defaults to following the OS (`prefers-reduced-motion`); the setting can force it on or off.
- Skip to content is a button, not an `#anchor`: with HashRouter a hash link would change the route.
- After navigation the shell focuses the new page's `h1` unless the screen already focused something (Edit profile focuses the name field). Not on first load.
- Arrow keys only move focus in button rows; every button stays in the Tab order (no roving tabindex), so Tab users lose nothing.
- An error boundary around each screen keeps the side menu usable if a screen throws; it resets on navigation.

- Installed games: detection is Windows only (owner's choice). Each store's own install records are read, never written. Games start through the store's client (Steam, Epic, itch app, Windows for Xbox, GOG Galaxy) so DRM, updates and cloud saves keep working; GOG falls back to the game's own exe without Galaxy.
- Installing always happens in the store's app; Install opens the store client at the game.
- Installed games that no store reported appear as "local" cards (no play time or achievements until a real adapter links them).
- Xbox package family names are computed from MicrosoftGame.config (publisher hash) rather than by running PowerShell.
- itch.io reading needs SQLite: bundled through rusqlite behind the default `itch` feature, so the Windows target can be type-checked from Linux with `--no-default-features`.
- A game licence belongs to one store; Aether cannot merge licences. One card per game lists each store copy, and the Store has a page per game with a Buy button per store (owner confirmed).
- Which copy Play uses: the user's choice (persisted `playWith`, keyed by canonicalId), else an installed copy, else the most recently played, then most played, then store order.
- Game stats count each game once; hours and achievements add up every copy, since each store tracks its own.
- Test fixtures include games owned twice (Hollow Tide on Steam and Epic, Moss & Mortar on GOG and Steam) and sold on both catalog stores, so grouping and price comparison are tested.
- `?game=` in Library takes a canonical id; an older store-copy id (`steam:123`) still selects the game.
- Checkout window (`src-tauri/src/checkout.rs`, owner confirmed): one reused window labelled "checkout" showing the store's own page; the user signs in and pays there. Rust builds the page URL from a validated product id (`store_page`). No IPC: capabilities name only "main" and grant no remote URLs. Navigation and pop-ups are HTTPS only (payment partners vary too much to list); the title always shows "Store · host" because there is no address bar.
- `settings.checkoutIn` (`nexus` / `browser`) chooses where Buy goes; if the window fails to open, Buy falls back to the browser. Browser is the escape hatch for sign-ins (such as Google) that refuse embedded webviews.
- Steam Web API key: entered in Settings, sent once to the shell, checked with Steam, stored in the OS credential store (`keyring`, service "Nexus"). The UI only gets `SteamStatus` (linked, SteamID, name), never the key. All Steam requests are made in Rust.
- Steam is connected exactly when it is linked; Unlink deletes the key. After link/unlink, `refreshAccount` reloads accounts, library and achievements. A refresh asked for while a load is running runs again once it finishes (`useResource`).
- Steam achievement counts are fetched only for played games with stats, 8 at a time, and cached in the shell until play time changes.
- Distribution (owner confirmed): one NSIS installer (`bundle.targets: ["nsis"]`), per-user install (no admin), WebView2 bootstrapper if missing. Not code-signed for now, so SmartScreen warns; signing can be added later.
- Updates (owner confirmed): tauri-plugin-updater reads `latest.json` from the latest GitHub Release (public repo). Release builds (`release.yml`, on `v*` tags) turn on `createUpdaterArtifacts` and inject the public key from the `TAURI_UPDATER_PUBKEY` variable; the private key (no password, made with `signer generate --ci`) is the `TAURI_SIGNING_PRIVATE_KEY` repo secret the owner created on their PC; `TAURI_SIGNING_PRIVATE_KEY_PASSWORD` is passed only if set. Claude cannot push tags or read Actions secrets from its session; the owner creates release tags on GitHub, and failed runs can be re-run with `rerun-failed-jobs`. Local builds have an empty pubkey, so they refuse every update. Version lives in `package.json` (tauri.conf reads it) and must match `Cargo.toml` and the tag.
- Aether checks for an update once per session at start; the side menu links to Settings, About Aether, which installs (passive NSIS) and relaunches.
- Store images load from `*.steamstatic.com`, `*.gog-statics.com`, `img.itch.zone`, `cdn1.epicgames.com`, `cdn2.unrealengine.com` and `store-images.s-microsoft.com`, Steam trailers from `*.steamstatic.com` (CSP `img-src` and `media-src`). Covers get a `--color-art-scrim` overlay so on-art text passes AA over any image.
- Store catalog requests are made in Rust (`src-tauri/src/storefront`), cached 15 minutes; neither store allows requests from another site's page. The store page route is `/store/game/:title`: prices are found by searching both stores for the title.
- GOG account (owner chose all stores): GOG has no public API, so Aether uses the Galaxy client sign-in (client id/secret public in Heroic, Lutris, Minigalaxy). `gog_link` opens a "gog-login" window on auth.gog.com; the code is taken from the `embed.gog.com/on_login_success` redirect (HTTPS only), exchanged in Rust, and only the rotating refresh token and username are kept (keyring account "gog"). Library: `embed.gog.com/account/getFilteredProducts`. No play time or achievements yet.
- Sign-in windows (`accounts/login.rs`, labels "gog-login", "epic-login", "xbox-login"): HTTPS only, no IPC, title shows the host. A code is read only from a validated address.
- Epic account: launcher client (public id/secret, as Legendary and Heroic). Sign-in ends on `www.epicgames.com/id/api/redirect`, which shows the code as JSON; an injected script moves the window to `https://nexus.invalid/epic-signed-in?code=` (blocked, read in `on_navigation`). Library: library-service items (no `ue` assets), catalog bulk items (no DLC), playtime. Keyring account "epic".
- Xbox account (owner confirmed all stores): Microsoft device code flow, client id from `NEXUS_XBOX_CLIENT_ID` at build time (`option_env!`, repo variable in release.yml); without it Settings says Xbox is not set up. Then XBL, XSTS, titlehub title history (PC games with `type` Game). Product id is the package name, so installed Xbox games match. Keyring account "xbox".
- itch.io account: official server-side API with a user API key (keyring account "itch", `Authorization: KEY`). Library is `/profile/owned-keys`, games only. `Game.pageId` ("creator/game") is used for store links where the product id is not the page.
- The Store's search for Epic, itch.io and Xbox opens in the checkout window via `open_store_search` (URL built and encoded in Rust).
- Renamed from Nexus to Aether after v0.1.0 (owner chose the name). Only the visible name changed: the app identifier `app.nexus.launcher`, `STORAGE_KEY` `nexus-state`, keyring service "Nexus", the `checkoutIn` value `nexus`, the `NEXUS_XBOX_CLIENT_ID` build variable, the internal `nexus.invalid` Epic sign-in address, the Rust crate names and the `nexus-update.key` file names stay, so existing installs keep their settings and sign-ins and the repo variable keeps working. Do not rename them without a migration. Because `productName` changed, the NSIS installer uses a new folder and Apps entry; a v0.1.0 install is left behind and can be uninstalled once.

## Limitations and rules

- No real payment handling. "Buy" must open the store's own page or client.
- All five stores can be connected. Only Steam gives an achievement list; Epic adds play time, Xbox achievement counts and last played. Their installed games still appear as local cards. Do not claim a store integration works unless it calls a real API.
- The Store reads Steam's store API (`featuredcategories`, `storesearch`, `appdetails`) and GOG's catalog API (`catalog.gog.com/v1/catalog`). Neither is formally documented for third parties; parsing is tested against recorded responses, not yet against the live services (this sandbox cannot reach them). Prices use the country from the system language. Epic, itch.io and Xbox have no usable catalog API, so Aether opens their own search in the store window.
- Cross-store matching is by title slug: editions with different titles do not match.
- Install detection and launching run only in the desktop app on Windows; elsewhere Play explains this. Not yet tested on a real Windows PC; the Windows code is type-checked here and built and tested by the Windows CI job (runs on pull requests and main).
- Older UWP Xbox/Microsoft Store games outside an XboxGames folder are not detected.
- Steam adapter built against Valve's documented responses (`IPlayerService/GetOwnedGames`, `ISteamUserStats/GetPlayerAchievements`, `ISteamUser/GetPlayerSummaries`, `ResolveVanityURL`) with recorded samples; not yet tried with a live key (owner tests on their PC). Needs a user-supplied key and public game details.
- GOG, itch.io, Epic and Xbox adapters are tested against recorded and documented responses only; not yet tried with live accounts. The GOG and Epic sign-ins are unofficial and could be blocked. Xbox needs the owner's Microsoft app registration id (`NEXUS_XBOX_CLIENT_ID` repo variable) before it can sign in.

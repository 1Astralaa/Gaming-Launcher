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
    library.ts      Cross-store loading (partial failures allowed), sort, filter, price comparison, stats
    installed.ts    mergeInstalled: install state on store games, plus installed games no store reported
    owned.ts        OwnedGame: store copies of one game grouped by canonicalId; which copy Play uses; stats
    offers.ts       Cheapest offer per game, sale/Game Pass tag label, cart totals per currency
    providers/      StoreProvider interface, MockStoreProvider, SteamProvider (Web API when linked, else sample),
                    registry (createProviders, purchase links)
    mock/           One JSON fixture per store, validated by providers/mockSchema.ts
    index.ts        App-wide `providers` singleton
    useResource.ts  Keyed async cache shared across screens (loading / success / error, reload, refreshResources)
    hooks.ts        useOwnedGames (one entry per game), useLibrary (store copies, merged with install scan),
                    useInstalled, useAchievements, useCatalog, useOfferComparison, storeIsLive, useUpdate
    player.ts       Aether-level mock data (player level) and greeting
    social.ts       Friends list (mock/friends.json) and presence labels
  platform/       openExternal() (opener plugin / new tab), imageFileToAvatar() (crop + resize to 128px JPEG),
                  games.ts (scanInstalledGames, launchGame, installGame: Tauri commands, zod-validated),
                  steam.ts (steamStatus, linkSteam, unlinkSteam, steamLibrary, steamAchievements),
                  checkout.ts (openCheckout: Aether checkout window, browser tab outside the desktop app),
                  updates.ts (checkForUpdate, installUpdate: updater plugin, then relaunch)
  state/          Zustand store (settings, profile, connections, playWith, cart), persisted schema, <html> binding
  screens/        One folder per screen: Home, Store (plus StoreGameScreen at /store/game/:gameId), Library,
                  Settings, Profile
  styles/         tokens.css (all design tokens), global.css (base, hover-lift, reduced-motion rules),
                  contrast.test.ts (WCAG AA check of token pairs in every theme and accent)
  test/           Vitest setup, renderApp() helper (fresh store + cache, MemoryRouter), media play() stub
public/trailers/  Placeholder trailer (WebM + MP4, poster, WebVTT captions), generated with ffmpeg
src-tauri/        Rust shell: window config, opener plugin, capabilities (store-only URL scope), icons
  src/games/        Installed-game detection and launch: one module per store (steam, epic, gog, itch, xbox),
                    vdf.rs (Valve text format), windows.rs (registry and folder locations), mod.rs (commands)
  src/checkout.rs   Store checkout window (store page from a validated product id, HTTPS only)
  src/steam/        Steam Web API client: api.rs (pure response parsing, recorded-response tests),
                    mod.rs (key in OS credential store via keyring, reqwest calls, Tauri commands)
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
- Adding or replacing a store provider: implement `StoreProvider` (`src/data/providers/StoreProvider.ts`), then return it from `createProviders` in `registry.ts`. Add the id to `STORE_IDS`, `STORE_META`, `PURCHASE_TARGETS` and `DEFAULT_CONNECTIONS`, and its page link to `store_page` in `src-tauri/src/checkout.rs` (keep it in step with `PURCHASE_TARGETS`). Set `capabilities` honestly (`live: true` only for real APIs).
- Screens read data through hooks in `src/data/hooks.ts` (or `providers` + `src/data/library.ts`), never a provider's JSON directly. Each screen handles loading (Skeleton + visually hidden status), empty (Notice) and partial failure (LoadFailures). Skip the empty Notice when `emptyBecauseOfFailures` says the error already explains it.
- Screen-only components live in the screen's folder; anything used by two screens moves to `src/components`.
- Use `Button` for ordinary buttons, `ChipGroup` for single-choice pill rows (`aria-pressed`), `Switch` for on/off settings (`role="switch"`; its accessible name never includes the state), and `Card` for titled sections.
- Settings apply immediately on change; only the profile form has a Save button.
- Screen tests render the whole app with `renderApp(path)` and query by role and name.
- Global state goes in `src/state/appStore.ts` only. Read with selectors: `useAppStore((s) => s.settings.theme)`.
- Anything added to the persisted slice needs a field in `persistedSchema` (with `.catch(default)`) and, if the shape changes, a `STORAGE_VERSION` bump plus a `migrate` step.
- Anything that leaves the app goes through `openExternal`. A new store domain or client scheme must also be added to the `opener:allow-open-url` list in `src-tauri/capabilities/default.json`, or the desktop app will refuse it.
- Media elements need a captions `<track>`; the trailer player reads volume and mute from settings on mount and on change.
- Screens show games through `useOwnedGames()` (one `OwnedGame` per canonicalId). Play, install and store links act on a copy (`game.primary` or one of `game.copies`), never on the group. Achievements shown for a game come from `progressCopy(game)`.
- Screens get install state from `LibraryGame.install` (`installed` / `notInstalled` / `unknown`) and `source` (`store` / `local`); never call the Tauri commands directly, use `src/platform/games.ts`.
- Rust store readers are pure: they take a folder, file or registry record and return `Found`. Only `games/windows.rs` touches the registry and drive letters. Test readers with `tempfile` fixtures.
- Launch details never cross to the UI. `launch_game` takes an id from the last scan; `install_game` builds the link from a validated product id. A new launch method needs input validation in Rust.
- Prices are integers in minor units (`Money.amountMinor`); format with `formatMoney`.
- Fixture dates are "days ago" so they never go stale; providers turn them into ISO timestamps with an injectable clock.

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
- One Zustand store for settings and session data; `persist` saves settings, profile and connections to localStorage (kept by the Tauri webview between launches). The cart is session-only.
- Saved state is validated with zod on load; invalid fields fall back to defaults one by one.
- Connected/disconnected is owned by the app store, not providers, so the choice survives restarts even with stateless mock providers.
- Theme, accent and hover attributes are bound to `<html>` from `main.tsx` before the first render to avoid a flash of the wrong theme.
- Mock providers add 250 ms latency outside tests so loading states can be seen.
- Game art colours live in the fixtures as data (stand-ins for cover images), not as styling tokens.
- Data caching uses a small `useResource` hook instead of a query library: one data source, few calls, and it keeps Zustand the only state store.
- Library filter and sort live in the store's session slice, so they survive navigation but not restarts.
- Home search opens Library with `?q=` (title or genre) and resets the store filter; `?game=` preselects a game.
- "Buy" opens the store's web page in the checkout window (desktop) or a browser tab; the Library "more" menu also offers the store app link where one exists. A missing client would otherwise show an OS error.
- The opener capability allows only the five store domains, Steam's API key page, and the Steam, Epic and Microsoft Store schemes.
- The cart opens as an inline panel under the header (disclosure pattern), not a modal: no focus trap to manage and nothing hidden behind it.
- Store tabs are pressed-state buttons (`ChipGroup`), not ARIA tabs: they filter one grid rather than switch panels.
- The "All" grid shows each game once at its cheapest offer; per-store tabs show that store's own listing.
- Autoplay is attempted when the Store opens if the setting is on; if the webview blocks sound autoplay, the player says so and waits for Play.
- Avatar is an optional 128px JPEG data URL in the persisted profile (validated, capped at 300k chars); without one the initial on the accent colour is shown.
- Profile stats, showcase and Home counts come from connected stores only, so disconnecting a store changes them.
- Friends and player level are Aether data, not store data, so they live outside the provider interface (`social.ts`, `player.ts`).
- Theme picker swatches use named palette tokens (`--palette-*`) that the theme blocks also read, so a preview always matches its theme.
- Account connect/disconnect calls the provider, then records the result in the app store; failures leave the state unchanged and show an alert.
- Trailer ships as WebM (VP9/Opus) first and MP4 (H.264/AAC) second so each platform's webview finds one it can play.
- itch.io has no achievement system, so its games show 0/0 and the provider reports `achievements: false` (the prototype showed some).

- Accent colours were darkened slightly from the prototype (violet #7c5cff to #7758f5, teal to #0e8378) so white button text reaches 4.5:1.
- The contrast test reads `tokens.css` as text, so Vitest is told to keep that one CSS file (`test.css.include`).
- Reduced motion defaults to following the OS (`prefers-reduced-motion`); the setting can force it on or off.
- Skip to content is a button, not an `#anchor`: with HashRouter a hash link would change the route.
- After navigation the shell focuses the new page's `h1` unless the screen already focused something (Edit profile focuses the name field). Not on first load.
- Arrow keys only move focus in button rows; every button stays in the Tab order (no roving tabindex), so Tab users lose nothing.
- An error boundary around each screen keeps the side menu usable if a screen throws; it resets on navigation.

- Installed games: detection is Windows only (owner's choice). Each store's own install records are read, never written. Games start through the store's client (Steam, Epic, itch app, Windows for Xbox, GOG Galaxy) so DRM, updates and cloud saves keep working; GOG falls back to the game's own exe without Galaxy.
- Installing always happens in the store's app; Install opens the store client at the game. Mock games have fictional ids, so their Install explains that instead.
- Installed games that no store reported appear as "local" cards (no play time or achievements until a real adapter links them).
- Xbox package family names are computed from MicrosoftGame.config (publisher hash) rather than by running PowerShell.
- itch.io reading needs SQLite: bundled through rusqlite behind the default `itch` feature, so the Windows target can be type-checked from Linux with `--no-default-features`.
- A game licence belongs to one store; Aether cannot merge licences. One card per game lists each store copy, and the Store has a page per game with a Buy button per store (owner confirmed).
- Which copy Play uses: the user's choice (persisted `playWith`, keyed by canonicalId), else an installed copy, else the most recently played, then most played, then store order.
- Game stats count each game once; hours and achievements add up every copy, since each store tracks its own.
- Fixtures include games owned twice (Hollow Tide on Steam and Epic, Moss & Mortar on GOG and Steam) and sold on several stores, so the grouping is visible with mock data.
- `?game=` in Library takes a canonical id; an older store-copy id (`steam:123`) still selects the game.
- Checkout window (`src-tauri/src/checkout.rs`, owner confirmed): one reused window labelled "checkout" showing the store's own page; the user signs in and pays there. Rust builds the page URL from a validated product id (`store_page`). No IPC: capabilities name only "main" and grant no remote URLs. Navigation and pop-ups are HTTPS only (payment partners vary too much to list); the title always shows "Store · host" because there is no address bar.
- `settings.checkoutIn` (`nexus` / `browser`) chooses where Buy goes; if the window fails to open, Buy falls back to the browser. Browser is the escape hatch for sign-ins (such as Google) that refuse embedded webviews.
- Steam Web API key: entered in Settings, sent once to the shell, checked with Steam, stored in the OS credential store (`keyring`, service "Nexus"). The UI only gets `SteamStatus` (linked, SteamID, name), never the key. All Steam requests are made in Rust.
- Linked Steam replaces the Steam sample library; Connect/Disconnect still only hide or show Steam. Unlink deletes the key. After link/unlink, `refreshResources` reloads library, achievements and account entries.
- Steam achievement counts are fetched only for played games with stats, 8 at a time, and cached in the shell until play time changes.
- Distribution (owner confirmed): one NSIS installer (`bundle.targets: ["nsis"]`), per-user install (no admin), WebView2 bootstrapper if missing. Not code-signed for now, so SmartScreen warns; signing can be added later.
- Updates (owner confirmed): tauri-plugin-updater reads `latest.json` from the latest GitHub Release (public repo). Release builds (`release.yml`, on `v*` tags) turn on `createUpdaterArtifacts` and inject the public key from the `TAURI_UPDATER_PUBKEY` variable; the private key (no password, made with `signer generate --ci`) is the `TAURI_SIGNING_PRIVATE_KEY` repo secret the owner created on their PC; `TAURI_SIGNING_PRIVATE_KEY_PASSWORD` is passed only if set. Claude cannot push tags or read Actions secrets from its session; the owner creates release tags on GitHub, and failed runs can be re-run with `rerun-failed-jobs`. Local builds have an empty pubkey, so they refuse every update. Version lives in `package.json` (tauri.conf reads it) and must match `Cargo.toml` and the tag.
- Aether checks for an update once per session at start; the side menu links to Settings, About Aether, which installs (passive NSIS) and relaunches.
- Steam cover art loads from `cdn.cloudflare.steamstatic.com` (allowed in the CSP `img-src`). Covers get a `--color-art-scrim` overlay so on-art text passes AA over any image.
- Renamed from Nexus to Aether after v0.1.0 (owner chose the name). Only the visible name changed: the app identifier `app.nexus.launcher`, `STORAGE_KEY` `nexus-state`, keyring service "Nexus", the `checkoutIn` value `nexus`, the Rust crate names and the `nexus-update.key` file names stay, so existing installs keep their settings and Steam link. Do not rename them without a migration. Because `productName` changed, the NSIS installer uses a new folder and Apps entry; a v0.1.0 install is left behind and can be uninstalled once.

## Limitations and rules

- No real payment handling. "Buy" must open the store's own page or client.
- All store data except a linked Steam library is mocked from `src/data/mock`. Do not claim a store integration works unless it calls a real API.
- Mock store pages and product ids are fictional, so purchase links point at real store domains but not real games.
- Connecting an account is simulated: mock providers do not sign in anywhere. Linking Steam (Settings, Steam account) is the only real sign-in.
- Install detection and launching run only in the desktop app on Windows; elsewhere Play explains this. Not yet tested on a real Windows PC; the Windows code is type-checked here and built and tested by the Windows CI job (runs on pull requests and main).
- Older UWP Xbox/Microsoft Store games outside an XboxGames folder are not detected.
- Player level and friends are fixed mock data.
- Only Ember Atlas has a trailer, and it is a generated placeholder.
- Steam adapter built against Valve's documented responses (`IPlayerService/GetOwnedGames`, `ISteamUserStats/GetPlayerAchievements`, `ISteamUser/GetPlayerSummaries`, `ResolveVanityURL`) with recorded samples; not yet tried with a live key (owner tests on their PC). Needs a user-supplied key and public game details. Prices stay mocked: Steam has no price API for other apps.

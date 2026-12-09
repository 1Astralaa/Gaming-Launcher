# Nexus

[![CI](https://github.com/1Astralaa/Gaming-Launcher/actions/workflows/ci.yml/badge.svg)](https://github.com/1Astralaa/Gaming-Launcher/actions/workflows/ci.yml)
[![License: MIT](https://img.shields.io/badge/license-MIT-blue.svg)](LICENSE)

A desktop game launcher that shows your games from several stores in one library.

![Nexus home screen](docs/screenshot.png)

> Early development. Store libraries, prices and accounts are mock data. On Windows, the desktop app finds the games you have installed and starts them through their store. "Nexus" is a working name.

## Features

- Home screen with a "continue playing" hero and recently played games
- One library across Steam, Epic Games, itch.io, Xbox and GOG, with filters, sorting and achievement progress
- One card per game even when you own it on several stores; you choose which store's copy Play uses
- Finds games installed on your PC (Windows) and starts them through their store; games not on the PC get an Install button that opens the store's app
- Store browser with a page per game: every store's price, a Buy button for each, and a cart
- Profile page with stats, an achievement showcase and a friends list (friends are mock data)
- Dark, Midnight and Light themes with five accent colours
- Trailer volume, mute and autoplay settings
- Options to turn off hover animations and reduce motion (or follow the system setting)
- Keyboard use throughout: a skip link, arrow keys in the side menu and button rows, visible focus, and focus moved to the page title after navigating
- Text and controls meet WCAG AA contrast in every theme and accent, checked by an automated test
- Settings, profile and connected accounts are saved between launches

Purchases are never processed in the app. "Buy" opens the store's own page, and the desktop app can only open links to the five stores.

Each store sells its own licence: owning a game on Steam does not unlock it on Epic. Nexus shows such a game once and keeps every copy, each with its own play time and achievements.

## Supported stores

None of the stores are connected to real accounts yet. Each one sits behind a common provider interface, and the first version ships with mock providers that read local JSON.

Installed games are real: on Windows the desktop app reads each store's own install records (it never changes them) and starts games through the store, so updates, cloud saves and copy protection keep working.

| Store      | Library | Achievements           | Prices | Purchase         | Installed games (Windows)                                         |
| ---------- | ------- | ---------------------- | ------ | ---------------- | ----------------------------------------------------------------- |
| Steam      | Mocked  | Mocked                 | Mocked | Opens store page | Found from Steam's library folders, started through Steam         |
| Epic Games | Mocked  | Mocked                 | Mocked | Opens store page | Found from the launcher's manifests, started through the launcher |
| itch.io    | Mocked  | Not offered by itch.io | Mocked | Opens store page | Found from the itch app's database, started through the itch app  |
| Xbox       | Mocked  | Mocked                 | Mocked | Opens store page | Found in XboxGames folders, started through Windows               |
| GOG        | Mocked  | Mocked                 | Mocked | Opens store page | Found in the registry, started through GOG Galaxy (or directly)   |

Older Xbox and Microsoft Store games that are not in an XboxGames folder are not found yet. Installing always happens in the store's own app.

## Getting started

### Prerequisites

- Node.js 22 or later
- Rust (stable) and the Tauri system dependencies for your OS. See the [Tauri prerequisites guide](https://v2.tauri.app/start/prerequisites/).

### Install

```bash
npm install
```

### Run

```bash
npm run app:dev    # desktop app
npm run dev        # UI only, in a browser at http://localhost:1420
```

### Check

```bash
npm run check      # type check, lint, format check and tests
cd src-tauri && cargo test   # installed-game detection
```

### Build

```bash
npm run app:build  # installers in src-tauri/target/release/bundle
```

## Project structure

```
src/
  app/          router, app shell, menu entries
  components/   shared components (sidebar, page header, icons)
  data/         shared types, store providers, mock store data
  platform/     links out, avatar images, installed games bridge
  screens/      one folder per screen
  state/        app state: settings, profile, connected accounts, cart
  styles/       design tokens, global styles, contrast test
  test/         test setup and helpers
src-tauri/      native shell (Rust): window, permissions, installed-game detection (src/games), icons
docs/           screenshot and icon source
```

## Adding a store provider

Every store sits behind the `StoreProvider` interface in `src/data/providers/StoreProvider.ts`:

| Method                                | Returns                                               |
| ------------------------------------- | ----------------------------------------------------- |
| `getAccount`, `connect`, `disconnect` | Account status and membership (for example Game Pass) |
| `getLibrary`                          | Owned games with play time and achievement counts     |
| `getAchievements(productId)`          | Achievements for one game                             |
| `getCatalog`, `getOffer(canonicalId)` | Games for sale and their prices                       |
| `getPurchaseTarget(productId)`        | The store page or client link that "Buy" opens        |

To add a store, or replace a mock with a real adapter:

1. Write a class that implements `StoreProvider`. Set `capabilities` to what the store really supports.
2. Return it from `createProviders` in `src/data/providers/registry.ts`.
3. For a new store, add its id to `STORE_IDS` (`src/data/types.ts`), `STORE_META` (`src/data/stores.ts`), `PURCHASE_TARGETS` and `DEFAULT_CONNECTIONS`.
4. Add tests next to the provider. The existing tests in `MockStoreProvider.test.ts` are a good template.

Games are matched across stores by `canonicalId`, a store-independent slug such as `ember-atlas`, which is how price comparison works.

### Candidate real adapters

- **Steam**: the [Steam Web API](https://partner.steamgames.com/doc/webapi_overview) offers owned games, play time and achievements for public profiles with a user-supplied API key.
- **Others**: Epic Games and GOG have no official public library APIs, the itch.io API covers owned keys only, and Xbox data needs Microsoft partner access. These stay mocked.

## Roadmap

1. App shell, navigation and design tokens (done)
2. Data layer: provider interface, mock providers, settings saved between launches (done)
3. Library and Home screens (done)
4. Store screen: price comparison, cart, trailers (done)
5. Settings and Profile screens (done)
6. Polish: loading, empty and error states, keyboard navigation, reduced motion, contrast checks, tests (done)
7. Installed games on Windows: find them, start them through their store, Install opens the store (done)
8. One card per game owned on several stores, with a choice of copy; one Store page per game with a Buy button per store (done)
9. A real Steam adapter using the Steam Web API, with real cover art
10. Store checkout in a Nexus window (you still sign in and pay on the store's own site)

## License

[MIT](LICENSE)

# Nexus

[![CI](https://github.com/1Astralaa/Gaming-Launcher/actions/workflows/ci.yml/badge.svg)](https://github.com/1Astralaa/Gaming-Launcher/actions/workflows/ci.yml)
[![License: MIT](https://img.shields.io/badge/license-MIT-blue.svg)](LICENSE)

A desktop game launcher that shows your games from several stores in one library.

![Nexus home screen](docs/screenshot.png)

> Early development. Every screen works, using mock store data. Launching games and signing in to real store accounts are not connected yet. "Nexus" is a working name.

## Features

- Home screen with a "continue playing" hero and recently played games
- One library across Steam, Epic Games, itch.io, Xbox and GOG, with filters, sorting and achievement progress
- Store browser with price comparison across stores and a cart
- Profile page with stats, an achievement showcase and a friends list (friends are mock data)
- Dark, Midnight and Light themes with five accent colours
- Trailer volume, mute and autoplay settings
- Options to turn off hover animations and reduce motion (or follow the system setting)
- Keyboard use throughout: a skip link, arrow keys in the side menu and button rows, visible focus, and focus moved to the page title after navigating
- Text and controls meet WCAG AA contrast in every theme and accent, checked by an automated test
- Settings, profile and connected accounts are saved between launches

Purchases are never processed in the app. "Buy" opens the store's own page, and the desktop app can only open links to the five stores.

## Supported stores

None of the stores are connected to real accounts yet. Each one sits behind a common provider interface, and the first version ships with mock providers that read local JSON.

| Store      | Library | Achievements           | Prices | Purchase         | Status                                          |
| ---------- | ------- | ---------------------- | ------ | ---------------- | ----------------------------------------------- |
| Steam      | Mocked  | Mocked                 | Mocked | Opens store page | Steam Web API is a candidate for a real adapter |
| Epic Games | Mocked  | Mocked                 | Mocked | Opens store page | No public library API                           |
| itch.io    | Mocked  | Not offered by itch.io | Mocked | Opens store page | Has a limited API for owned keys                |
| Xbox       | Mocked  | Mocked                 | Mocked | Opens store page | Game Pass tags are mocked                       |
| GOG        | Mocked  | Mocked                 | Mocked | Opens store page | No official public library API                  |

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
  screens/      one folder per screen
  state/        app state: settings, profile, connected accounts, cart
  styles/       design tokens, global styles, contrast test
  test/         test setup and helpers
src-tauri/      native shell (Rust): window, permissions, icons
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

Next:

- A real Steam adapter using the Steam Web API
- Launching installed games through each store's client
- Real cover art in place of the colour blocks

## License

[MIT](LICENSE)

# Nexus

[![CI](https://github.com/1Astralaa/Gaming-Launcher/actions/workflows/ci.yml/badge.svg)](https://github.com/1Astralaa/Gaming-Launcher/actions/workflows/ci.yml)
[![Latest release](https://img.shields.io/github/v/release/1Astralaa/Gaming-Launcher)](https://github.com/1Astralaa/Gaming-Launcher/releases/latest)
[![License: MIT](https://img.shields.io/badge/license-MIT-blue.svg)](LICENSE)

A desktop game launcher that shows your games from several stores in one library.

**[Download Nexus for Windows](https://github.com/1Astralaa/Gaming-Launcher/releases/latest)**: get `Nexus_<version>_x64-setup.exe` from the latest release. Installing takes no administrator rights, and Nexus updates itself after that. See [Download](#download-windows) for the SmartScreen warning and details.

![Nexus home screen](docs/screenshot.png)

> Early development. Prices and most store data are mock data; Steam can use your real library once you link it with your own Steam Web API key. On Windows, the desktop app finds the games you have installed and starts them through their store. "Nexus" is a working name.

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
- Link a Steam account (with your own Web API key) to see your real Steam library, play time, achievements and cover art
- Settings, profile and connected accounts are saved between launches

Purchases are never processed by Nexus. In the desktop app, "Buy" opens the store's own page in a separate Nexus window, where you sign in and pay on the store's site with the store's own checkout. That window loads the store directly, cannot talk to the rest of the app, only allows secure (HTTPS) pages, and shows the site you are on in its title bar. Settings can send Buy to your browser instead, and Nexus falls back to the browser if the window cannot open. Other links can only go to the five stores (plus Steam's API key page).

Each store sells its own licence: owning a game on Steam does not unlock it on Epic. Nexus shows such a game once and keeps every copy, each with its own play time and achievements.

## Supported stores

Each store sits behind a common provider interface. Steam can use the real Steam Web API once you link an account; everything else, including all prices, comes from sample data in local JSON files.

Installed games are real: on Windows the desktop app reads each store's own install records (it never changes them) and starts games through the store, so updates, cloud saves and copy protection keep working.

| Store      | Library                            | Achievements                       | Prices | Purchase                     | Installed games (Windows)                                         |
| ---------- | ---------------------------------- | ---------------------------------- | ------ | ---------------------------- | ----------------------------------------------------------------- |
| Steam      | Real once linked, otherwise mocked | Real once linked, otherwise mocked | Mocked | Store page in a Nexus window | Found from Steam's library folders, started through Steam         |
| Epic Games | Mocked                             | Mocked                             | Mocked | Store page in a Nexus window | Found from the launcher's manifests, started through the launcher |
| itch.io    | Mocked                             | Not offered by itch.io             | Mocked | Store page in a Nexus window | Found from the itch app's database, started through the itch app  |
| Xbox       | Mocked                             | Mocked                             | Mocked | Store page in a Nexus window | Found in XboxGames folders, started through Windows               |
| GOG        | Mocked                             | Mocked                             | Mocked | Store page in a Nexus window | Found in the registry, started through GOG Galaxy (or directly)   |

Older Xbox and Microsoft Store games that are not in an XboxGames folder are not found yet. Installing always happens in the store's own app.

### Linking Steam

The Steam link has been written against Valve's documented API responses and tested with recorded examples. It has not yet been tried against a live account.

1. Get a Web API key at [steamcommunity.com/dev/apikey](https://steamcommunity.com/dev/apikey) (Valve's own page; any domain name works for the form).
2. In your Steam privacy settings, set **Game details** to Public. Steam returns nothing for private libraries.
3. In Nexus, open Settings, then Steam account. Enter the key and your profile link, custom URL name or SteamID64, then choose Link Steam.

The desktop app checks the key with Steam and stores it in the operating system's credential store (Windows Credential Manager). The key never reaches the app's interface or its saved settings, and Unlink Steam deletes it. Linking only works in the desktop app. Steam does not offer prices to other apps, so prices stay sample data.

Valve's documentation: [Steam Web API overview](https://partner.steamgames.com/doc/webapi_overview), [IPlayerService](https://partner.steamgames.com/doc/webapi/IPlayerService), [ISteamUserStats](https://partner.steamgames.com/doc/webapi/ISteamUserStats). Valve's [API terms](https://steamcommunity.com/dev/apiterms) limit use of a key to your own account and rate.

## Download (Windows)

1. Open the [latest release](https://github.com/1Astralaa/Gaming-Launcher/releases/latest) and download `Nexus_<version>_x64-setup.exe`.
2. Run it. Nexus installs for your Windows account only, so it needs no administrator rights, and adds a Start menu shortcut. If Windows' WebView2 runtime is missing (it ships with Windows 10 and 11), the installer fetches it.
3. The installer is not code-signed yet, so Windows SmartScreen may show "Windows protected your PC". Choose **More info**, then **Run anyway**. See Microsoft's page on [SmartScreen](https://learn.microsoft.com/en-us/windows/security/operating-system-security/virus-and-threat-protection/microsoft-defender-smartscreen/).

Nexus checks for a newer release each time it starts. When there is one, the side menu shows "Update available" and Settings, About Nexus installs it and restarts. Updates are signed with the project's update key, and Nexus refuses any update that key did not sign. Uninstall from Windows Settings, Apps. Your settings are kept in your Windows profile and survive updates.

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
npm run app:build  # Windows installer in src-tauri/target/release/bundle/nsis
```

Local builds cannot install updates: only release builds carry the update key.

### Releasing

Releases are built by `.github/workflows/release.yml` on GitHub's Windows runners. Every pull request also builds the installer and attaches it to the workflow run.

One-time setup, on your own PC (the private key never leaves it except into GitHub's encrypted secrets):

1. In PowerShell, run `npx.cmd @tauri-apps/cli@2 signer generate -w "$env:USERPROFILE\nexus-update.key" --ci`. It writes `nexus-update.key` (private) and `nexus-update.key.pub` (public) with no password. Keep both somewhere safe: without the private key, installed copies can't receive updates and would need reinstalling. (Use `npx.cmd`, not `npx`: PowerShell's default script policy blocks `npx.ps1`.)
2. In the GitHub repository, open Settings, Secrets and variables, Actions. Names must match exactly; GitHub can't rename an entry, so delete and re-add a wrong one.
   - **Secrets** tab, Repository secret `TAURI_SIGNING_PRIVATE_KEY`: the contents of `nexus-update.key`. Copy them with `Get-Content "$env:USERPROFILE\nexus-update.key" -Raw | Set-Clipboard`, not the file's path.
   - **Variables** tab, Repository variable `TAURI_UPDATER_PUBKEY`: the contents of `nexus-update.key.pub`, copied the same way.
   - Only if the key has a password: secret `TAURI_SIGNING_PRIVATE_KEY_PASSWORD`.

Each release:

1. Set the same new version in `package.json` and `src-tauri/Cargo.toml` (for example `0.2.0`) and merge it to `main`.
2. Create the tag: on GitHub, Releases, Draft a new release, tag `v0.2.0` (it must start with `v` and match the version), target `main`, Publish. Or from a clone: `git tag v0.2.0` then `git push origin v0.2.0`.
3. The workflow checks the tag matches the version, builds the installer, signs the update files and attaches them and `latest.json`, which installed copies read, to the release.

If the build fails, the log says why: a missing secret or variable stops it at "Check the tag, version and update key"; "Wrong password" or "failed to decode secret key" at signing means the secret doesn't match the key file. Fix the setting, then use Re-run failed jobs on that run; no new tag is needed.

See Tauri's guides on the [updater](https://v2.tauri.app/plugin/updater/) and the [Windows installer](https://v2.tauri.app/distribute/windows-installer/).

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

- **Steam**: built (see Linking Steam above).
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
9. A real Steam adapter using the Steam Web API, with real cover art (done; not yet tried with a live account)
10. Store checkout in a Nexus window (you still sign in and pay on the store's own site) (done; not yet tried on Windows)
11. One Windows installer, published on GitHub Releases, with in-app updates (done; installer not code-signed)

## License

[MIT](LICENSE)

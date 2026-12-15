# Aether

[![CI](https://github.com/1Astralaa/Gaming-Launcher/actions/workflows/ci.yml/badge.svg)](https://github.com/1Astralaa/Gaming-Launcher/actions/workflows/ci.yml)
[![Latest release](https://img.shields.io/github/v/release/1Astralaa/Gaming-Launcher)](https://github.com/1Astralaa/Gaming-Launcher/releases/latest)
[![License: MIT](https://img.shields.io/badge/license-MIT-blue.svg)](LICENSE)

A desktop game launcher that shows your games from several stores in one library.

**[Download Aether for Windows](https://github.com/1Astralaa/Gaming-Launcher/releases/latest)**: get `Aether_<version>_x64-setup.exe` from the latest release. Installing takes no administrator rights, and Aether updates itself after that. See [Download](#download-windows) for the SmartScreen warning and details.

![Aether home screen](docs/screenshot.png)

> Early development. Aether shows only real data: it starts empty, the Library fills in when you connect a store account (Steam, Epic Games, GOG, itch.io or Xbox), and the Store lists real games and prices from Steam and GOG. On Windows, the desktop app also finds the games you have installed and starts them through their store.

## Features

- Home screen with a "continue playing" hero and recently played games
- One library across your connected store accounts, with filters, sorting and achievement progress
- One card per game even when you own it on several stores; you choose which store's copy Play uses
- Finds games installed on your PC (Windows) and starts them through their store; games not on the PC get an Install button that opens the store's app
- Store with real games and prices from Steam and GOG: featured sales, search, a page per game with both stores' prices and a Buy button for each, and a cart. Epic Games, itch.io and Xbox get a button that opens their own search
- Profile page with stats and an achievement showcase from your connected accounts
- Dark, Midnight and Light themes with five accent colours
- Trailer volume, mute and autoplay settings
- Options to turn off hover animations and reduce motion (or follow the system setting)
- Keyboard use throughout: a skip link, arrow keys in the side menu and button rows, visible focus, and focus moved to the page title after navigating
- Text and controls meet WCAG AA contrast in every theme and accent, checked by an automated test
- Store accounts in Settings: pick a store and connect it. Steam links with your own Web API key and brings in your real library, play time, achievements and cover art
- Settings and profile are saved between launches; store sign-ins are kept in Windows Credential Manager

Purchases are never processed by Aether. In the desktop app, "Buy" opens the store's own page in a separate Aether window, where you sign in and pay on the store's site with the store's own checkout. That window loads the store directly, cannot talk to the rest of the app, only allows secure (HTTPS) pages, and shows the site you are on in its title bar. The same window opens the store's own search for Epic Games, itch.io and Xbox. Settings can send Buy to your browser instead, and Aether falls back to the browser if the window cannot open. Other links can only go to the five stores (plus Steam's API key page).

Each store sells its own licence: owning a game on Steam does not unlock it on Epic. Aether shows such a game once and keeps every copy, each with its own play time and achievements.

## Supported stores

Each store sits behind a common provider interface. A store shows nothing until you connect it; there is no sample data. The Store's games and prices are read from Steam's store API and GOG's catalog API, the same public listings their own websites use, priced in your country's currency (from the system language). Neither API is formally documented for other apps, so a store change can break the Store until Aether is updated.

Installed games are real: on Windows the desktop app reads each store's own install records (it never changes them) and starts games through the store, so updates, cloud saves and copy protection keep working.

| Store      | Library and play time | Achievements           | Games and prices in the Store | Installed games (Windows)                                         |
| ---------- | --------------------- | ---------------------- | ----------------------------- | ----------------------------------------------------------------- |
| Steam      | Real once linked      | Real once linked       | Real (Steam store API)        | Found from Steam's library folders, started through Steam         |
| Epic Games | Games and play time   | Not read yet           | Search opens Epic's own site  | Found from the launcher's manifests, started through the launcher |
| itch.io    | Games once connected  | Not offered by itch.io | Search opens itch.io's site   | Found from the itch app's database, started through the itch app  |
| Xbox       | PC games you played   | Counts once connected  | Search opens xbox.com         | Found in XboxGames folders, started through Windows               |
| GOG        | Games once connected  | Not read yet           | Real (GOG catalog API)        | Found in the registry, started through GOG Galaxy (or directly)   |

GOG, itch.io and Xbox do not give other apps your play time, so those games show none. Xbox lists the PC games you have played (with achievement counts, last played and Game Pass), not every game you could play. Only Steam gives Aether the list of achievements; for the others Aether says it cannot show the list yet.

Older Xbox and Microsoft Store games that are not in an XboxGames folder are not found yet. Installing always happens in the store's own app.

### Linking Steam

The Steam link has been written against Valve's documented API responses and tested with recorded examples. It has not yet been tried against a live account.

1. Get a Web API key at [steamcommunity.com/dev/apikey](https://steamcommunity.com/dev/apikey) (Valve's own page; any domain name works for the form).
2. In your Steam privacy settings, set **Game details** to Public. Steam returns nothing for private libraries.
3. In Aether, open Settings, Store accounts, and choose Steam. Enter the key and your profile link, custom URL name or SteamID64, then choose Link Steam.

The desktop app checks the key with Steam and stores it in the operating system's credential store (Windows Credential Manager). The key never reaches the app's interface or its saved settings, and Unlink Steam deletes it. Linking only works in the desktop app.

Valve's documentation: [Steam Web API overview](https://partner.steamgames.com/doc/webapi_overview), [IPlayerService](https://partner.steamgames.com/doc/webapi/IPlayerService), [ISteamUserStats](https://partner.steamgames.com/doc/webapi/ISteamUserStats). Valve's [API terms](https://steamcommunity.com/dev/apiterms) limit use of a key to your own account and rate.

### Connecting GOG

GOG has no public API for other apps. Aether uses the same sign-in that GOG Galaxy and open-source launchers such as [Heroic](https://github.com/Heroic-Games-Launcher/HeroicGamesLauncher) and [Lutris](https://github.com/lutris/lutris) use; the community documents it at [gogapidocs.readthedocs.io](https://gogapidocs.readthedocs.io/en/latest/auth.html). GOG could change or block it without notice.

1. In Aether, open Settings, Store accounts, choose GOG, then Sign in with GOG.
2. A window shows GOG's own sign-in page. Sign in there; Aether never sees your password.
3. The window closes and your GOG games appear in the Library.

Aether keeps only GOG's sign-in token, in Windows Credential Manager. Disconnect GOG deletes it.

### Connecting Epic Games

Epic has no public API for other apps either. Aether uses the Epic Games Launcher's own sign-in, the method the open-source launchers [Legendary](https://github.com/derrod/legendary) and [Heroic](https://github.com/Heroic-Games-Launcher/HeroicGamesLauncher) use. Epic could change or block it without notice.

1. In Aether, open Settings, Store accounts, choose Epic Games, then Sign in with Epic Games.
2. Sign in on Epic's own page in the window that opens. At the end Epic shows a one-time code; Aether reads it and closes the window.

Aether keeps only Epic's sign-in token, in Windows Credential Manager. Disconnect Epic Games deletes it.

### Connecting Xbox (and PC Game Pass)

Xbox uses Microsoft's documented [device code sign-in](https://learn.microsoft.com/en-us/entra/identity-platform/v2-oauth2-device-code): Aether shows a short code and opens Microsoft's page, where you sign in and enter it.

Microsoft only lets registered apps do this, so a Aether build needs the project's app registration (a public id, not a secret). Until the project owner sets it up, Settings says Xbox sign-in is not set up in this build. One-time setup for the owner:

1. Sign in to the [Microsoft Entra admin center](https://entra.microsoft.com) with a Microsoft account and open App registrations, New registration ([Microsoft's guide](https://learn.microsoft.com/en-us/entra/identity-platform/quickstart-register-app)).
2. Name it Aether and choose **Personal Microsoft accounts only**. Leave the redirect URI empty and register.
3. Under Authentication, set **Allow public client flows** to Yes and save.
4. Copy the **Application (client) ID** from Overview.
5. On GitHub, open the repository's Settings, Secrets and variables, Actions, Variables, and add a variable `NEXUS_XBOX_CLIENT_ID` with that id. Release builds then include it. For a local build, set the same environment variable before `npm run app:dev`.

Aether keeps only Microsoft's sign-in token, in Windows Credential Manager. Disconnect Xbox deletes it.

### Connecting itch.io

itch.io has an [official API](https://itch.io/docs/api/serverside) that lists the games you own.

1. Create an API key on itch.io at [Settings, API keys](https://itch.io/user/settings/api-keys).
2. In Aether, open Settings, Store accounts, choose itch.io, paste the key and choose Connect itch.io.

The key is checked with itch.io and kept in Windows Credential Manager, like the Steam key. Only games are listed (not books, tools or soundtracks).

## Download (Windows)

1. Open the [latest release](https://github.com/1Astralaa/Gaming-Launcher/releases/latest) and download `Aether_<version>_x64-setup.exe`.
2. Run it. Aether installs for your Windows account only, so it needs no administrator rights, and adds a Start menu shortcut. If Windows' WebView2 runtime is missing (it ships with Windows 10 and 11), the installer fetches it.
3. The installer is not code-signed yet, so Windows SmartScreen may show "Windows protected your PC". Choose **More info**, then **Run anyway**. See Microsoft's page on [SmartScreen](https://learn.microsoft.com/en-us/windows/security/operating-system-security/virus-and-threat-protection/microsoft-defender-smartscreen/).

Aether checks for a newer release each time it starts. When there is one, the side menu shows "Update available" and Settings, About Aether installs it and restarts. Updates are signed with the project's update key, and Aether refuses any update that key did not sign. Uninstall from Windows Settings, Apps. Your settings are kept in your Windows profile and survive updates.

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
  data/         shared types, store providers, Steam and GOG catalog
  platform/     links out, avatar images, bridges to the desktop shell (installed games, Steam, store catalogs)
  screens/      one folder per screen
  state/        app state: settings, profile, cart
  styles/       design tokens, global styles, contrast test
  test/         test setup, helpers and fixture store data (tests only)
src-tauri/      native shell (Rust): window, permissions, installed-game detection (src/games), Steam (src/steam), store catalogs (src/storefront), icons
docs/           screenshot and icon source
```

## Adding a store provider

Every store sits behind the `StoreProvider` interface in `src/data/providers/StoreProvider.ts`:

| Method                       | Returns                                                                       |
| ---------------------------- | ----------------------------------------------------------------------------- |
| `getAccount`                 | Whether an account is linked, its name and membership (for example Game Pass) |
| `disconnect`                 | Forgets the saved sign-in                                                     |
| `getLibrary`                 | Owned games with play time and achievement counts                             |
| `getAchievements(productId)` | Achievements for one game                                                     |

Signing in differs per store, so each store has its own form in Settings (`src/screens/Settings`) that links the account through the desktop shell. Store pages that Buy opens are in `PURCHASE_TARGETS` (`src/data/providers/registry.ts`).

To add a store, or connect one that cannot be connected yet:

1. Write a class that implements `StoreProvider`. Set `capabilities` to what the store really supports.
2. Return it from `createProviders` in `src/data/providers/registry.ts`.
3. For a new store, add its id to `STORE_IDS` (`src/data/types.ts`), `STORE_META` (`src/data/stores.ts`) and `PURCHASE_TARGETS`.
4. Add tests next to the provider. `SteamProvider.test.ts` is a good template.

Games are matched across stores by `canonicalId`, a slug of the title such as `ember-atlas`, which is how one card per game and price comparison work. A game whose title differs between stores (an edition name, say) is not matched.

### Candidate real adapters

- **Steam**: built (see Linking Steam above).
- **GOG, itch.io**: built (owned games only; see above). Not yet tried against live accounts.
- **Epic Games, Xbox**: built (Epic: games and play time, unofficial sign-in; Xbox: played PC games with achievement counts, needs the app registration above). Not yet tried against live accounts.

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
10. Store checkout in a Aether window (you still sign in and pay on the store's own site) (done; not yet tried on Windows)
11. One Windows installer, published on GitHub Releases, with in-app updates (done; installer not code-signed)
12. No sample data: the app starts empty, the Store shows real Steam and GOG games and prices, and Settings has one Store accounts card with a store picker (done)
13. Connect GOG (its own sign-in page) and itch.io (API key) (done; not yet tried with live accounts)
14. Connect Epic Games (its own sign-in page) and Xbox (Microsoft sign-in with a code) (done; not yet tried with live accounts)

## License

[MIT](LICENSE)

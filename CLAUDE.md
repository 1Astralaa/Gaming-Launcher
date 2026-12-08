# Nexus

Desktop game launcher (placeholder name) that brings games from Steam, Epic, itch.io, Xbox and GOG into one app.
Tauri 2 shell (Rust) with a React + TypeScript + Vite frontend. The visual spec is the HTML prototype supplied by the product owner.

## Commands

| Task                      | Command                                                                                   |
| ------------------------- | ----------------------------------------------------------------------------------------- |
| Install                   | `npm install` (Rust toolchain and Tauri system libraries also needed for the desktop app) |
| Run in browser (UI only)  | `npm run dev` then open http://localhost:1420                                             |
| Run desktop app           | `npm run app:dev`                                                                         |
| Build frontend            | `npm run build`                                                                           |
| Build installers          | `npm run app:build`                                                                       |
| Type check                | `npm run typecheck`                                                                       |
| Lint (ESLint + Stylelint) | `npm run lint`                                                                            |
| Format                    | `npm run format` / `npm run format:check`                                                 |
| Test (Vitest)             | `npm test`                                                                                |
| All checks                | `npm run check`                                                                           |
| Rust checks               | `cd src-tauri && cargo fmt --check && cargo clippy --all-targets -- -D warnings`          |

## Structure

```
src/
  app/            App, router (HashRouter), AppShell layout, routes.ts (menu entries)
  components/     Shared components, one folder each (Sidebar, PageHeader, icons, Placeholder)
  screens/        One folder per screen: Home, Store, Library, Settings, Profile
  styles/         tokens.css (all design tokens), global.css (base + hover-lift rules)
  test/           Vitest setup
src-tauri/        Rust shell: window config, capabilities, icons
docs/             Screenshot and app icon source
```

## Conventions

- Components: function components, named exports, `PascalCase.tsx` with a sibling `PascalCase.module.css`.
- CSS module class names are camelCase. Import as `styles`.
- Colours exist only in `src/styles/tokens.css`. Stylelint (`color-no-hex`, no `rgb()`) and ESLint (`no-restricted-syntax`) reject colours anywhere else.
- Theme, accent and hover setting are attributes on `<html>`: `data-theme`, `data-accent`, `data-hover="off"`. Components never branch on theme in JS.
- Use real `<button>` and `<a>`/`NavLink`; icon-only buttons need `aria-label`. Icons are decorative (`aria-hidden`) unless labelled.
- Hover lift applies automatically to `button` and `a` inside `<main>`; add class `lift` to opt in elsewhere.
- Side menu entries live in `src/app/routes.ts`. The highlight position is `--nav-index` times item height plus gap.
- No `any` without a comment explaining why.
- Adding a store provider: defined in Stage 2 (see README once written).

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

## Limitations and rules

- No real payment handling. "Buy" must open the store's own page or client.
- Store data is mocked (from Stage 2). Do not claim a store integration works unless it calls a real API.
- Screens other than the shell are placeholders until their stage lands.
- Profile data ("Kestrel") is hard-coded until the settings store exists (Stage 2).

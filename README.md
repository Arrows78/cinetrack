<div align="center">

# 🎬 CineTrack

**A local-first application for discovering, organising, and tracking films and TV series.**

[![Tauri](https://img.shields.io/badge/Tauri-2-24C8DB?logo=tauri&logoColor=white)](https://tauri.app/)
[![React](https://img.shields.io/badge/React-19-61DAFB?logo=react&logoColor=black)](https://react.dev/)
[![TypeScript](https://img.shields.io/badge/TypeScript-6-3178C6?logo=typescript&logoColor=white)](https://www.typescriptlang.org/)
[![pnpm](https://img.shields.io/badge/pnpm-10-F69220?logo=pnpm&logoColor=white)](https://pnpm.io/)
[![License: MIT](https://img.shields.io/badge/License-MIT-yellow.svg)](LICENSE)

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/screenshots/home-dark.png">
  <source media="(prefers-color-scheme: light)" srcset="docs/screenshots/home-light.png">
  <img src="docs/screenshots/home-light.png" alt="CineTrack's home dashboard" width="820">
</picture>

</div>

CineTrack is a local-first application built with **Tauri**, **React**, **TypeScript**, and **SQLite**, with desktop releases and an iOS target under active launch preparation. It uses the [TMDB](https://www.themoviedb.org/) catalogue to explore films and TV series while keeping your library, viewing progress, and activity history on your device.

> [!NOTE]
> The interface is available in English and French, with the internationalisation architecture in place for adding more languages.

## ✨ Features

The highlights below; the exhaustive list lives in [`docs/features.md`](docs/features.md).

### Discover

- **Browse** popular, top-rated, airing, and upcoming films and series.
- **Watch Tonight** — one large pick with lower-key alternates, filterable to your own streaming services.
- **Unified search** across films and series, with filters and reusable saved filters.
- **Rich detail pages** — cast, trailers, recommendations, streaming availability by region, franchise progress.
- **Personalised rails** from the directors and actors you watch most.
- **Not interested** — dismiss any suggestion, restorable from Settings.

### Organise

- **Library** with planned, watching, paused, completed, and dropped statuses that follow what you watch.
- **Custom and smart lists** — smart lists are rule-based and evaluated live.
- **Ratings, tags, and favourites** on every title.
- **Activity timeline** with undo.
- **Multiple profiles**, each with its own library and history, with optional PIN.
- **TV Time import** and **JSON backup and restore**, optionally to a synced folder.

### Track TV series

- **Episode, season, and series** watched toggles, with a per-watch note.
- **Progress** per season and overall, including an "Up to date" state and time left to catch up.
- **Catch-up prompts** when you mark a later episode, plus spoiler protection.
- **Release calendar** with countdowns, and streaming-availability alerts.

### Personalise

- **Themes** (light, dark, system), accent colours, compact mode, and reduced motion.
- **Command palette** (with a global desktop shortcut) to search, log a watch, or add to your library.
- **Statistics** — yearly Wrapped, monthly recap, heatmap, rewatch analytics, milestones, shareable cards.
- **Optional sign-in and sync** — Clerk accounts with Supabase-backed multi-device sync; the app works fully offline without it.
- **Customisable** keyboard shortcuts, notification toggles, and streaming services.
- **Guided tour** on first launch.

## 🧱 Technology stack

| Area                   | Technologies                                                           |
| ---------------------- | ---------------------------------------------------------------------- |
| Desktop application    | Tauri 2, Rust                                                          |
| Frontend               | React 19, TypeScript 6, Vite 8                                         |
| Styling and components | Tailwind CSS 4, Radix UI, local components inspired by shadcn/ui       |
| Routing                | TanStack Router                                                        |
| Remote data            | TanStack Query, TMDB API                                               |
| Optional sign-in       | Clerk (email code, OAuth); Supabase Postgres as the sync backend       |
| Desktop persistence    | SQLite via Rust (`sqlx`) behind Tauri commands, Stronghold for secrets |
| UI state               | Zustand                                                                |
| Validation             | Zod                                                                    |
| Internationalisation   | i18next, react-i18next (English, French)                               |
| Animation and icons    | Framer Motion, Lucide React                                            |
| Testing                | Vitest, Testing Library, `cargo test`, Playwright visual regression    |

## 🏗️ Architecture

The remote catalogue and personal data are deliberately kept separate:

```mermaid
flowchart LR
    UI[React UI] --> Q[TanStack Query]
    Q --> MP[MediaProvider]
    MP --> TMDB[TMDB API]

    UI --> LR[Local repositories]
    LR --> IPC[Tauri invoke]
    IPC --> CMD[Rust commands]
    CMD --> SVC[Services and repositories]
    SVC --> DB[(SQLite app.db)]
```

- `MediaProvider` abstracts catalogue access, so TMDB can be replaced without coupling the interface to its API.
- Local repositories (one per domain) are thin `invoke()` wrappers. Each Rust domain is a vertical slice in `src-tauri/src/<domain>/`: `commands.rs` is the Tauri adapter, `service.rs` owns orchestration, and `repository.rs`/`queries.rs` own the SQL, transactions, and cascades. `src-tauri/src/commands/mod.rs` is only the IPC registry.
- SQLite is reachable only from inside the Tauri webview. Outside it (`pnpm dev` alone, or a browser tab on port `1420`) the UI still renders for layout work, but local reads and writes fail silently and a banner says so ([`browser-preview-banner.tsx`](src/components/desktop/browser-preview-banner.tsx)). Use `pnpm tauri dev` whenever you need real data.

Further reading: [`docs/architecture.md`](docs/architecture.md) (request-to-database walkthrough, error contract, adding a domain), [`docs/design-system.md`](docs/design-system.md), [`docs/ci.md`](docs/ci.md) (CI gates, bundle budgets), [`docs/auth.md`](docs/auth.md) (Clerk and Supabase setup).

## 📦 Prerequisites

- [Node.js](https://nodejs.org/) 22 or later, and Corepack;
- [pnpm](https://pnpm.io/) — the project pins `pnpm@10.6.5` (Corepack picks it up);
- the [Rust](https://www.rust-lang.org/tools/install) toolchain;
- the [Tauri system prerequisites](https://v2.tauri.app/start/prerequisites/) for your platform;
- a TMDB account and an **API Read Access Token**.

## 🚀 Installation

```bash
git clone https://github.com/Arrows78/cinetrack.git
cd cinetrack
corepack enable
pnpm install
cp .env.example .env   # then set VITE_TMDB_API_TOKEN to your TMDB Read Access Token
pnpm tauri dev
```

`pnpm tauri dev` starts the Vite server on port `1420`, initialises the SQLite database, and opens the Tauri window.

> **Security note:** `VITE_TMDB_API_TOKEN` is only read in development (`pnpm dev`, `pnpm tauri dev`). Production builds leave it out of the bundle; distributed builds use the in-app token vault (Settings → TMDB), whose token is handed once to the Rust side.

**Optional sign-in and sync.** CineTrack works fully offline with `VITE_AUTH_REQUIRED=false` (the default). To enable it, set `VITE_CLERK_PUBLISHABLE_KEY`, `VITE_SUPABASE_URL`, and `VITE_SUPABASE_PUBLISHABLE_KEY` in `.env` (publishable keys only, never a secret or service-role key) and add the `cinetrack://auth/callback` and `http://127.0.0.1:7420/auth/callback` redirect URLs in the Clerk dashboard. See [`docs/auth.md`](docs/auth.md) and [`docs/cloud-sync-community.md`](docs/cloud-sync-community.md).

## 🛠️ Scripts

Day to day: `pnpm tauri dev` to run the app, `pnpm test` for the frontend tests, `pnpm cargo:test` for the Rust ones, and `pnpm validate` before submitting a change.

<details>
<summary>All scripts</summary>

| Command                                       | Description                                                                                                                      |
| --------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------- |
| `pnpm tauri dev`                              | Starts the desktop application in development mode.                                                                              |
| `pnpm tauri build`                            | Creates desktop bundles in `src-tauri/target/release/bundle/`.                                                                   |
| `pnpm dev`                                    | Starts the Vite development server alone (no SQLite).                                                                            |
| `pnpm build`                                  | Checks TypeScript types and creates the frontend production build.                                                               |
| `pnpm preview`                                | Serves the Vite production build locally.                                                                                        |
| `pnpm lint` / `lint:fix`                      | Analyses the project with ESLint, optionally applying fixes.                                                                     |
| `pnpm format` / `format:check`                | Formats files with Prettier, or checks formatting (what CI runs).                                                                |
| `pnpm typecheck`                              | Checks TypeScript types without emitting output.                                                                                 |
| `pnpm test`                                   | Runs the Vitest test suite (`test:watch` for watch mode).                                                                        |
| `pnpm test:coverage`                          | Runs the test suite with a coverage report.                                                                                      |
| `pnpm coverage:changed`                       | Runs coverage scoped to the files changed against the base branch.                                                               |
| `pnpm test:visual`                            | Runs the Playwright visual-regression suite (`test:visual:update` refreshes the baselines).                                      |
| `pnpm cargo:check`                            | Runs `cargo check` on the Rust side.                                                                                             |
| `pnpm cargo:clippy`                           | Runs `cargo clippy --all-targets -- -D warnings` (`cargo:clippy:fix` applies fixes).                                             |
| `pnpm cargo:format` / `cargo:format:check`    | Formats the Rust side with `rustfmt`, or checks it (what CI runs).                                                               |
| `pnpm cargo:test`                             | Runs `cargo test` on the Rust side.                                                                                              |
| `pnpm cargo:coverage`                         | Runs `cargo llvm-cov --branch` (needs a `nightly` toolchain — see `CLAUDE.md`; not run in CI).                                   |
| `pnpm contract:check`                         | Checks generated Tauri command names, opaque-DTO field names and command signatures (`contract:generate` regenerates them).      |
| `pnpm contract:check-ts-bindings`             | Regenerates the `ts-rs` DTO bindings and fails on drift (`contract:generate-ts-bindings` writes them).                           |
| `pnpm architecture:check`                     | Enforces each feature's public surface — see `docs/architecture.md`.                                                             |
| `pnpm version:check`                          | Ensures frontend, Cargo and Tauri manifest versions stay aligned.                                                                |
| `pnpm bundle:check`                           | Enforces the frontend `dist/` and JavaScript chunk size budgets.                                                                 |
| `pnpm validate:frontend`                      | Runs `contract:check`, `version:check`, `architecture:check`, `lint`, `format:check`, `typecheck`, `test:coverage`, and `build`. |
| `pnpm validate:backend`                       | Runs `cargo:check`, `cargo:clippy`, `cargo:format:check`, `cargo:test`, and `contract:check-ts-bindings`.                        |
| `pnpm validate`                               | Runs `validate:frontend` then `validate:backend` — the full chain.                                                               |
| `pnpm perf:database`                          | Opt-in 1k/10k/50k scale benchmark (`perf:library-indexes`, `perf:library-reads` are siblings) — see `docs/performance.md`.       |
| `pnpm ios:init` / `ios:dev` / `ios:build:sim` | Initialises the iOS project, runs it on a simulator/device (`ios:dev:open` opens Xcode), or builds an unsigned simulator bundle. |

</details>

iOS setup, free-device provisioning limits, App Store/TestFlight gates, and the real-device QA checklist are in [`docs/mobile-release.md`](docs/mobile-release.md).

## 📂 Project structure

<details>
<summary>Directory tree</summary>

```text
cinetrack/
├── src/
│   ├── app/                    # Application setup, router, and QueryClient
│   ├── components/             # Presentational UI: layout, media, ui/, states/, settings, stats, desktop, library
│   ├── db/                     # Canonical migration schema + the real-SQLite harness used by migration tests (production reads/writes go through src-tauri)
│   ├── features/               # One folder per domain: repository/service plus the hooks that use it
│   │   ├── auth/               #   Clerk session, OAuth, email code
│   │   ├── availability/       #   Streaming-availability alerts and background monitor
│   │   ├── backup/             #   Portable JSON export/import, automatic backups
│   │   ├── calendar/           #   Release and episode calendar
│   │   ├── community/          #   Social repository/types (backend only, no UI yet)
│   │   ├── custom-lists/       #   User-curated lists
│   │   ├── desktop/            #   Tray/deep-link wiring, updater, notifications, diagnostics, TMDB token vault
│   │   ├── history/            #   Local activity timeline
│   │   ├── library/            #   Unified watch status, ratings, tags
│   │   ├── media/              #   TMDB client + MediaProvider, search/discovery hooks, image cache
│   │   ├── onboarding/         #   First-launch flow and guided tour
│   │   ├── preferences/        #   Theme, language, region, and other user settings
│   │   ├── profiles/           #   Local profiles, avatar/colour, PIN lock
│   │   ├── progress/           #   Movie/episode watched state and series progress
│   │   ├── recommendations/    #   Rails built from your own library
│   │   ├── saved-filters/      #   Reusable, named Library/Search filter views
│   │   ├── smart-lists/        #   Rule-based, live-evaluated lists
│   │   ├── stats/              #   Viewing statistics, insights, and yearly wrap-up
│   │   ├── sync/               #   Multi-device sync engine and status
│   │   ├── tracking/           #   Release/availability tracking views
│   │   ├── tvtime/             #   One-time bulk import from a TV Time export
│   │   └── watch-tonight/      #   Random pick service
│   ├── hooks/                  # Generic, repository-free hooks (debounce, confetti)
│   ├── i18n/                   # Internationalisation setup and translations
│   ├── pages/                  # Route components composed from feature hooks
│   ├── shared/                 # Configuration, constants, and utilities
│   ├── store/                  # Lightweight global state with Zustand
│   ├── styles/                 # Global styles and themes
│   └── types/                  # Domain models
├── src-tauri/
│   ├── capabilities/           # Tauri permissions
│   ├── src/
│   │   ├── <domain>/           # One vertical slice per domain (library, progress, stats, backup, availability, history, preferences, profiles, recommendations, sync, auth, lists/, integrations/): commands.rs, service.rs, repository.rs/queries.rs
│   │   ├── commands/           # IPC registry: re-exports every domain's commands, plus boot.rs and updater.rs
│   │   ├── database/           # Connection pool setup and the SQL schema migrations
│   │   ├── diagnostics.rs      # Diagnostic log and support report
│   │   ├── error.rs            # ApiError, the structured error every command returns
│   │   ├── models.rs           # Shared types (MediaType, ...) used across commands
│   │   ├── tray.rs             # System tray icon and menu
│   │   ├── lib.rs              # Plugin registration, command registration, app bootstrap
│   │   └── main.rs
│   ├── Cargo.toml              # Rust dependencies
│   └── tauri.conf.json         # Desktop configuration and bundle settings
├── docs/                       # Architecture, design system, CI, auth, features, roadmap, ...
├── .env.example
├── package.json
└── README.md
```

</details>

## 💾 Local persistence

CineTrack does not require a user account or an application server to save personal data. The SQLite schema is defined by the numbered SQL files in `src-tauri/src/database/migrations/` and includes:

- `profiles`, `preferences`;
- `library_items`, `viewing_events`, `seen_movies`, `episode_progress`, `tracked_series`;
- `custom_lists`, `custom_list_items`, `smart_lists`, `saved_filters`;
- `availability_alerts`, `availability_snapshots`;
- `activity_log`, `dismissed_recommendations`;
- `sync_outbox`, `sync_metadata`, `sync_entity_state`, `sync_control` (bookkeeping for the optional sync engine).

Every table other than `preferences` (keyed by `key`) and `availability_snapshots` (keyed by `(media_id, media_type, region)`) uses a single `uuid TEXT PRIMARY KEY` — a UUIDv7 generated in Rust — plus `created_at`/`updated_at`. See [`docs/database-schema.md`](docs/database-schema.md) for the table-by-table reference and ERD.

Catalogue data, posters, and metadata are loaded from TMDB, so they need an internet connection and a valid API token.

## 🗺️ Roadmap

CineTrack aims to become a **private, local-first home for movie and TV tracking**: accurate enough to be the source of truth for your viewing history, useful enough to open every day, and portable enough that your data is never locked in. The full plan — themes and P1/P2/P3 checklists — is in [`docs/roadmap.md`](docs/roadmap.md).

Next up (P1):

- watch-date backfilling and editing past watches;
- a provider-aware availability alert editor;
- richer recommendation feedback and Watch Tonight reasons;
- Letterboxd, Trakt, and IMDb imports, plus CSV exports.

## 🙌 Contributing

Issues and pull requests are welcome, whether you are fixing a bug, improving the documentation, or proposing a feature. Before submitting a change, run:

```bash
pnpm validate
```

This chains contract and architecture checks, lint, formatting, typecheck, coverage, build, and the Rust `cargo check`/`clippy`/`fmt:check`/`test`/contract checks — the same checks CI runs. Functional E2E coverage is not included yet; the Playwright suite is visual-only by design.

## 🎞️ TMDB attribution

CineTrack uses data and images provided by TMDB.

> This product uses the TMDB API but is not endorsed or certified by TMDB.

Review the [TMDB documentation](https://developer.themoviedb.org/docs/getting-started) and [attribution requirements](https://developer.themoviedb.org/docs/faq) before publicly distributing or commercially using the application.

## 📄 License

MIT — see [LICENSE](LICENSE).

# CineTrack architecture

This document is the detailed, code-grounded companion to the architecture summary in `CLAUDE.md`. Read `docs/design-system.md` for UI/token rules and `docs/auth.md` for Clerk identity + Third-Party Auth — this document covers how data flows through the app and how a domain is structured end to end.

## Two data worlds, kept separate

CineTrack has exactly one network dependency (TMDB) and one persistence layer (SQLite), and the two are never mixed:

```mermaid
flowchart LR
    UI[React UI] --> Q[TanStack Query]
    Q --> MP[MediaProvider]
    MP --> TMDB[TMDB API]

    UI --> LR[Local repositories]
    LR --> IPC[Tauri invoke]
    IPC --> CMD[Rust commands]
    CMD --> SVC[Application service]
    SVC --> REPO[Repository / queries]
    REPO --> DB[(SQLite app.db)]
```

- **Catalogue data** (titles, images, cast, availability) comes from TMDB through `MediaProvider` (`src/features/media/media-provider.ts`, implemented by `tmdb-media-provider.ts`), fetched with TanStack Query. Nothing else in the app talks to the network. The TMDB bearer token lives in the Stronghold vault (`token-vault.ts`); `src/features/media/api/client.ts` hands it once to the Rust side with `set_tmdb_token` (managed state `TmdbToken`, never persisted or returned to the webview) and `tmdb_request(path, params)` authenticates with it, so the token does not cross IPC on every call. `tmdb_request` accepts a `path` only if it matches `^/[A-Za-z0-9/_-]+$` with no empty segment (`is_valid_tmdb_path`); `VITE_TMDB_API_TOKEN` is read in development only (`src/shared/config/env.ts`), and a production bundle contains no part of it.
- **Personal data** (library, progress, history, profiles, preferences, custom lists, availability alerts) lives in local SQLite (`sqlite:app.db`), reachable only from inside the Tauri webview — a plain browser tab has no IPC bridge, even pointed at the same dev server.

Outside the Tauri window (`pnpm dev` alone, or a browser tab), the UI still renders — no hook uses React Query's suspense mode — but every SQLite read/write fails silently; `browser-preview-banner.tsx` flags this. That failure mode is intentional, not a bug to chase.

## The feature shape

Frontend domains live under `src/features/<domain>/`. Core backend domains that own substantial business or persistence logic live as crate-root vertical slices under `src-tauri/src/<domain>/`; `src-tauri/src/commands/mod.rs` remains the Tauri IPC registry. Reading the Library flow bottom-up:

### 1. Rust domain slice — `src-tauri/src/library/`

`commands.rs` is a thin `#[tauri::command]` adapter. `service.rs` resolves the active profile and orchestrates the use case, while `repository.rs` and `queries.rs` own SQL, transactions, cascades, and persistence details:

```rust
#[tauri::command]
pub async fn save_library_item(
    media: MediaSummaryInput,
    patch: Option<LibraryPatch>,
    pool: State<'_, SqlitePool>,
) -> Result<LibraryItem, ApiError> {
    timed("save_library_item", async {
        LibraryService::new(pool.inner()).save(media, patch).await
    })
    .await
}
```

`current_profile_id(pool)` (`src-tauri/src/database/mod.rs`) resolves which local profile a read/write applies to by reading the `activeProfileId` preference, defaulting to `DEFAULT_PROFILE_ID` (`"default"`); the crate-root services call it rather than duplicating profile selection in each Tauri adapter. Multi-table mutations keep their transaction in the persistence boundary (see `src-tauri/src/library/repository.rs`, `src-tauri/src/progress/repository.rs`, `src-tauri/src/backup/{export,import}.rs`, and `src-tauri/src/integrations/tvtime/importer.rs`) so a failure partway through cannot leave orphaned rows. `library/repository.rs::upsert_impl` also shows the idempotent-mutation pattern from `CLAUDE.md`: it appends a history entry only when an item is first created, never on a plain status/rating update — and it reads the current row inside a `BEGIN IMMEDIATE` transaction (so does `remove_impl`), because a read taken before the transaction lets two concurrent calls each log an add/remove or write back each other's stale fields (`library/concurrency_tests.rs`).

Every command returns `Result<T, ApiError>` (`src-tauri/src/error.rs`), a small serializable struct:

```rust
#[derive(Debug, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct ApiError {
    pub message: String,
    pub status: Option<u16>,
}
```

`status` mirrors an HTTP status code (`ApiError::not_found`, `::conflict`, `::bad_request`, `::internal`) so the same shape could back a real HTTP API later without changing any frontend caller.

**Local timing, no remote telemetry.** Every command's body is wrapped in `src-tauri/src/diagnostics.rs`'s `timed("command_name", async { ... }).await`, which logs `layer=backend command=<name> duration=<ms>ms` (or `slow_command=` at warn level past a threshold, `status=error` appended on failure) to the same `logs/cinetrack.log` file the frontend's own `invokeCommand()` writes to (see `src/shared/lib/invoke.ts`), which logs the same shape tagged `layer=frontend` instead — the two interleave by timestamp when read together, and Settings' diagnostics view (raw tail + a structured `export_diagnostics_summary` aggregate) shows both without knowing which side produced which line. The `layer=` tag exists because the frontend's line measures the full round trip (IPC serialization + the entire Rust command/service/SQL chain) while the backend's line measures only this function's own execution — two different measurements that, before this tag existed, both wrote the identical `command=<name> duration=<ms>ms` shape and so silently averaged together under one bucket per command name in `export_diagnostics_summary`'s aggregate; `summarize` groups by `(layer, command)`, not `command` alone, and a pre-existing log line with no `layer=` marker at all still summarizes under its own `unknown` bucket rather than being dropped or merged in. `timed` reads a process-wide `OnceLock<PathBuf>` set once from `.setup()` rather than taking an `AppHandle` parameter — every command-level test in this crate (`tauri::test::mock_app()`-based) calls its command directly by name, so threading a parameter through every signature would have meant updating all of them; the static stays unset under `cargo test`, making logging a silent no-op there instead. This is intentionally not a distributed trace ID: Tauri's IPC has no generic channel to thread one through every command without a much bigger change, so layer + command name + roughly-simultaneous timestamps are the practical correlation between the frontend and backend's log lines.

**What's generated vs. hand-written across the IPC boundary.** IPC result DTOs and enums that have a 1:1 TypeScript mirror derive `ts_rs::TS` with `#[ts(export)]`. `cargo test` (via `pnpm contract:generate-ts-bindings`) writes their real TypeScript shape into `src/generated/dto/`, which `src/types/media.ts` re-exports. `pnpm contract:check-ts-bindings` (part of `pnpm validate:backend`, and of the Linux Rust CI job) regenerates those files and fails if `src/generated/dto` drifts from what the Rust types currently produce — so a renamed field, a changed enum variant, or a nested `Option<T>`/`Vec<T>` no longer matching across the boundary is a build failure, not a review finding. `TS_RS_EXPORT_DIR` and `TS_RS_LARGE_INT=number` live in the repo-root `.cargo/config.toml` (see that file's comment for why it isn't under `src-tauri/`). Two DTOs are deliberately _not_ generated: `SmartList.rules` and `SavedFilter.filters` are opaque `serde_json::Value` in Rust (nothing in Rust inspects their fields) while their TS mirrors are intentionally more precise — `scripts/check-contract-drift.mjs` still compares field-_name_ sets for those two. `profiles::models::UserProfile` is also kept hand-written in `src/types/media.ts`: it shares a frontend name with the nested preferences profile (`src/generated/dto/UserProfile.ts`) and the hand-written type is a loose superset covering both. Catalogue types (`Movie`, `Series`, `MediaSummary`, …) never cross IPC from Rust; they stay hand-written. `pnpm contract:check` (part of `pnpm validate:frontend`) still runs three other checks. `scripts/generate-tauri-command-names.mjs --check` diffs `src/generated/tauri-command-names.ts` against `tauri::generate_handler![...]` in `src-tauri/src/lib.rs`, so a command typo or a command registered in Rust but never wired into a TS `defineCommand(...)` call fails the build. `scripts/check-contract-drift.mjs` covers the two opaque DTOs above. `scripts/check-tauri-command-signatures.mjs` compares each registered command's Rust parameters (name, optionality, and a coarse shape category — string/number/boolean/void/array, with `named` as the catch-all for structs/enums) against the matching TS `defineCommand(...)` `Args`/`Result` descriptor, so an added/removed/renamed parameter, or one that's optional on only one side, fails the build too. The signature checker's shape categories remain coarse by design for _command arguments_ that are not themselves exported DTOs (`LibraryPatch`, `MediaSummaryInput`, …): a `named` shape paired with any other category still passes silently. Add `#[derive(ts_rs::TS)] #[ts(export)]` to a new IPC DTO rather than extending `PAIRS`, unless the Rust side is intentionally opaque JSON.

### 2. TS repository — `src/features/library/library-repository.ts`

A thin wrapper over `invokeTypedCommand()` (the typed form of `invokeCommand()`, taking a command descriptor from `library-commands.ts`), deliberately without business logic:

```ts
export const libraryRepository = {
  async save(media: MediaSummary, patch: LibraryPatch = {}): Promise<LibraryItem> {
    return invokeTypedCommand(libraryCommands.save, { media, patch });
  },
  // list, get, has, remove, removeIfPlanned follow the same shape
};
```

`invokeCommand()` (`src/shared/lib/invoke.ts`) normalizes every Rust failure into `ApiCommandError { message, status }` — the exact mirror of Rust's `ApiError`. Don't catch and re-stringify IPC errors anywhere else; let this shape flow up to a remote-error state.

One repository intentionally does more than forward a call: `stats-repository.ts` fans `getStats()` out to three commands and assembles the result, and builds the year summary (top titles, active days, daily counts) from the year's events in TS. It is a deliberate exception, not a pattern to copy without the same justification; every other repository, `profile-repository.ts` and `progress-repository.ts` included, is a plain thin wrapper (resetting `activeProfileId` on profile removal and history logging for a toggle both happen inside the Rust transaction).

### 3. Hook — `src/features/library/use-library.ts`

Wraps the repository in TanStack Query: `useQuery` for reads, and `useInvalidatingMutation` (`src/shared/lib/query-mutation.ts`) for writes — a small helper that fires a mutation and then invalidates a fixed (or result-derived) list of query keys:

```ts
const removeIfPlanned = useInvalidatingMutation(
  ({ mediaId, mediaType }: { mediaId: number; mediaType: MediaSummary["mediaType"] }) =>
    libraryRepository.removeIfPlanned(mediaId, mediaType),
  invalidationKeys.library(profileId)
);
```

The invalidation goes through `invalidateAfterWrite` (same file), which first **cancels** any read of those keys still in flight: `invalidateQueries` alone does not stop a running fetch of a query nothing renders (the home page's watch-next resolution still running after you left it), and that read would land after the write, store what it read before it, and count as fresh for its whole `staleTime`. Writers that invalidate outside `useInvalidatingMutation` (`useLibraryItem`, `useRefreshTrackedSeriesBatch`, a sync pull in `sync-service.ts`) call `invalidateAfterWrite` directly for the same reason.

`useLibraryQuickToggle` (the grid/detail-page "add to library" toggle behind `AddToLibraryButton`/`AddToLibraryQuickAction`) pairs this with a guarded remove: it only deletes an item still in the default `planned` status, leaving anything with real progress (`watching`, `completed`, ...) untouched — see `remove_if_planned_impl` in the Rust layer above.

`queryKeys.local.history` is invalidated by most local mutations because most of them also write an activity-log entry server-side. `useInvalidatingMutation` isn't a fit for every hook — `useLibraryItem`, `useAvailabilityAlert`, and `usePreferences` also call `setQueryData` with the mutation's result or branch on which field changed, so they stay as plain `useMutation` rather than bending the helper to cover every shape (see the comment in `query-mutation.ts`).

Two conventions keep the same data identical across views (`src/app/__tests__/cache-coherence.test.tsx` runs the real hooks against a faked `invoke()` to hold them):

- **A mutation invalidates every reader of what it wrote**, not just the reader next to it. A library save or removal reaches the history and the tag suggestions through `invalidationKeys.library` (`src/shared/constants/invalidation.ts`, which also defines the narrower `libraryStatus` and the wider `progress`/`movieWatch` domains built from it — a writer picks its domain there instead of retyping a key list); hiding a recommendation reaches Watch Tonight, which reads the dismissed list inside its query function; a bulk write that touches many readers (the TV Time import) invalidates by profile — every `["local", <name>, <profileId>, ...]` key — rather than a hand-kept list.
- **Anything a query function bakes in that is not part of the query key goes stale.** The tracking feed reads the profile's streaming services, so they are in its key; Watch Tonight and the "people you watch" credits are built from TMDB responses, so a language/region change invalidates them even though they sit under a `local.*` key.

All query keys live in one registry, `src/shared/constants/query-keys.ts`, split into `remote.*` (TMDB) and `local.*` (SQLite) namespaces — that split is also the privacy boundary for persistence. `local.*` results used to be persisted to `localStorage` for a fast cold start, but that duplicated personal data in a second, less-protected storage location the webview's own JavaScript can read, so that persister was removed and `local.*` is memory-only, for the process's lifetime, same as before (`src/app/query-client.ts`, see the comment there). `remote.*` (TMDB catalogue data — public, non-sensitive) has no such concern, so it's persisted to `localStorage` under `cinetrack.remote-cache.v1`, capped at 24h, for an instant cold start; `shouldDehydrateQuery` (same file) is the hard boundary enforcing that only `remote.*` ever gets written there. `src/main.tsx` separately clears the old `cinetrack.query-cache.v1` key — a leftover from before the persister was split into today's remote-only shape, distinct from the current `cinetrack.remote-cache.v1` key.

### 4. Page — `src/pages/library-page.tsx`

Composes hooks; pages never call a repository directly. A page reading remote or local data needs an explicit `RemoteErrorState` (`src/components/states/remote-error-state.tsx`) rather than a silent hang — this is a repeated review finding in the project's own history (`git log --grep=remote-error`) and is treated as a non-negotiable, not a nice-to-have.

## Startup and database recovery

`init_pool_at` (`src-tauri/src/database/mod.rs`) doesn't let a broken database take the whole app down, but it distinguishes two failure shapes rather than treating every startup failure the same way. If a specific migration statement fails (`migrations::apply_pending_migrations`), the file is almost certainly fine — every earlier migration already committed in its own transaction — so it's left completely untouched and boot reports back as `blocked` (no quarantine, no silent "continue anyway": the frontend's `BootRecoveryGate` must not offer to skip this one, since the fix is an app update, not discarding data). A database whose `user_version` is **higher** than the last migration this build knows (the file was opened by a newer version of the app) is refused the same way — `apply_migrations_up_to` returns an error naming both versions instead of silently skipping, so boot is `blocked` and the file is never read or written with a schema this build does not understand. Only when the migrations all report success but `migrations::verify_critical_tables` still can't find the tables it expects — corruption, or an incomplete manual restore, with no earlier valid state in this file to fall back to — does it quarantine the file (renames it aside, never deletes it) and open a fresh one instead. A _second_ failure on that fresh file (disk full, permissions) still has no database-level recovery, but it no longer crashes silently either: `src-tauri/src/lib.rs` shows a native OS dialog (`rfd` crate) explaining the data isn't lost, then exits cleanly via `std::process::exit(1)` — desktop-only (`#[cfg(desktop)]`; mobile keeps the old panic, since `rfd` has no mobile backend). See `docs/audit-findings.md`'s "Startup database failures must degrade, not crash" entry for why this shape and not a full second recovery path.

The frontend surfaces this: `get_boot_recovery` (`src/features/desktop/boot-recovery-repository.ts`) reports whether a quarantine just happened, and `use-boot-recovery.ts` / `BootRecoveryGate` block the rest of the app behind a recovery screen (offering to restore the last automatic backup, or continue with a fresh database) until the user picks one. See `boot-recovery-gate.test.tsx` for the covered scenarios.

## State management split

- **Server/persisted state** (anything that comes from TMDB or SQLite) lives in TanStack Query, never duplicated into a store.
- **Pure UI state** (e.g. whether the mobile nav is open) lives in Zustand (`src/store/`). It's intentionally tiny — if you're tempted to put fetched data in a Zustand store, it almost certainly belongs in a query instead.

## Library status

A library entry's status (`planned`, `watching`, `paused`, `completed`, `dropped`) follows what the viewer watches, unless the viewer chose it by hand. All the rules are in one pure function, `decide` in `src-tauri/src/library/status.rs`, which every writer goes through (watching, un-watching, TMDB refresh, sync, re-add, "Automatic"); `docs/library-status.md` is the normative description, with the state diagram and the rule table.

`tracked_series.total_episodes` stores TMDB's **announced** episode count, because completion needs it. Progress bars and counters (library cards, smart lists, the History series list) instead count against the **aired** episodes: `useSeriesProgressCounts` (`src/features/progress/use-watch-next.ts`) takes the aired-but-unwatched count from the shared watch-next resolution and falls back to the stored total until that resolution lands. A series 50 episodes in with 10 announced but unaired reads 50/50. See `docs/performance.md` for what that resolution costs.

## Cloud sync

CineTrack is local-first: SQLite stays the source of truth for the device it's on, and cloud sync is a convergence layer on top, not a replacement for it. The engine spans three places:

- **`src-tauri/src/sync/`** — the local half. Migration `018-add-sync-outbox.sql` adds `sync_outbox`/`sync_metadata`/`sync_entity_state`/`sync_control` plus an `AFTER INSERT/UPDATE/DELETE` trigger on each business table (`library_items`, `seen_movies`, `episode_progress`, `tracked_series`, `viewing_events`, `custom_lists`, `custom_list_items`, `smart_lists`, `saved_filters`, `availability_alerts`, plus `dismissed_recommendations` in `020-add-dismissed-recommendations.sql` and `activity_log` in `021-sync-activity-log-and-episode-rating.sql`) that captures every mutation into `sync_outbox` **inside the same transaction** as the mutation itself — a crash between the two can't happen. `episode_progress.rating` is part of that payload from migration 21. `sync_control.suppress_outbox` (flipped for the duration of `apply_remote_changes`, and around a profile deletion cascade) stops a trusted remote write from re-queuing itself as if it were a new local change.
- **Supabase (`supabase/migrations/`)** — not part of the Cargo/pnpm build; applied with `supabase db push`. Postgres here is only the sync/community backend: Clerk issues identity (`docs/auth.md`). `sync_documents` holds one authoritative row per `(user_id, entity_type, entity_id)` with a monotonic `version`; `sync_changes` is the append-only, sequence-numbered change feed every device pulls from; `sync_mutations` deduplicates a retried push by `mutation_id`. `apply_sync_batch(device_id, mutations)` is the one RPC every push goes through — it checks each mutation's `baseVersion` against the current server version and returns either an ack (with the new version + sequence) or a conflict (the server's current version/data) per mutation, never a bare success/failure for the whole batch. `pull_sync_changes(after, limit)` is the cursor-based read side. Every table is RLS-scoped to `(select requesting_user_id())` (JWT `sub`, a Clerk id like `user_xxx`) — never a `user_id` read off the request body, and never `auth.uid()` (Clerk ids are not UUIDs). That matches the same "don't trust a client-supplied identity string" rule `preferences::service::set_active_profile` already applies to `supabase_user_id` locally (column name kept; the value is the Clerk `sub`).
- **`src/features/sync/`** — `sync-service.ts`'s `execute()` (prepare → push → pull → re-push, since a pull can rebase a pending local edit onto a newer version) is what `initialize()` runs on a timer, on `online`, and on a Supabase Realtime `postgres_changes` wakeup — Realtime is deliberately just a "something changed, go sync" nudge, never the transport itself, so a device that's asleep or offline when the event fires still converges correctly on its next cursor-based pull. The Realtime filter is `user_id=eq.${clerkUserId}` using the same `sub` as `requesting_user_id()`. `useCloudSync` (`src/app/use-cloud-sync.ts`, mounted by `App.tsx`) runs `syncService.initialize(queryClient)` while a user is signed in, keyed by the user id, so signing in after launch starts it and signing out or switching account tears it down. The data client is `src/shared/lib/supabase-data-client.ts` (`createClient` + `accessToken` from `session.getToken()`, no JWT template); `supabase.auth.getUser()` is disabled in that mode.

**One registry for the entity types.** `sync/registry/mod.rs`'s `ENTITY_REGISTRY` is the only list of synced entity types: each entry holds the type name, its table, its scope (a `profile_id` column, the parent list, or the account), its business key, how the first bootstrap seeds it, where a title can be read from (for the post-pull status reconsideration) and its remote-upsert statement. The accepted types, the delete statement, the business-key lookup, the title lookup and the bootstrap's table list are all derived from it. Its tests fail when a table of `database::PROFILE_SCOPED_TABLES` has no entry (unless listed in `NOT_SYNCED_PROFILE_TABLES` with a reason), when a synced table lacks its capture triggers, and when the keys an upsert reads differ from the keys the migrations' `json_object` triggers (and the bootstrap's direct outbox inserts) write. `sync/service.rs` is the facade over `service/` (`keys`: the `sync_metadata` keys; `bootstrap`; `outbox`; `restore`, which queues deletes for the documents a backup restore no longer holds; `apply` with `merge` and `orphans`).

**Entity identity, and its one real edge case.** Most synced entities use their local `uuid` as the identity `apply_remote_changes` upserts by. Seven of them — `library_item`, `seen_movie`, `episode_progress`, `tracked_series`, `dismissed_recommendation`, `availability_alert`, `custom_list_item` — also carry a UNIQUE business-key constraint (see `docs/database-schema.md`; the `business_key` of their `ENTITY_REGISTRY` entry in `sync/registry/mod.rs` lists them), so two devices that each added the same title before ever syncing hold two rows with two uuids and the server holds two documents. Documents are replayed in server order and the last one wins, like for any entity: a document for a key this device holds under another uuid overwrites that row's fields (unless a local edit is still pending, which keeps its value and is pushed after), the row **adopts the document's uuid**, and the uuid it had is retired by a queued delete, so a later delete of the surviving document reaches every device and the duplicate cleans itself up. `simulation_tests.rs` replays seeded random edit/sync sequences on 2-3 real migrated databases against a fake of the Supabase RPCs and asserts they converge. `account_preferences` is a special case: `preferences` has no `uuid`/`profile_id` column at all (it's a single global key/value table), so it's captured directly in `write_preference` rather than via a SQLite trigger, and only for the keys in `ACCOUNT_SCOPE_PREFERENCE_KEYS` (`preferences/models.rs`) — the rest (`theme`, `compactMode`, `backupDirectory`, `activeProfileId`, ...) describe this installation, not the person, and must never leave it; the same list gates what is accepted back from the cloud, and a pull drops the in-memory preferences cache. A list item that reaches a device while its list is absent (or whose list is deleted remotely) is parked in `sync_metadata` (`orphan:<profile>:<uuid>`) and restored when the list exists; parents are pushed before children. A sync run only starts on the local profile linked to the signed-in Clerk account (`prepare_sync` takes the Clerk `sub` and returns the profile id) and every later command names that profile, so a profile switch mid-run stops it. Each pulled change is applied inside its own savepoint: a document that cannot be applied (invalid payload, a required value missing) is logged and skipped, and the cursor still moves past it, so one bad document never blocks a pull.

**What isn't built.** No UI for reviewing/resolving a conflict by hand (conflicts always auto-resolve: local-pending-wins, rebased onto the server's version for the next push round). A delete of a list concurrent with an add to it is resolved add-wins for the item only if the list comes back (an unpushed edit of the list keeps it alive); the product has not decided whether a concurrent delete should win. `src/components/settings/sync-status-card.tsx` (via `use-sync-status.ts`) is a read-only pending/failed-count surface plus a manual "sync now", not a conflict inbox.

**Mobile (iOS focus).** `src-tauri/tauri.ios.conf.json` is Tauri's iOS platform override merged on top of `tauri.conf.json`; it registers `cinetrack://` under `plugins.deep-link.mobile` so the existing `onOpenUrl`/`getCurrent` auth callback path can be used on iOS. `syncService.initialize()` wakes on `visibilitychange`, closing the gap where a suspended WKWebView misses periodic/realtime sync activity. CI builds the gitignored generated iOS project for the Simulator with `--no-sign` (`pnpm ios:init` / `pnpm ios:build:sim`). See `docs/mobile-release.md` for Personal Team/device testing and distribution requirements. TestFlight/App Store distribution remains blocked until Apple Developer Program enrollment.

## Community (not yet built)

`src/features/community/` (types + a Supabase-direct repository — `community-repository.ts` calls `community_profiles`/`community_reviews`/`community_follows`/`community_blocks`/`community_mutes`/`community_review_likes` and a `community_feed` RPC) and the privacy/moderation design in `docs/cloud-sync-community.md`'s "Community boundary" and "Community verification" sections exist as **backend preparation for a future social UI, not a shipped feature**. There is deliberately no Tauri command, no route, no page, and no `community.*` i18n namespace — the only consumer today is the module's own colocated test file. This is intentional groundwork, not dead code: the decision (as of this writing) is to keep it in place, undocumented as a "real" domain in the list above, until building the actual UI is scheduled.

## Statistics semantics

Every statistic counts the **current state** of what the viewer has seen, never the history of toggles. The rule lives in one place — `active_events_cte!` in `src-tauri/src/stats/queries/mod.rs`, run by `src-tauri/src/stats/queries/active_events.rs` — and every stats query reads through it:

- A movie, or one episode, is **seen** when its latest event is a `watched` (or `rewatched`). One whose latest event is an `unwatched` is in **no** statistic: overview totals, monthly and yearly activity, the monthly recap, streaks, the heatmap, the binge day, the pace forecast, milestones, rating averages by month/year, "On this day", and the events behind the year summary (`list_recent_viewing_events`, `list_viewing_events_for_year`).
- "Latest" is the order the events were **logged** in (`viewing_events.insert_seq`, migration 25), not their dates: a watch dated before an unwatch it follows (an import of old history, a late clock) is still the latest event, and events with equal dates are ordered by insertion — so "seen" in the statistics always agrees with `seen_movies`/`episode_progress`. On a single device that holds by construction; across devices it does not, because events another device logged reach this one in the cloud's order while the progress tables are settled row by row. After every pull, `progress::align_event_order_with_progress` therefore moves the event that matches the tables to the end of the log for each touched title whose latest event contradicts them (a local `insert_seq` renumbering, never synced; `sync/status_simulation_tests.rs` checks it on random multi-device sequences).
- A watch → unwatch → watch cycle is **one** watch, dated at the last active watch (the unwatch cancelled the first one for good).
- A `rewatched` event is an extra viewing of a title that stays seen. It never adds to the per-title counts above; it feeds only the rewatch statistics (`get_rewatch_stats`, and the "most rewatched" record of `get_library_extras`) and "On this day", and an `unwatched` cancels the rewatches logged before it.

**Rewatches are written, never guessed.** Two actions write a `rewatched` event, both in `src-tauri/src/library/rewatch_events.rs` / `progress::rewatch_movie_impl`, in the same transaction as what they change: the explicit "Watch again" of a movie that is currently seen (the `rewatch_movie` command; refused with a conflict if the movie is not seen, and a repeat with the same `watched_at` is a no-op), which also raises the library entry's `rewatch_count` by one; and a change of `rewatch_count` in the library editor (raising it by N logs N events dated now, lowering it by N deletes the N most recent rewatch events of the title, saving the same value writes nothing, and one save writes at most 100 events). A count set on a title that is not currently seen only changes the counter, so it can never make a title look seen. Unwatching a movie cancels its rewatches and resets its `rewatch_count` to 0. A series has no "watch again" action: its rewatches are title-level events (no episode) written only by the editor's counter, and unwatching the last watched episode cancels them (deletes the events and resets `rewatch_count` to 0, like a movie, in the same transaction; `cancel_series_rewatches_if_unseen`) while unwatching just some of the episodes leaves them. A rewatch writes no history row (the history has no rewatch action to undo). TV Time imports still merge rewatches onto the earliest date — nothing is inferred from the history, and counters set before rewatches were logged as events are not turned into events (the statistics start from the events written since).

Because every view reads the same set of rows, they cannot disagree: `src-tauri/src/stats/consistency_tests.rs` recounts the progress tables after every step of random action sequences and compares overview, monthly, yearly, recap, streaks, heatmap, forecast pace, milestones, rating samples and the events lists against that recount; `current_state_tests.rs` pins the cancelled, cycle and out-of-order-dates cases view by view, and a second random sequence runs with scrambled dates (and a backup export/restore in the middle) to prove the log order, not the dates, decides.

**Dates are validated where they are written.** One unreadable `watched_at` in the log would make every statistic fail with no way to remove the row, so `toggle_movie_seen`, `rewatch_movie`, the episode writes (including a per-episode date), a backup restore and a pulled `viewing_event` all refuse (or, for a pull, skip and log) a date `crate::database::parse_instant` cannot read — the same parser the statistics use. A readable date is then **stored canonical** (`crate::database::canonical_instant`: RFC 3339, UTC, millisecond precision, `2026-03-01T10:00:00.000Z`; already-canonical input is unchanged), because SQL orders and compares these columns as strings; the same function normalizes the backup restore, a pulled `viewing_event` and the TV Time importer. The pace forecast's backlog only counts series whose library status is `watching`, the streaks read the whole history (the binge day and heatmap stay bounded by the window), and the year's favourite genre follows the same active-event rule as every other statistic (an undone watch does not count).

**One writer for the log, one definition of a regular episode.** Every append to `viewing_events` goes through `stats::insert_viewing_event` (`stats/event_log.rs`) — the movie and episode toggles, the library editor's rewatches and the TV Time importer all use it. "A watched regular episode" (`watched = 1 AND season_number > 0`, specials excluded) is the `regular_episodes_watched!` macro (`progress/domain.rs`), spliced into the progress, library-status and forecast queries. Library rows are inserted by `library/insert.rs`, and the by-keys lookups (`get_items_by_keys`, `list_keys_among`) pass their keys as one JSON parameter joined with `json_each`, refusing more than 5,000 keys with a `bad_request` rather than truncating.

**Time zones.** The per-day/month/year/weekday/hour bucketing is done in Rust on the rows that query returns (SQLite has no time-zone database), through `LocalClock` in `src-tauri/src/stats/queries/local_time.rs`. Every zone-aware stats command (`get_stats_overview`, `list_yearly_activity`, `get_monthly_recap`, `get_rewatch_stats`, `get_rating_distribution`, `get_activity_stats`, `list_on_this_day_events`) takes the viewer's IANA zone as `time_zone` (the frontend sends `Intl.DateTimeFormat().resolvedOptions().timeZone`, see `src/shared/lib/time-zone.ts`), validated with `chrono-tz` (an unknown identifier is a 400, never a silent fallback), and converts **each event with the offset that zone had at that event's own instant** — so in a daylight-saving zone a watch from the other half of the year is not an hour off and cannot fall on the wrong day, month or year. `tz_offset_minutes` (JS's `getTimezoneOffset()`) stays in the contract as the fallback for a runtime that cannot name its zone (`time_zone` null/absent): one fixed offset for the whole history, exact only for the part of the year it was read in. `time_zone_tests.rs` covers Europe/Paris and America/New_York around the spring and autumn changes and across 31 December -> 1 January.

## Testing strategy

- **Rust** (`cargo test`) exercises the crate-root domain slices directly against real, migrated SQLite pools — this is where service orchestration, cascades, transactions, query behavior, and multi-table invariants are proven, not just "does the call succeed."
- **TS repositories** mock `invoke()`/`invokeTypedCommand` directly and assert the right command name/args plus result passthrough (see `library-repository.test.ts`) — the SQL, transactions, and cascades a command triggers are Rust's job, tested there via `cargo test`, not reproduced a second time in TS against a fake reimplementation (a real prior bug class: the TS fake and the Rust command drifting apart while both test suites stayed green). The one place TS still drives a real SQLite engine is `sqlite-adapter.ts`, used directly by the migration/recovery tests (`src/db/__tests__/migrations*.test.ts`) for schema/cascade behavior that's genuinely TS-side.
- `vitest.config.ts` pins coverage thresholds **per file**, not globally. The current suite covers the application broadly; keep thresholds aligned with the actual coverage of each touched file and investigate regressions rather than weakening a threshold silently.
- There is currently no _functional_ end-to-end test suite (no Cypress, no Tauri-driven Playwright) — only unit/component tests plus `cargo test` exercise real user flows. `e2e/visual/` does run Playwright, but only against `pnpm dev`'s browser-preview shell for layout/responsive/theme screenshots (see its own README) — it never drives the real Tauri window or touches SQLite, so it doesn't close this gap.

## Architecture boundaries

These are normative rules, not just a description of the current shape — a change that violates one of them should be treated as a bug in the change, not a precedent.

**Rust — dependency direction within a domain slice:**

```
commands  →  service  →  repository / queries
                              ↓
                           domain
```

- `repository.rs` / `queries.rs` must never import from `commands.rs`, and must never `use tauri` outside a `#[cfg(test)]` block (the embedded command-wrapper tests are the one legitimate exception — see e.g. `library/repository.rs`'s test module). A repository that needs Tauri types has leaked an IPC concern into the persistence layer.
- `domain.rs` (pure business rules — status transitions, ranking, validation) must never import `tauri` or `sqlx` at all. If a "domain" function needs a database connection, it isn't domain logic; it belongs in `repository.rs`.
- Cross-domain calls go through a narrow, explicitly `pub(crate)`-exported function from the target domain's `mod.rs` (e.g. `history::add_history_item_impl`, `profiles::get_by_id_impl`), never by reaching into another domain's `repository.rs` or `service.rs` module path directly.

This is enforced by the compiler, not just reviewed by convention: every `repository`/`queries`/`domain` function is `pub(super)` (visible only within its own domain module tree) unless a cross-domain caller specifically needs it, in which case it's `pub(crate)` and re-exported from that domain's `mod.rs`. A `pub(super)` function is not just discouraged from being called from another domain — Rust refuses to compile the call. `cargo check` is the boundary check here; there's no separate lint to run.

**Frontend — dependency direction:**

```
pages
  ↓
features / product-pattern components (components/media, components/states, ...)
  ↓
components/ui, shared/
```

- `src/shared/**` and `src/components/ui/**` are the lowest layer: every feature and page may depend on them, but they must never import from `src/features/**` or `src/pages/**`. `src/shared/**` is generic app plumbing (query-keys, invoke wrapper, constants); `src/components/ui/**` is Alba-token primitives with zero business-domain awareness — see `CLAUDE.md`'s design-system section for the ui/product-component distinction.
- `src/pages/**` compose features and components; nothing outside `src/pages/**` should import a page.
- A feature may depend on another feature — and a page or component may depend on any feature — only through that feature's public surface: `*-repository.ts`, `use-*.ts`, or a curated `index.ts`. Command descriptors, services, API adapters, evaluators and other helpers stay private to their owning feature.
- The feature dependency graph must remain acyclic. If two features need each other, move the shared abstraction down to `src/shared/**` (when genuinely domain-neutral) or introduce a higher-level composition layer instead of creating a cycle.

`eslint.config.js`'s `boundaries/dependencies` rule (via `eslint-plugin-boundaries`) enforces the `shared ↛ features/pages` and `components/ui ↛ features/pages` rules as build-breaking errors — `pnpm lint` is the check. The public-surface rule itself — both feature-to-feature and components/pages-to-feature — **is** enforced, separately: `pnpm architecture:check` (`scripts/check-feature-boundaries.mjs`, part of `pnpm validate:frontend`) walks the TS program and fails the build if a feature, page, or component imports a feature's file other than its public surface (`*-repository.ts`, `use-*.ts`, or `index.ts`) — see rule 3 above. `eslint-plugin-boundaries` can't express this rule itself (it matches directory patterns, not "only these specific filenames within the target directory"), which is why a dedicated script exists rather than another `boundaries/dependencies` policy. Every `src/features/*/` directory has its own `__tests__/` subdirectory (as do the `src/components/**/__tests__/` and `src/pages/__tests__/` directories this check also walks, both excluded from it the same way); some feature directories (e.g. `media/`) additionally have their own internal subdirectories (`api/`), which this check treats as private.

## Adding a new domain

Extending the app with a new feature domain touches a small, fixed set of places — the cost is linear, not something that multiplies as the app grows:

1. For a substantial backend domain, add `src-tauri/src/<domain>/` with a thin `commands.rs`, application `service.rs`, and focused repository/query modules; register the root module in `src-tauri/src/lib.rs` and re-export its Tauri commands from `src-tauri/src/commands/mod.rs` so the existing `tauri::generate_handler![...]` registry remains the IPC facade.
2. `src/features/<domain>/<domain>-repository.ts` — thin `invokeCommand()` wrapper.
3. `src/features/<domain>/use-<domain>.ts` — `useQuery`/`useInvalidatingMutation` hook.
4. A new `local.<domain>` entry in `src/shared/constants/query-keys.ts`.
5. New keys in **both** `src/i18n/locales/en.json` and `src/i18n/locales/fr.json` — `locale-parity.test.ts` fails the build otherwise.

There's no per-domain boilerplate beyond that — no domain registry to update elsewhere. A new IPC result DTO should derive `ts_rs::TS` with `#[ts(export)]` so `src/generated/dto/` stays the TypeScript source of truth (see the IPC boundary section above); catalogue types that never leave the frontend stay hand-written in `src/types/media.ts`.

`src/features/tvtime/` is the one domain that deliberately skips steps 3 and 4: it's a one-shot import flow with no state of its own to query, so it has no `use-tvtime.ts` hook and no dedicated `local.tvtime` query key — the importing component invalidates the local query cache directly instead. Don't take it as the template for a domain that actually persists and reads its own state.

**How the TV Time import is laid out.** `tvtime-import-service.ts` is only a facade over `tvtime-import-matching.ts` (rate-limit retry, title search, TVDB lookup followed by a details read), `tvtime-import-apply.ts` (the phases, through one `runPhase` helper) and `tvtime-import-undo.ts`. A show is identified by its TV Time show id (`s_id`, the TheTVDB id) wherever a row carries one — episodes, favourites and ratings are grouped by it, so two series called "The Office" are never merged — and by its lowercase name only for a row without an id. The episodes and movies phases run together; the watchlist phase runs after both, because whether a title counts as "created by the import" (and is removed again by an undo) must not depend on which phase got to it first. The rate-limit reporter is passed down explicitly, never held in module state.

**Undoing a TV Time import** reverts what the import created and nothing else. Rust reports, per title, whether the write brought it into the library (`reconcile_status_impl` returns the uuid of an entry it creates; `import_series_progress` / `import_movie_seen` pass it back as `createdLibraryItemId`), and the frontend keeps those ids — each stamped with the moment the import finished writing to that title — in the in-memory undo descriptor of the run. `undo_tvtime_import_library` then removes, in one transaction on the active profile, the listed entries whose `updated_at` is not later than their stamp; an entry edited since (status, rating, favourite, notes, tags, a later watch) is kept and counted, and the UI says so. A title already in the library before the import is never listed, an entry already gone or belonging to another profile is skipped, so a second undo is a no-op. The library step runs before the watched marks are unmarked. The descriptor lives only as long as the page state: closing the app mid-import or afterwards loses the ability to undo it.

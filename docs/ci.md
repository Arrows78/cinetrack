# Continuous integration

The CI pipeline is split into a frontend job, a cross-platform Rust job, and a
visual-regression workflow, plus a separate `security.yml` for dependency
advisories. All jobs use pinned GitHub Action revisions. A newer push to a pull
request cancels its older run; a run on `main` is never cancelled, so
back-to-back merges each get a verdict.

The frontend job checks generated contracts, architecture boundaries, lint,
formatting, TypeScript, unit coverage, the production build, version
consistency, and bundle budgets. `pnpm bundle:check` enforces a 4 MiB total
`dist/` budget and a 450 KiB maximum JavaScript chunk.

The budget exempts Clerk's vendor chunk (`dist/assets/clerk.*.js`) from both the
per-chunk limit and the total: `clerk-js/no-rhc` is already the smallest entry
point Clerk offers and is loaded on demand, so the exemption is scoped to that
exact chunk rather than raising the limits for everything — see
`EXEMPT_LARGE_CHUNKS` in `scripts/check-bundle-budget.mjs`. Fonts ship as woff2
only: `dropWoffFallbacks` in `vite.config.ts` removes the woff fallbacks that
Fontsource adds to every face, since every webview Tauri runs on reads woff2.

The Rust matrix runs on Linux, Windows, and macOS. The test step runs the suite a
second time, with a warning annotation, if the first run fails: sqlx-sqlite 0.9.1
can panic on a cached `SELECT *` after a column was added to the table, a failure
seen once on macOS that could not be reproduced on demand (see the comment on that
step). A real failure fails both runs. Build-script and linker
warnings are not denied (`.cargo/config.toml` overrides `build.warnings` and
passes `/IGNORE` for libsodium-sys's harmless LNK4098/LNK4099 on Windows); only
the explicit `cargo clippy -- -D warnings` step is the warnings-as-errors gate
for our own lints. It checks compilation,
Clippy with warnings denied, formatting, the SQLite-backed test suite, and
generated TypeScript bindings. The optional scale benchmark remains
informational and is not a merge gate.

Playwright currently covers responsive/theme visual shells only. It does not
drive a Tauri window or a real SQLite database; functional end-to-end coverage
is intentionally tracked as a separate future workstream. If a UI change makes
`visual-regression` fail on `main`, `refresh-baselines-pr` regenerates the
Linux baselines and opens a PR with them automatically — see
[`e2e/visual/README.md`](../e2e/visual/README.md) for that workflow and the
manual `bootstrap-baselines` alternative.

## Vercel

CineTrack is a desktop app, so there is nothing to deploy to Vercel. The project
is still linked to the repository, and without a config Vercel detects
`src-tauri/Cargo.toml` and runs `cargo build` on a Linux image that lacks GTK
(`gdk-3.0 was not found`), which put a red `Vercel` status on every commit.
`vercel.json` turns its Git deployments off. Do not read that status as a CI
signal; the checks that matter are `ci-ok`, `visual-regression` and `security-ok`.

## One check to require

`ci-ok` (last job of `ci.yml`) is green only when `frontend`, `rust` (all three
systems) and `ios` all succeeded; it also fails when
one of them is skipped or cancelled, which a branch-protection rule listing the
jobs one by one would read as passing. Require `ci-ok` and
`visual-regression` and `security-ok` in the protection rule of `main`, and
nothing else. The
database benchmark runs as a separate `performance` job, informational and
never part of `ci-ok`.

## Dependabot

Dependabot waits three days before proposing a new version (`cooldown`), and
`rust-ini` is held at 0.21.1 (see the comment in `dependabot.yml`).

`dependabot-auto-merge.yml` turns on auto-merge (rebase) for the Dependabot pull
requests that carry only patch or minor updates of packages already past 1.0;
GitHub then merges each one once `ci-ok` and `visual-regression` pass. It runs
after the CI workflow (`workflow_run`), not on `pull_request_target`: GitHub has
ended every `pull_request_target` run of this repository in `startup_failure`
since 5 December, even a one-line workflow, while `workflow_run` works. It reads
the updates from the pull request body, so a group whose body lists fewer updates
than it announces (the big npm groups) stays for a human. A major
update, or any 0.x update that is not a patch (a minor bump before 1.0 may
break the API), stays for a human. It uses the release GitHub App's token when
`RELEASE_APP_CLIENT_ID` is set, so the merge triggers the workflows on `main`
(a merge made with the default token does not). A pull request that edits
`.github/workflows` needs a token with the "Workflows" permission, which the App
does not have by default (Settings → the App → Permissions → Workflows:
read and write, if you want those merged unattended too); without it the job only
logs a notice and the pull request waits for you.

The npm `@tauri-apps/*` packages and their Rust crates must share a major.minor
(the Tauri CLI refuses to build otherwise, but only at the iOS build step).
Dependabot bumps the two sides in separate PRs, so `pnpm version:check` — run by
the frontend job — compares the installed npm versions with `Cargo.lock` and
fails early, naming the pairs. When it fails on a Dependabot PR, bump the other
side in the same PR. The npm side is published before its crates, so `dependabot.yml`
ignores minor and major updates of `@tauri-apps/*` (patches still flow): the npm
and cargo sides are moved together by hand once the matching crates are released.

## Advisory ignores

Advisory scans live in `security.yml`, not in `ci.yml`: a new RustSec/OSV entry
turns them red with no change to the repository, which used to make `main` red
on its own. They run daily, on demand, on a push to `main` that touches a
lockfile, a `Cargo.toml`, an `osv-scanner.toml` or the workflow, and on every
pull request. `security-ok` (last job of `security.yml`) is the one check to
require for them, next to `ci-ok`: it is green only when both scans are, so a
vulnerable dependency cannot be auto-merged. A new advisory therefore blocks
the pull requests open at that moment, never `main` itself. The `report` job of
`security.yml` turns a failing daily run (or push to `main`) into one GitHub
issue labelled `security-audit`: opened on the first failure, commented on each
further one, closed when the audit is green again.

`osv-scan` reads one `osv-scanner.toml` per lockfile directory (the repo root for
`pnpm-lock.yaml`, `src-tauri/` for `Cargo.lock`). `cargo-audit` does not read
that file, so its step collects every `id = "RUSTSEC-..."` line of
`src-tauri/osv-scanner.toml`: that file is the single list of accepted Rust
advisories. List the RUSTSEC id of an advisory there (alongside its GHSA alias if
it has one). Every ignore carries its reason, and expires on its own
(`ignoreUntil`). The expiry dates are staggered by dependency family (GTK3 chain,
zip, Stronghold, zbus, chrono, SQLite) so they do not all fall due on the same day.

For local changes, run the narrowest relevant command while iterating and use
`pnpm validate` before opening a pull request.

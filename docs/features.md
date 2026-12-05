# Features

The complete feature list. The [README](../README.md#-features) carries the short version.

### Discover

- Browse popular, top-rated, currently airing, and upcoming films and TV series.
- Explore the catalogue by genre and streaming provider, or get a random pick with "Watch tonight" — featuring one large pick with lower-key alternates, filterable to your own streaming services.
- Search films and TV series together, with filters by media type, active-filter chips, and reusable saved filters.
- View detailed media pages with synopses, cast members, genres, status, trailers, recommendations, streaming availability by region, and — for movies that belong to one — franchise/collection progress with an action to add every missing entry to your library.
- Personalised "from directors you watch most" and "more with actors you like" rails, built from your own completed library.
- Hide already-watched titles from Discover and Watch Tonight with a persistent toggle, and dismiss any suggestion as "Not interested" (restorable later from Settings → Hidden titles).
- Watch Tonight explains its picks ("Because you liked Arrival", "Because you often watch…", "Available on Netflix", highly rated, "Under 2 hours") and favours titles already planned in your library; "Surprise me from my library" keeps every pick inside it, never falling back to the catalogue.

### Organise

- Add films and TV series to your library (planned/watching/paused/completed/dropped) or custom lists.
- Filter and sort your library by media type, status, date, title, or rating, with removable active-filter chips and reusable saved filters.
- Create smart lists — automatically updated views defined by rules (status, genre, runtime, rating, streaming provider, or "series with episodes waiting") — evaluated live against your current library.
- Mark films as watched or unwatched, rate and tag titles, and mark favourites.
- Library statuses follow what you watch: a film is completed when seen and back to planned when not, a series starts with its first episode and completes once it has ended and every episode is watched (and goes back down when you un-mark one), and watching resumes a paused or dropped series. Pick a status by hand and it stays; choose "Automatic" to hand it back to your viewing. See [`library-status.md`](library-status.md).
- Review recent actions in a local activity timeline, filter it by date, and undo an entry.
- See what needs attention on the home page: series you stopped watching for several weeks (resume, pause or drop in one click), a backlog piling up, planned titles left untouched for a while, and titles that just became available on your services.
- Export a single series or list as JSON, or share a title's link from its page.
- Export spreadsheet-friendly CSVs (Library, Viewing history, Episodes, Ratings, Lists) from Settings → Backup, beside the complete JSON backup — which stays the only format you can restore from.
- Manage multiple profiles, each with its own library and history — switch, create, or remove local-only profiles freely offline; with optional Clerk sign-in configured (see the Personalise section below), a profile can also be linked to an account so it's only reachable by that account. Local profiles can pick an avatar and colour, be renamed, and be protected by an optional PIN.
- Import a TV Time GDPR export (watched episodes and movies with their original dates, plus the to-watch list) as a one-time bulk migration.
- Back up and restore your full library as a portable JSON file, optionally to a custom folder (e.g. one already synced by iCloud Drive, OneDrive, or Dropbox) instead of the default location.

### Track TV series

- Mark individual episodes as watched or unwatched, optionally attaching a note to that specific watch (kept separate from earlier watches of the same title, so a rewatch never overwrites a previous note).
- Mark an entire season or series at once.
- View overall and season-by-season progress, including an explicit "Up to date" state for shows where every currently aired episode has been watched, and how much viewing time is left to catch up — per series, and in total on the home page and in Stats. Progress counts only episodes that have aired, so a series you're caught up on reads as such even when more are announced.
- When you mark a later episode, get offered to mark the earlier ones too; turn on spoiler protection to hide titles and synopses of episodes you haven't seen.
- Quickly resume series already in progress from the home page.
- Get notified when a release date or new episode is coming up via the calendar — with relative countdown chips and a compact weekly agenda on the home page — and set streaming-availability alerts — for any streaming service, your own, or a set picked per title.

### Personalise

- Switch between light, dark and system (follows your OS, live) themes and several accent colours.
- Enable compact mode or reduced motion.
- Set a default filter for search.
- Declare which streaming services you subscribe to, used to prioritise Watch Tonight and Discover.
- Sign in with Clerk (email code or social OAuth) when optional sign-in is configured; the app otherwise works fully offline with a local-only profile. A signed-in account can sync its library, history, episode ratings and preferences across devices (Supabase Postgres is the sync backend), with a status card showing the next check and any conflict history.
- Manage your account (email, account deletion) from Settings, split notifications into calendar, availability and desktop toggles, choose how early release reminders fire, and rebind the keyboard shortcuts.
- Open a command palette from anywhere (including a global desktop shortcut) to search titles and mark them seen or add them to your library without leaving the current page — or, on a title's page, log a watch with its date and a note, and mark or open a series' next episode.
- Take a guided tour of the key features on first launch, with TV Time import offered right on the welcome screen.
- Review viewing statistics and a yearly "wrapped" summary, plus a monthly recap (exportable, like milestones and Wrapped, as a shareable image card), a viewing heatmap and year calendar, the directors and actors you watch most, expanded rewatch analytics, personal rating distribution and evolution, watch milestones, and an opt-in "On this day" home surface revisiting past watches.

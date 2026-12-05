# Roadmap

CineTrack aims to become a **private, local-first home for movie and TV tracking**: accurate enough to become the source of truth for your viewing history, useful enough to open every day, and portable enough that your data never becomes locked in.

## Themes

| Theme          | Scope                                              |
| -------------- | -------------------------------------------------- |
| `TRACKING`     | Diary, watch dates, rewatches and episode progress |
| `LIBRARY`      | Lists, filters and personal organisation           |
| `DISCOVERY`    | Recommendations and Watch Tonight                  |
| `STREAMING`    | Providers, availability and notifications          |
| `CALENDAR`     | Upcoming episodes, releases and scheduling         |
| `DATA`         | Imports, exports and portability                   |
| `INSIGHTS`     | Stats, recaps and viewing memories                 |
| `UX`           | Onboarding, desktop experience and personalisation |
| `INTEGRATIONS` | External media services and automatic tracking     |
| `SYNC`         | Optional multi-device functionality                |
| `SOCIAL`       | Sharing, profiles and community                    |

## 🟠 P1 — Core experience

P1 should make CineTrack better at answering: **What can I watch now? What should I watch next? What am I waiting for?**

### Series tracking

- [ ] **`TRACKING` — Add historical watch-date backfilling.**
      When marking an older movie or episode as watched, offer **Watched now** and **Choose date**. _The command palette's "Log a watch…" already does this for a movie; the watched toggles on movie and episode pages, and episodes in general, still always use "now"._

- [ ] **`TRACKING` — Edit a past watch.**
      Correct the date or note of an existing viewing-history entry instead of having to undo it and log it again. Needs an update command for viewing events, which doesn't exist yet.

- [ ] **`TRACKING` — Improve bulk season history editing.**
      When marking a full season watched, choose how dates are assigned: **Today**, **One selected date**, or individual dates afterwards. Keep episode-level corrections possible.

- [x] **`TRACKING` — Show watched date next to episode air date.**
      Build on the existing air-date display with information such as **Aired Mar 12 · Watched Mar 26 · 14 days later** to make catch-up gaps visible.

- [x] **`TRACKING` — Nudge stalled series.**
      Extend the home page's "Needs attention" section, which today only covers stale planned titles, to series in progress with no episode watched for several weeks: resume, pause or drop in one click.

### Streaming services

- [x] **`STREAMING` — Add a provider-aware availability alert editor.**
      Choose **Any streaming service**, **My streaming services**, or a custom set of providers per title. _The alert model and matching rule already store per-alert providers; the alert button just always uses your services._

### Watch Tonight & recommendations

- [ ] **`DISCOVERY` — Richer recommendation feedback.**
      "Not interested" exists; add **Already seen elsewhere**, **More like this** and **Less like this**, and feed them back into ranking alongside ratings, favourites and history.

- [x] **`DISCOVERY` — More Watch Tonight reasons.**
      Add **Because you liked Arrival**, **Under 2 hours** and **Available on Netflix** to today's genre and rating reasons.

- [x] **`DISCOVERY` — A strict “Surprise me from my library” mode.**
      Watch Tonight already prefers planned titles, but silently falls back to TMDB when none match; offer a toggle that never leaves your library.

### Data portability

- [ ] **`DATA` — Import Letterboxd history.**
      Import watched films, diary dates, ratings, tags and rewatches from Letterboxd CSV exports, keeping separate diary entries instead of a single watched flag.

- [ ] **`DATA` — Import Trakt history.**
      Import movie and episode history, ratings, watchlists and lists while preserving original watch dates and repeated watches.

- [ ] **`DATA` — Import IMDb data.**
      Support IMDb ratings and watchlist CSV exports as a lightweight migration path.

- [ ] **`DATA` — Add portable CSV exports beyond the JSON backup.**
      Keep the complete JSON backup for round-trips, and add spreadsheet-friendly CSVs for **Library**, **Viewing history**, **Episodes**, **Ratings** and **Lists**.

- [ ] **`DATA` — Keep every TV Time watch, not just the first.**
      The TV Time importer keeps only the earliest date of a rewatched title; import each watch as its own viewing event.

## 🟡 P2 — Power features

P2 focuses on users with larger libraries and longer viewing histories, while making existing CineTrack data more useful.

### Languages

- [ ] **`UX` — Add more translations.**
      Expand beyond English and French based on actual user and contributor demand.

### Scale

- [ ] **`LIBRARY` — Paginate the Movies and Series hubs.**
      Both still read the whole library; at tens of thousands of titles they should query by progress bucket instead (see [`performance.md`](performance.md)).

## 🟢 P3 — Product bets

These are real strengths of competitors worth acknowledging, but they are deliberately lower priority.

Most require a durable online identity, backend infrastructure, moderation, or a larger shift away from CineTrack's current local-first model. They should only be pursued once the personal tracking experience is strong enough on its own.

_The Supabase schema and a TypeScript repository for profiles, follows, reviews, likes, comments, a feed and moderation already exist as backend preparation (see [`cloud-sync-community.md`](cloud-sync-community.md)); no UI uses them yet._

### Sharing

- [ ] **`SOCIAL` — Add shareable public lists.**
      Allow selected lists to generate an optional read-only public link without exposing the rest of the user's profile.

- [ ] **`SOCIAL` — Add opt-in public profiles.**
      Let users explicitly publish favourites, selected statistics, lists, diary activity and reviews while keeping local/private as the default.

- [ ] **`SOCIAL` — Add public reviews.**
      Extend personal reviews with an opt-in public mode, spoiler controls and links back to the associated watch entry.

### Social layer

- [ ] **`SOCIAL` — Add following and followers.**
      Give online profiles a durable social graph that users can opt into.

- [ ] **`SOCIAL` — Add an activity feed.**
      Surface selected watches, ratings, reviews, completed shows and published lists from followed profiles.

- [ ] **`SOCIAL` — Add spoiler-safe episode discussions.**
      Allow comments at episode level while hiding discussion content until that episode has been marked watched.

- [ ] **`SOCIAL` — Add topic-based community groups.**
      Create opt-in communities around genres, franchises, shows or other interests, with discussions, recommendations and shared lists.

### Community interactions

- [ ] **`SOCIAL` — Add action-based achievements and badges.**
      Reward meaningful behaviours rather than simple watch-count milestones, for example **Completed a 10-season series**, **Finished an entire franchise**, or **Watched a movie from 20 different countries**.

- [ ] **`SOCIAL` — Add per-episode emotional reactions.**
      Let users record a lightweight reaction such as ❤️, 😂, 😭, 😱 or 🤯 alongside the existing episode rating. If community features are enabled, optionally show aggregated reactions after the episode has been watched.

- [ ] **`SOCIAL` — Add character voting per episode.**
      After watching an episode, optionally answer **Who was your favourite character?** and compare the result with other viewers without revealing responses before the episode is marked watched.

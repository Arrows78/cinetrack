import { libraryRepository } from "@/features/library/library-repository";
import {
  filterHiddenIfWatchedByKeySet,
  filterDismissedByKeySet,
  buildKeySetFromMediaKeys,
} from "@/shared/utils/library-set";
import { mediaRepository } from "@/features/media/media-repository";
import { fetchMovieDetailsCached, fetchSeriesDetailsCached, mapDetailsWithConcurrency } from "@/features/media";
import { recommendationsRepository } from "@/features/recommendations/recommendations-repository";
import { mediaKey } from "@/shared/utils/media-key";
import { logger } from "@/shared/lib/logger";
import { GENRES, PLATFORMS } from "@/shared/constants/discover";
import type { LibraryItem, MediaSummary, MediaType, Movie, Series } from "@/types/media";

export interface WatchTonightFilters {
  genreMovie?: number;
  genreSeries?: number;
  /** A single provider id, or several (e.g. "my services") — matches if any one of them has the title. */
  provider?: number | number[];
  maxRuntime?: number;
  /** The persistent "Hide watched" preference — drops any candidate already `completed` in the library, most relevant to the catalogue fallback below (planned-item candidates are never `completed` by definition). */
  hideWatched?: boolean;
  /** ISO 3166-1 country code — only titles originating from that country. */
  originCountry?: string;
  /** "Surprise me from my library": never leave the library. Without it, picks fall back to the TMDB catalogue when no planned title matches; with it, that case simply yields no pick. */
  libraryOnly?: boolean;
}

/** What the picks may be explained by, beyond the filters the user chose — not a filter, so it never changes which titles qualify. */
export interface WatchTonightContext {
  /** The profile's own streaming services, for the "Available on …" reason. */
  preferredProviderIds?: number[];
}

/** Why a candidate was ranked highly — surfaced by the hero pick so "what to watch" reads as an explained suggestion, not a black box. `genreLabelKey` is a GENRES labelKey (e.g. "genres.drama"), translated by the caller. */
export type WatchTonightReason =
  | { kind: "genre"; genreLabelKey: string }
  | { kind: "highlyRated" }
  /** The title is one TMDB recommends from a title the profile liked (favourite, or rated highly). */
  | { kind: "becauseYouLiked"; title: string }
  /** A film short enough to fit an evening. */
  | { kind: "underTwoHours" }
  /** On one of the profile's own streaming services; `providerName` is the brand name, rendered as-is. */
  | { kind: "availableOn"; providerName: string };

export interface WatchTonightPicks {
  movies: Array<Movie & { watchTonightReason: WatchTonightReason | null }>;
  series: Array<Series & { watchTonightReason: WatchTonightReason | null }>;
}

const PICKS_PER_TYPE = 8;
const PLANNED_CANDIDATE_CAP = 20;
// How many of the profile's most-recently-completed titles feed the genre
// affinity signal below — same recency-biased pool size and rationale as
// PLANNED_CANDIDATE_CAP and the "because you liked" rail's own candidate cap.
const AFFINITY_CANDIDATE_CAP = 20;
// A single completed title in a genre is too weak a signal to explain a pick
// ("because you liked Horror" off of one rewatch would overclaim); this is
// the minimum repeat count before a genre becomes the displayed reason. It
// still counts toward ranking below this threshold — just not the sentence.
const GENRE_REASON_MIN_COUNT = 2;
const HIGH_RATING_THRESHOLD = 7.5;
// A title the profile "liked": a favourite, or one it rated at least this
// well (its own 1-10 scale, not TMDB's). Only such a seed may be named in
// "Because you liked …" — the best-seed query also falls back to a mere
// completed or in-progress title, which says nothing about taste.
const LIKED_RATING_THRESHOLD = 7;
// "Under 2 hours" — a film that fits an evening.
const SHORT_FILM_MAX_MINUTES = 120;
// Genre affinity is the primary ranking signal; a full TMDB rating (max 10)
// only breaks ties within the same genre-match tier, never outranks a
// stronger genre match — see rankCandidates.
const GENRE_AFFINITY_SCORE_STEP = 100;

// Movie.runtime is the film's own length; Series.runtime (inherited from
// MediaSummary) is TMDB's average episode runtime — comparing both the same
// way against maxRuntime matches the actual ask ("something I can watch
// tonight"), since watching a series tonight means one episode, not the
// whole show.
//
// An unknown (missing or 0-minute) runtime can't be shown to fit under a
// limit, so it is excluded whenever one is set — the same rule the smart
// lists' maximum-runtime rule applies to movies. With no limit it is kept.
function matchesRuntime(item: MediaSummary, maxRuntime?: number): boolean {
  if (!maxRuntime) return true;
  return item.runtime != null && item.runtime > 0 && item.runtime <= maxRuntime;
}

function matchesGenre(item: MediaSummary, genre?: number): boolean {
  return genre === undefined || Boolean(item.genreIds?.includes(genre));
}

function matchesOriginCountry(item: MediaSummary, originCountry?: string): boolean {
  return !originCountry || Boolean((item.countryCodes ?? item.country)?.includes(originCountry));
}

function normalizeProviderIds(provider?: number | number[]): number[] | undefined {
  if (provider === undefined) return undefined;
  const ids = Array.isArray(provider) ? provider : [provider];
  return ids.length ? ids : undefined;
}

async function matchesProvider(mediaType: MediaType, mediaId: number, provider?: number | number[]): Promise<boolean> {
  const providerIds = normalizeProviderIds(provider);
  if (!providerIds) return true;
  const availability = await mediaRepository.getWatchAvailability(mediaType, mediaId).catch((error) => {
    logger.warn(`Failed to fetch watch availability for ${mediaType}/${mediaId}: ${error}`);
    return null;
  });
  if (!availability) return false;
  return [...availability.flatrate, ...availability.free].some((item) => providerIds.includes(item.id));
}

function shuffle<T>(items: T[]): T[] {
  return items
    .map((item) => ({ item, key: crypto.getRandomValues(new Uint32Array(1))[0] ?? 0 }))
    .sort((left, right) => left.key - right.key)
    .map(({ item }) => item);
}

interface GenreRef {
  label: string;
  labelKey: string;
}

const MOVIE_GENRES_BY_ID = new Map<number, GenreRef>(GENRES.movies.map((genre) => [genre.id, genre]));
const SERIES_GENRES_BY_ID = new Map<number, GenreRef>(GENRES.series.map((genre) => [genre.id, genre]));

/** Frequency of each canonical genre label (LibraryItem.genres' own format) across a profile's most-recently-completed titles of one media type — this profile's actual taste, not a preference toggle. */
function buildGenreAffinity(completed: LibraryItem[]): Map<string, number> {
  const counts = new Map<string, number>();
  for (const item of completed) for (const genre of item.genres) counts.set(genre, (counts.get(genre) ?? 0) + 1);
  return counts;
}

function bestGenreMatch(
  genreIds: number[] | undefined,
  genresById: Map<number, GenreRef>,
  affinity: Map<string, number>
): { labelKey: string; count: number } | null {
  let best: { labelKey: string; count: number } | null = null;
  for (const id of genreIds ?? []) {
    const genre = genresById.get(id);
    if (!genre) continue;
    const count = affinity.get(genre.label) ?? 0;
    if (count > 0 && (!best || count > best.count)) best = { labelKey: genre.labelKey, count };
  }
  return best;
}

function reasonFor(
  genreMatch: { labelKey: string; count: number } | null,
  rating: number | null | undefined
): WatchTonightReason | null {
  if (genreMatch && genreMatch.count >= GENRE_REASON_MIN_COUNT)
    return { kind: "genre", genreLabelKey: genreMatch.labelKey };
  if ((rating ?? 0) >= HIGH_RATING_THRESHOLD) return { kind: "highlyRated" };
  return null;
}

/**
 * Ranks candidates by genre affinity first (how often the profile has
 * completed something in this title's best-matching genre), TMDB rating as
 * a tie-break within the same genre tier, and a random shuffle as the final
 * tie-break — so a brand-new profile with no affinity signal at all (every
 * candidate scores 0) still gets a varied pick instead of the same shuffle
 * order every time. Attaches the reason that ranking is allowed to explain.
 */
function rankCandidates<T extends MediaSummary>(
  candidates: T[],
  affinity: Map<string, number>,
  genresById: Map<number, GenreRef>
): Array<T & { watchTonightReason: WatchTonightReason | null }> {
  const scored = shuffle(candidates).map((item) => {
    const genreMatch = bestGenreMatch(item.genreIds, genresById, affinity);
    const score = (genreMatch?.count ?? 0) * GENRE_AFFINITY_SCORE_STEP + (item.rating ?? 0);
    return { item, score, reason: reasonFor(genreMatch, item.rating) };
  });
  scored.sort((left, right) => right.score - left.score);
  return scored.map(({ item, reason }) => ({ ...item, watchTonightReason: reason }));
}

async function filterByProvider<T extends MediaSummary>(
  candidates: T[],
  mediaType: MediaType,
  provider?: number | number[]
): Promise<T[]> {
  if (!normalizeProviderIds(provider) || !candidates.length) return candidates;
  const matches = await Promise.all(candidates.map((item) => matchesProvider(mediaType, item.id, provider)));
  return candidates.filter((_item, index) => matches[index]);
}

/**
 * What a pick may never contain: a dismissed ("not interested") title always,
 * a completed one only when the "hide watched" preference is on. Applied
 * *before* deciding whether the planned candidates ran out — a lone planned
 * title that is dismissed must send the pick to the catalogue like any other
 * empty candidate list, not leave the page with nothing — and again on
 * whatever the catalogue returns.
 */
function dropExcluded<T extends MediaSummary>(
  candidates: T[],
  filters: WatchTonightFilters,
  completedKeySet: Set<string>,
  dismissedKeySet: Set<string>
): T[] {
  return filterDismissedByKeySet(
    filterHiddenIfWatchedByKeySet(candidates, completedKeySet, Boolean(filters.hideWatched)),
    dismissedKeySet
  );
}

/** A title the profile liked, with the keys of everything TMDB recommends from it — the "Because you liked …" signal. */
interface LikedSignal {
  title: string;
  mediaType: MediaType;
  recommendedKeys: Set<string>;
}

function isLiked(seed: LibraryItem): boolean {
  return seed.favourite || (seed.userRating ?? 0) >= LIKED_RATING_THRESHOLD;
}

/**
 * The same seed the home page's "Because you liked" rail draws from, kept only
 * when it is really a liked title, with TMDB's recommendations for it. Best
 * effort: a failed lookup costs the reason, never the picks.
 */
async function loadLikedSignal(seed: LibraryItem | null): Promise<LikedSignal | null> {
  if (!seed || !isLiked(seed)) return null;
  try {
    const recommendations = await mediaRepository.getRecommendations(seed.mediaType, seed.mediaId);
    return {
      title: seed.title,
      mediaType: seed.mediaType,
      recommendedKeys: new Set(recommendations.results.map((item) => mediaKey(item.mediaType, item.id))),
    };
  } catch (error) {
    logger.warn(`Failed to fetch the recommendations behind "Because you liked": ${error}`);
    return null;
  }
}

/** The first of the profile's own services currently streaming the title (subscription or free), by brand name. */
async function availableOnReason(
  mediaType: MediaType,
  mediaId: number,
  preferredProviderIds: number[]
): Promise<WatchTonightReason | null> {
  const availability = await mediaRepository.getWatchAvailability(mediaType, mediaId).catch((error) => {
    logger.warn(`Failed to fetch watch availability for ${mediaType}/${mediaId}: ${error}`);
    return null;
  });
  if (!availability) return null;
  const streaming = new Set([...availability.flatrate, ...availability.free].map((provider) => provider.id));
  for (const id of preferredProviderIds) {
    const platform = PLATFORMS.find((item) => item.id === id);
    if (platform && streaming.has(id)) return { kind: "availableOn", providerName: platform.label };
  }
  return null;
}

/**
 * Picks the one reason a pick shows, most personal first: recommended from a
 * title you liked, then your genre habit, then "on one of your services", then
 * a high TMDB rating, then — for a film — fitting an evening. Reasons that
 * only restate what the user filtered on are skipped (a duration cap makes
 * "under 2 hours" redundant, a provider filter makes "available on" so), and
 * the availability lookup only runs for a title no stronger reason covers.
 */
async function withReasons<T extends Movie | Series>(
  ranked: Array<T & { watchTonightReason: WatchTonightReason | null }>,
  filters: WatchTonightFilters,
  context: WatchTonightContext,
  liked: LikedSignal | null
): Promise<Array<T & { watchTonightReason: WatchTonightReason | null }>> {
  const preferredProviderIds = context.preferredProviderIds ?? [];
  const checkProviders = preferredProviderIds.length > 0 && normalizeProviderIds(filters.provider) === undefined;
  return Promise.all(
    ranked.map(async (item) => {
      if (liked && liked.mediaType === item.mediaType && liked.recommendedKeys.has(mediaKey(item.mediaType, item.id)))
        return { ...item, watchTonightReason: { kind: "becauseYouLiked", title: liked.title } as const };
      if (item.watchTonightReason?.kind === "genre") return item;
      if (checkProviders) {
        const availableOn = await availableOnReason(item.mediaType, item.id, preferredProviderIds);
        if (availableOn) return { ...item, watchTonightReason: availableOn };
      }
      if (item.watchTonightReason) return item;
      if (
        item.mediaType === "movie" &&
        !filters.maxRuntime &&
        item.runtime != null &&
        item.runtime > 0 &&
        item.runtime <= SHORT_FILM_MAX_MINUTES
      )
        return { ...item, watchTonightReason: { kind: "underTwoHours" } as const };
      return item;
    })
  );
}

async function pickMovies(
  filters: WatchTonightFilters,
  context: WatchTonightContext,
  planned: LibraryItem[],
  completedKeySet: Set<string>,
  dismissedKeySet: Set<string>,
  genreAffinity: Map<string, number>,
  liked: LikedSignal | null
): Promise<Array<Movie & { watchTonightReason: WatchTonightReason | null }>> {
  const detailed = await mapDetailsWithConcurrency(
    planned,
    (item) => fetchMovieDetailsCached(item.mediaId, { retry: false }),
    (item, error) => {
      logger.warn(`Failed to fetch movie details for ${item.mediaId}: ${error}`);
    }
  );
  let candidates = detailed
    .filter((item): item is Movie => Boolean(item))
    .filter(
      (movie) =>
        matchesRuntime(movie, filters.maxRuntime) &&
        matchesGenre(movie, filters.genreMovie) &&
        matchesOriginCountry(movie, filters.originCountry)
    );

  candidates = dropExcluded(
    await filterByProvider(candidates, "movie", filters.provider),
    filters,
    completedKeySet,
    dismissedKeySet
  );

  // Strict library mode ends here: no planned title matches, so there is no pick.
  if (!candidates.length && !filters.libraryOnly) {
    candidates = (
      await mediaRepository.discoverMovies({
        genre: filters.genreMovie,
        provider: filters.provider,
        maxRuntime: filters.maxRuntime,
        originCountry: filters.originCountry,
      })
    ).results;
  }

  // Again on the catalogue fallback, against the full completed-key set —
  // the planned candidates were already screened above.
  candidates = dropExcluded(candidates, filters, completedKeySet, dismissedKeySet);

  const ranked = rankCandidates(candidates, genreAffinity, MOVIE_GENRES_BY_ID).slice(0, PICKS_PER_TYPE);
  return withReasons(ranked, filters, context, liked);
}

async function pickSeries(
  filters: WatchTonightFilters,
  context: WatchTonightContext,
  planned: LibraryItem[],
  completedKeySet: Set<string>,
  dismissedKeySet: Set<string>,
  genreAffinity: Map<string, number>,
  liked: LikedSignal | null
): Promise<Array<Series & { watchTonightReason: WatchTonightReason | null }>> {
  const detailed = await mapDetailsWithConcurrency(
    planned,
    (item) => fetchSeriesDetailsCached(item.mediaId, { retry: false }),
    (item, error) => {
      logger.warn(`Failed to fetch series details for ${item.mediaId}: ${error}`);
    }
  );
  let candidates = detailed
    .filter((item): item is Series => Boolean(item))
    .filter(
      (series) =>
        matchesRuntime(series, filters.maxRuntime) &&
        matchesGenre(series, filters.genreSeries) &&
        matchesOriginCountry(series, filters.originCountry)
    );

  candidates = dropExcluded(
    await filterByProvider(candidates, "series", filters.provider),
    filters,
    completedKeySet,
    dismissedKeySet
  );

  if (!candidates.length && !filters.libraryOnly) {
    candidates = (
      await mediaRepository.discoverSeries({
        genre: filters.genreSeries,
        provider: filters.provider,
        maxRuntime: filters.maxRuntime,
        originCountry: filters.originCountry,
      })
    ).results;
  }

  candidates = dropExcluded(candidates, filters, completedKeySet, dismissedKeySet);

  const ranked = rankCandidates(candidates, genreAffinity, SERIES_GENRES_BY_ID).slice(0, PICKS_PER_TYPE);
  return withReasons(ranked, filters, context, liked);
}

export const watchTonightService = {
  async pick(filters: WatchTonightFilters, context: WatchTonightContext = {}): Promise<WatchTonightPicks> {
    const [plannedMovies, plannedSeries, completedKeys, completedMovies, completedSeries, dismissed, likedSeed] =
      await Promise.all([
        libraryRepository.plannedCandidates("movie", PLANNED_CANDIDATE_CAP),
        libraryRepository.plannedCandidates("series", PLANNED_CANDIDATE_CAP),
        // Only needed for the hide-watched pass — still fetched unconditionally
        // rather than gated on filters.hideWatched, since this same result
        // would otherwise need refetching the moment the user flips that
        // preference mid-session.
        libraryRepository.idsMatchingFilters({ status: "completed" }),
        // Feeds the genre-affinity ranking signal (rankCandidates) — the same
        // recently-completed candidate pool the "because you liked" rail
        // draws its own seed from, just aggregated across several titles
        // instead of picking a single one.
        libraryRepository.completedCandidates("movie", AFFINITY_CANDIDATE_CAP),
        libraryRepository.completedCandidates("series", AFFINITY_CANDIDATE_CAP),
        // A "pas intéressé" dismissal always applies, unlike hideWatched above
        // — see filterDismissedByKeySet.
        recommendationsRepository.listDismissed(),
        // The home "Because you liked" rail's own seed. Its absence only costs
        // that one reason, never the picks.
        libraryRepository.bestRecommendationSeed().catch((error) => {
          logger.warn(`Failed to read the recommendation seed for Watch Tonight: ${error}`);
          return null;
        }),
      ]);
    const liked = await loadLikedSignal(likedSeed);
    const completedKeySet = buildKeySetFromMediaKeys(completedKeys);
    const dismissedKeySet = new Set(dismissed.map((item) => mediaKey(item.mediaType, item.mediaId)));
    const movieAffinity = buildGenreAffinity(completedMovies);
    const seriesAffinity = buildGenreAffinity(completedSeries);
    // Each type is its own TMDB round trip: one failing (a flaky endpoint)
    // must not take the other's picks down with it. Only when both fail is
    // there nothing to show, and the error reaches the page's error state.
    const [movies, series] = await Promise.allSettled([
      pickMovies(filters, context, plannedMovies, completedKeySet, dismissedKeySet, movieAffinity, liked),
      pickSeries(filters, context, plannedSeries, completedKeySet, dismissedKeySet, seriesAffinity, liked),
    ]);
    if (movies.status === "rejected" && series.status === "rejected") throw movies.reason;
    if (movies.status === "rejected") logger.warn(`Watch Tonight movie picks failed: ${movies.reason}`);
    if (series.status === "rejected") logger.warn(`Watch Tonight series picks failed: ${series.reason}`);
    return {
      movies: movies.status === "fulfilled" ? movies.value : [],
      series: series.status === "fulfilled" ? series.value : [],
    };
  },
};

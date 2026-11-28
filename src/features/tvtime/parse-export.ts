import { parseCsv } from "./csv";

export interface TvTimeEpisode {
  seriesName: string;
  /**
   * TV Time's show id (`s_id`, the TheTVDB id) when the row carries one.
   * Identity of the show wherever present: two series sharing a name ("The
   * Office") have different ids and must never be merged by name.
   */
  seriesId?: number | null;
  seasonNumber: number;
  episodeNumber: number;
  watchedAt: string;
  runtimeMinutes: number | null;
}

export interface TvTimeMovie {
  title: string;
  year: number | null;
  watchedAt: string;
  runtimeMinutes: number | null;
}

export interface TvTimeWatchlistEntry {
  title: string;
  mediaType: "movie" | "series";
  year: number | null;
}

export interface TvTimeExport {
  episodes: TvTimeEpisode[];
  movies: TvTimeMovie[];
  watchlist: TvTimeWatchlistEntry[];
  /** TheTVDB ids keyed by lowercase series name (from followed_tv_show.csv). */
  tvdbIdsByName: Map<string, number>;
  /** Lowercase series names TV Time has marked favourited (from user_tv_show_data.csv's is_favorited column). */
  favouriteSeriesNames: Set<string>;
  /** Favourited shows by TV Time show id — preferred over the name when an episode row carries its id. */
  favouriteSeriesIds: Set<number>;
  /**
   * A series' rating, keyed by lowercase name (from tv_show_rate.csv),
   * already converted from TV Time's 5-star scale to CineTrack's 0-10
   * userRating scale (see convertStarRating below) — never TV Time's raw
   * value, which would silently read as "rated 1/10" for a 5-star (i.e.
   * maximum) rating.
   */
  seriesRatingsByName: Map<string, number>;
  /** Same ratings keyed by TV Time show id — preferred over the name when an episode row carries its id. */
  seriesRatingsById: Map<number, number>;
  /**
   * Otherwise-well-formed watch rows dropped because `created_at` was
   * missing or unparseable. Never backfilled with today's date — a fake
   * watch date would silently corrupt anything date-bucketed (monthly
   * activity, streaks, wrapped) — so these are just excluded and counted
   * here for the pre-import summary to surface instead.
   */
  skippedRows: { episodes: number; movies: number };
}

// TV Time timestamps are "YYYY-MM-DD HH:mm:ss" in UTC.
const toIso = (value: string): string | null => {
  if (!value) return null;
  const date = new Date(`${value.replace(" ", "T")}Z`);
  return Number.isNaN(date.getTime()) ? null : date.toISOString();
};

const toYear = (releaseDate: string): number | null => {
  const year = Number.parseInt(releaseDate.slice(0, 4), 10);
  return Number.isFinite(year) && year > 1880 ? year : null;
};

const secondsToMinutes = (value: string): number | null => {
  const seconds = Number.parseInt(value, 10);
  return Number.isFinite(seconds) && seconds > 0 ? Math.round(seconds / 60) : null;
};

// TV Time rates shows out of 5 stars (half-stars included); CineTrack's own
// userRating is out of 10 in 0.5 steps (see library-editor.tsx's rating
// input) — a plain pass-through of TV Time's raw value would read as "rated
// 1/10" for what was actually a perfect 5-star rating.
const MAX_TVTIME_STARS = 5;
const MAX_CINETRACK_RATING = 10;
const convertStarRating = (value: string): number | null => {
  const stars = Number.parseFloat(value);
  if (!Number.isFinite(stars)) return null;
  const rating = Math.min(MAX_CINETRACK_RATING, stars * (MAX_CINETRACK_RATING / MAX_TVTIME_STARS));
  // Below 1 isn't a storable rating (library_items CHECK 1-10): treat it as
  // unrated rather than fail the save, which also carries the favourite flag.
  return rating >= 1 ? rating : null;
};

export type TvTimeFileKind =
  "records-v2" | "records-v1" | "followed" | "special-status" | "show-data" | "show-rating" | "unknown";

/** Identifies a GDPR export file by its header row. */
export function detectFileKind(text: string): TvTimeFileKind {
  const header = text.slice(0, text.indexOf("\n")).trim();
  if (header.includes("series_name") && header.includes("ep_no")) return "records-v2";
  if (header.includes("entity_type") && header.includes("movie_name")) return "records-v1";
  if (header.includes("tv_show_id") && header.includes("notification_type")) return "followed";
  // Checked before "special-status" below: user_tv_show_data.csv also has a
  // tv_show_id column, and is_favorited is the only header unique to it.
  if (header.includes("is_favorited")) return "show-data";
  if (header.includes("tv_show_id") && header.includes("rating") && header.includes("tv_show_name")) {
    return "show-rating";
  }
  if (header.includes("tv_show_id") && header.includes("status")) return "special-status";
  return "unknown";
}

export function emptyExport(): TvTimeExport {
  return {
    episodes: [],
    movies: [],
    watchlist: [],
    tvdbIdsByName: new Map(),
    favouriteSeriesNames: new Set(),
    seriesRatingsByName: new Map(),
    favouriteSeriesIds: new Set(),
    seriesRatingsById: new Map(),
    skippedRows: { episodes: 0, movies: 0 },
  };
}

const parseShowId = (value: string | undefined): number | null => {
  const id = Number.parseInt(value ?? "", 10);
  return Number.isFinite(id) ? id : null;
};

/** Identity of a series across the export: its TV Time id when known, its lowercase name otherwise. */
export const seriesKeyOf = (seriesId: number | null | undefined, seriesName: string): string =>
  seriesId != null ? `id:${seriesId}` : `name:${seriesName.toLowerCase()}`;

/**
 * Parses one export file into the accumulator. Files can be provided in any
 * order and any subset; episodes are deduplicated on (series, season,
 * episode), keeping the earliest watch date.
 */
export function parseTvTimeFile(text: string, into: TvTimeExport): TvTimeFileKind {
  const kind = detectFileKind(text);
  if (kind === "unknown") return kind;

  const rows = parseCsv(text);

  if (kind === "records-v2") {
    for (const row of rows) {
      if (!row.key?.startsWith("watch-episode") && !row.key?.startsWith("rewatch-episode")) continue;
      const seriesName = row.series_name?.trim();
      const seasonNumber = Number.parseInt(row.s_no ?? "", 10);
      const episodeNumber = Number.parseInt(row.ep_no ?? "", 10);
      if (!seriesName || !Number.isFinite(seasonNumber) || !Number.isFinite(episodeNumber)) continue;
      const watchedAt = toIso(row.created_at ?? "");
      if (!watchedAt) {
        into.skippedRows.episodes += 1;
        continue;
      }
      into.episodes.push({
        seriesName,
        seriesId: parseShowId(row.s_id),
        seasonNumber,
        episodeNumber,
        watchedAt,
        runtimeMinutes: secondsToMinutes(row.runtime ?? ""),
      });
    }
  }

  if (kind === "records-v1") {
    for (const row of rows) {
      const isMovie = row.entity_type === "movie";
      const title = row.movie_name?.trim();
      if (!isMovie || !title) continue;
      if (row.type === "watch") {
        const watchedAt = toIso(row.created_at ?? "");
        if (!watchedAt) {
          into.skippedRows.movies += 1;
          continue;
        }
        into.movies.push({
          title,
          year: toYear(row.release_date ?? ""),
          watchedAt,
          runtimeMinutes: secondsToMinutes(row.runtime ?? ""),
        });
      } else if (row.type === "towatch") {
        into.watchlist.push({ title, mediaType: "movie", year: toYear(row.release_date ?? "") });
      }
    }
  }

  if (kind === "followed") {
    for (const row of rows) {
      const name = row.tv_show_name?.trim();
      const tvdbId = Number.parseInt(row.tv_show_id ?? "", 10);
      if (name && Number.isFinite(tvdbId)) into.tvdbIdsByName.set(name.toLowerCase(), tvdbId);
    }
  }

  if (kind === "special-status") {
    for (const row of rows) {
      const name = row.tv_show_name?.trim();
      if (name && row.status === "for_later") {
        into.watchlist.push({ title: name, mediaType: "series", year: null });
      }
    }
  }

  if (kind === "show-data") {
    for (const row of rows) {
      const name = row.tv_show_name?.trim();
      if (row.is_favorited !== "1") continue;
      const id = parseShowId(row.tv_show_id);
      if (id !== null) into.favouriteSeriesIds.add(id);
      if (name) into.favouriteSeriesNames.add(name.toLowerCase());
    }
  }

  if (kind === "show-rating") {
    for (const row of rows) {
      const name = row.tv_show_name?.trim();
      const rating = convertStarRating(row.rating ?? "");
      if (rating === null) continue;
      const id = parseShowId(row.tv_show_id);
      if (id !== null) into.seriesRatingsById.set(id, rating);
      if (name) into.seriesRatingsByName.set(name.toLowerCase(), rating);
    }
  }

  return kind;
}

/** Deduplicates episodes and movies, keeping the earliest watch date. */
export function normalizeExport(data: TvTimeExport): TvTimeExport {
  const episodeMap = new Map<string, TvTimeEpisode>();
  for (const episode of data.episodes) {
    const key = `${seriesKeyOf(episode.seriesId, episode.seriesName)}|${episode.seasonNumber}|${episode.episodeNumber}`;
    const existing = episodeMap.get(key);
    if (!existing || episode.watchedAt < existing.watchedAt) episodeMap.set(key, episode);
  }

  const movieMap = new Map<string, TvTimeMovie>();
  for (const movie of data.movies) {
    // Title *and* year: two different films can share a title (remakes),
    // and merging them would silently drop one from the import.
    const key = `${movie.title.toLowerCase()}|${movie.year ?? ""}`;
    const existing = movieMap.get(key);
    if (!existing || movie.watchedAt < existing.watchedAt) movieMap.set(key, movie);
  }

  const watchlistMap = new Map<string, TvTimeWatchlistEntry>();
  for (const entry of data.watchlist) {
    watchlistMap.set(`${entry.mediaType}|${entry.title.toLowerCase()}|${entry.year ?? ""}`, entry);
  }

  return {
    episodes: [...episodeMap.values()],
    movies: [...movieMap.values()],
    watchlist: [...watchlistMap.values()],
    tvdbIdsByName: data.tvdbIdsByName,
    favouriteSeriesNames: data.favouriteSeriesNames,
    seriesRatingsByName: data.seriesRatingsByName,
    favouriteSeriesIds: data.favouriteSeriesIds,
    seriesRatingsById: data.seriesRatingsById,
    skippedRows: data.skippedRows,
  };
}

export interface TvTimeFile {
  name: string;
  text: string;
}

export interface ParsedTvTimeFiles {
  data: TvTimeExport;
  /** Selected files whose header didn't match any known export CSV. */
  unrecognizedFiles: string[];
}

/**
 * Parses every selected/extracted file (in any order, any subset) into one
 * normalized export, tracking which ones weren't recognized at all — a
 * GDPR export .zip has far more files in it than the 6 this feature reads,
 * and silently ignoring an unrecognized selection would leave users with no
 * way to tell why nothing happened for a given file.
 */
export function parseTvTimeFiles(files: TvTimeFile[]): ParsedTvTimeFiles {
  const accumulator = emptyExport();
  const unrecognizedFiles: string[] = [];
  for (const file of files) {
    const kind = parseTvTimeFile(file.text, accumulator);
    if (kind === "unknown") unrecognizedFiles.push(file.name);
  }
  return { data: normalizeExport(accumulator), unrecognizedFiles };
}

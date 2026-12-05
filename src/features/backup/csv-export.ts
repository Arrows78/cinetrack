import { portableData } from "@/features/backup/portable-data";
import type { PortableData } from "@/features/backup/portable-data-common";

// Spreadsheet-friendly exports that sit beside the JSON backup, not in place of
// it: the JSON file stays the only complete, restorable format; these are flat
// read-only views of it for Excel, Numbers, Sheets or a script. Built from the
// same export the backup uses, so every number agrees with it.
//
// The column names are a data format, like the keys of the JSON file — stable
// English identifiers, never translated, so a spreadsheet or script that reads
// one export keeps working in any app language.

export const CSV_DATASETS = ["library", "history", "episodes", "ratings", "lists"] as const;
export type CsvDataset = (typeof CSV_DATASETS)[number];

type Cell = string | number | boolean | null | undefined;
type Row = Cell[];

// A cell a spreadsheet would read as a formula (=, +, -, @, or a leading tab or
// carriage return) is prefixed with an apostrophe: a title or note from TMDB or
// the user must never run as a formula when the file is opened. Numbers are
// typed, so a real negative number is left alone.
// Spelled as a code point: the character itself is invisible, and the linter rejects it in source.
const BYTE_ORDER_MARK = String.fromCharCode(0xfeff);

const FORMULA_START = /^[=+\-@\t\r]/;

function formatCell(cell: Cell): string {
  if (cell === null || cell === undefined) return "";
  if (typeof cell === "number") return Number.isFinite(cell) ? String(cell) : "";
  if (typeof cell === "boolean") return cell ? "true" : "false";
  const text = FORMULA_START.test(cell) ? `'${cell}` : cell;
  return /[",\r\n]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
}

/** RFC 4180 text: CRLF line ends, quoted where needed, a UTF-8 byte order mark so Excel reads accents correctly. */
export function toCsv(header: readonly string[], rows: Row[]): string {
  const lines = [header, ...rows].map((row) => row.map(formatCell).join(","));
  return `${BYTE_ORDER_MARK}${lines.join("\r\n")}\r\n`;
}

const list = (values: readonly string[]) => values.join("; ");

function profileNames(data: PortableData): (profileId: string | null | undefined) => string {
  const names = new Map(data.profiles.map((profile) => [profile.id, profile.name ?? profile.id]));
  return (profileId) => (profileId ? (names.get(profileId) ?? profileId) : "");
}

const LIBRARY_HEADER = [
  "profile",
  "type",
  "tmdb_id",
  "title",
  "year",
  "status",
  "favourite",
  "my_rating",
  "tmdb_rating",
  "genres",
  "tags",
  "notes",
  "started_at",
  "completed_at",
  "rewatch_count",
  "added_at",
  "updated_at",
] as const;

const HISTORY_HEADER = [
  "profile",
  "watched_at",
  "event",
  "type",
  "tmdb_id",
  "title",
  "season",
  "episode",
  "duration_minutes",
  "note",
] as const;

const EPISODES_HEADER = [
  "profile",
  "series_tmdb_id",
  "series",
  "season",
  "episode",
  "episode_tmdb_id",
  "watched",
  "watched_at",
  "rating",
] as const;

const RATINGS_HEADER = ["profile", "kind", "type", "tmdb_id", "title", "season", "episode", "rating", "scale"] as const;

const LISTS_HEADER = ["profile", "list", "description", "position", "type", "tmdb_id", "title", "added_at"] as const;

const libraryRows = (data: PortableData): Row[] => {
  const profile = profileNames(data);
  return data.library.map((item) => [
    profile(item.profileId),
    item.mediaType,
    item.mediaId,
    item.title,
    item.year,
    item.status,
    item.favourite,
    item.userRating,
    item.rating,
    list(item.genres),
    list(item.tags),
    item.notes,
    item.startedAt,
    item.completedAt,
    item.rewatchCount,
    item.createdAt,
    item.updatedAt,
  ]);
};

// Oldest first, in the order they were logged for events sharing a date.
const historyRows = (data: PortableData): Row[] => {
  const profile = profileNames(data);
  return [...data.viewingEvents]
    .sort(
      (left, right) => left.watchedAt.localeCompare(right.watchedAt) || (left.insertSeq ?? 0) - (right.insertSeq ?? 0)
    )
    .map((event) => [
      profile(event.profileId),
      event.watchedAt,
      event.eventType,
      event.mediaType,
      event.mediaId,
      event.title,
      event.seasonNumber,
      event.episodeNumber,
      event.durationMinutes,
      event.note,
    ]);
};

/** The series' title by profile and id — episode rows carry only the ids. */
function seriesTitles(data: PortableData): (profileId: string | null | undefined, seriesId: number) => string {
  const titles = new Map<string, string>();
  for (const series of data.trackedSeries) titles.set(`${series.profileId ?? ""}:${series.seriesId}`, series.title);
  for (const item of data.library)
    if (item.mediaType === "series" && !titles.has(`${item.profileId}:${item.mediaId}`))
      titles.set(`${item.profileId}:${item.mediaId}`, item.title);
  return (profileId, seriesId) => titles.get(`${profileId ?? ""}:${seriesId}`) ?? "";
}

const sortedEpisodes = (data: PortableData) =>
  [...data.episodeProgress].sort(
    (left, right) =>
      (left.profileId ?? "").localeCompare(right.profileId ?? "") ||
      left.seriesId - right.seriesId ||
      left.seasonNumber - right.seasonNumber ||
      left.episodeNumber - right.episodeNumber
  );

const episodeRows = (data: PortableData): Row[] => {
  const profile = profileNames(data);
  const title = seriesTitles(data);
  return sortedEpisodes(data).map((episode) => [
    profile(episode.profileId),
    episode.seriesId,
    title(episode.profileId, episode.seriesId),
    episode.seasonNumber,
    episode.episodeNumber,
    episode.episodeId,
    episode.watched,
    episode.watchedAt,
    episode.rating,
  ]);
};

// Titles are rated 1-10, episodes 1-5: one row per rating, with its scale
// stated so the two are never averaged by accident.
const ratingRows = (data: PortableData): Row[] => {
  const profile = profileNames(data);
  const title = seriesTitles(data);
  const titles = data.library
    .filter((item) => item.userRating != null)
    .map((item): Row => [
      profile(item.profileId),
      "title",
      item.mediaType,
      item.mediaId,
      item.title,
      null,
      null,
      item.userRating,
      "1-10",
    ]);
  const episodes = sortedEpisodes(data)
    .filter((episode) => episode.rating != null)
    .map((episode): Row => [
      profile(episode.profileId),
      "episode",
      "series",
      episode.seriesId,
      title(episode.profileId, episode.seriesId),
      episode.seasonNumber,
      episode.episodeNumber,
      episode.rating,
      "1-5",
    ]);
  return [...titles, ...episodes];
};

// One row per list item; a list with no items still gets a row, so an empty
// list is not silently missing from the file.
const listRows = (data: PortableData): Row[] => {
  const profile = profileNames(data);
  return data.customLists.flatMap((customList): Row[] => {
    const items = data.customListItems
      .filter((item) => item.listId === customList.id)
      .sort((a, b) => a.position - b.position);
    const base = [profile(customList.profileId), customList.name, customList.description];
    if (!items.length) return [[...base, null, null, null, null, null]];
    return items.map((item) => [...base, item.position, item.mediaType, item.mediaId, item.title, item.addedAt]);
  });
};

const BUILDERS: Record<CsvDataset, { header: readonly string[]; rows: (data: PortableData) => Row[] }> = {
  library: { header: LIBRARY_HEADER, rows: libraryRows },
  history: { header: HISTORY_HEADER, rows: historyRows },
  episodes: { header: EPISODES_HEADER, rows: episodeRows },
  ratings: { header: RATINGS_HEADER, rows: ratingRows },
  lists: { header: LISTS_HEADER, rows: listRows },
};

/** One dataset of an already-exported backup as CSV text. */
export function buildCsv(dataset: CsvDataset, data: PortableData): string {
  const { header, rows } = BUILDERS[dataset];
  return toCsv(header, rows(data));
}

/** `cinetrack-library-2026-06-15T10-00-00-000Z.csv` — colons and dots swapped out (Windows rejects `:`), the full timestamp so two exports a day never overwrite each other. */
export function csvFileName(dataset: CsvDataset, exportedAt: string): string {
  return `cinetrack-${dataset}-${exportedAt.replace(/[:.]/g, "-")}.csv`;
}

export const csvExport = {
  /** Reads the current data (the same read the JSON backup does) and renders one dataset. */
  async export(dataset: CsvDataset): Promise<{ filename: string; contents: string }> {
    const backup = await portableData.export();
    return { filename: csvFileName(dataset, backup.exportedAt), contents: buildCsv(dataset, backup.data) };
  },
};

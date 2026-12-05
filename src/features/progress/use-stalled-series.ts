import { useQuery } from "@tanstack/react-query";
import { progressRepository } from "@/features/progress/progress-repository";
import { useActiveProfileId } from "@/features/preferences/use-preferences";
import { queryKeys } from "@/shared/constants/query-keys";
import type { StalledSeries } from "@/types/media";

const DAY_MS = 24 * 60 * 60 * 1000;

// A series being watched counts as stalled once no episode has been watched
// for this long — "several weeks": long enough that it is no longer "I'll
// watch the next one tomorrow", short enough to still be worth a nudge rather
// than a graveyard. Used by the Today Hub's "needs attention" card
// (components/media/home/needs-attention-section.tsx).
export const STALLED_SERIES_DAYS = 28;

// How many stalled series to read. Wider than the card, because the card only
// keeps those with an aired episode still waiting (a show you are caught up
// on is paused by its schedule, not by you) and decides that from TMDB, not
// SQL — so the read has to leave room for the ones it will drop.
export const STALLED_SERIES_CANDIDATES = 50;

export interface StalledSeriesEntry {
  item: StalledSeries["item"];
  /** Whole days since the last episode was watched — or, when none ever was, since the series was started. */
  daysIdle: number;
  /** Whether any episode was ever watched, which decides how the idle time reads. */
  everWatched: boolean;
}

/**
 * The instant an episode must have been last watched at or before for a series
 * to be stalled: exactly `STALLED_SERIES_DAYS` whole days before `now`. Sent to
 * Rust, which does the filtering and ordering in SQL (`list_stalled_series`).
 */
export function stalledCutoff(now: Date): Date {
  return new Date(now.getTime() - STALLED_SERIES_DAYS * DAY_MS);
}

/**
 * Exported for isolated unit testing — attaches the whole-days idle time to
 * series Rust already selected. It counts from the same instant the SQL did:
 * the last watched episode, else when the series was started, else when it
 * was last touched.
 */
export function toStalledEntries(rows: StalledSeries[], now: Date): StalledSeriesEntry[] {
  return rows.map(({ item, lastWatchedAt }) => {
    const since = lastWatchedAt ?? item.startedAt ?? item.updatedAt;
    return {
      item,
      daysIdle: Math.max(0, Math.floor((now.getTime() - new Date(since).getTime()) / DAY_MS)),
      everWatched: lastWatchedAt !== null,
    };
  });
}

/** Up to `limit` series being watched with no episode watched for `STALLED_SERIES_DAYS`, most recently stalled first. */
export function useStalledSeries(limit: number = STALLED_SERIES_CANDIDATES) {
  const profileId = useActiveProfileId();
  return useQuery({
    // Nested under the library key: every library write — a status move, and
    // any watch (which also reaches the library domain) — already invalidates
    // this prefix.
    queryKey: [...queryKeys.local.library(profileId), "stalledSeries", limit],
    queryFn: async () => {
      const now = new Date();
      const rows = await progressRepository.listStalledSeries(stalledCutoff(now).toISOString(), limit);
      return toStalledEntries(rows, now);
    },
  });
}

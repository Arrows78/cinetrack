import type { NextEpisodeResult } from "@/features/progress/use-watch-next";
import type { StalledSeriesEntry } from "@/features/progress/use-stalled-series";
import type { Episode } from "@/types/media";

export interface StalledNudge {
  entry: StalledSeriesEntry;
  /** The aired episode "Resume" opens. */
  nextEpisode: Episode;
  /** Aired episodes still unwatched, the same count the backlog row shows. */
  remaining: number;
}

/**
 * The stalled series worth nudging: those with an aired episode actually
 * waiting. A show you are caught up on — or whose next episode hasn't aired —
 * has stopped because of its schedule, not because you did, and resuming,
 * pausing or dropping it would be noise. `nextEpisodeResults` is the same
 * per-series resolution the Today Hub's other cards already fetch, so a series
 * it has not resolved (yet, or because TMDB failed) is left out rather than
 * guessed at. The order Rust gave (most recently stalled first) is kept.
 */
export function selectStalledSeries(
  stalled: StalledSeriesEntry[],
  nextEpisodeResults: NextEpisodeResult[]
): StalledNudge[] {
  const resolved = new Map(
    nextEpisodeResults.flatMap((result) => (result.nextEpisode ? [[result.series.seriesId, result] as const] : []))
  );
  return stalled.flatMap((entry) => {
    const result = resolved.get(entry.item.mediaId);
    return result?.nextEpisode ? [{ entry, nextEpisode: result.nextEpisode, remaining: result.remaining }] : [];
  });
}

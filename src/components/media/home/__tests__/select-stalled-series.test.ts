import { describe, expect, it } from "vitest";
import { selectStalledSeries } from "../select-stalled-series";
import type { NextEpisodeResult } from "@/features/progress/use-watch-next";
import type { StalledSeriesEntry } from "@/features/progress/use-stalled-series";

const entry = (mediaId: number): StalledSeriesEntry =>
  ({ item: { mediaId, title: `Show ${mediaId}` }, daysIdle: 30, everWatched: true }) as StalledSeriesEntry;

const result = (seriesId: number, nextEpisode: object | null, remaining = 2): NextEpisodeResult =>
  ({ series: { seriesId }, nextEpisode, remaining, isLoading: false, isError: false }) as unknown as NextEpisodeResult;

describe("selectStalledSeries", () => {
  it("keeps a stalled series with an aired episode waiting, with that episode and the count", () => {
    const next = { id: 9, seasonNumber: 2, episodeNumber: 3 };

    const [nudge] = selectStalledSeries([entry(1)], [result(1, next, 4)]);

    expect(nudge).toEqual({ entry: entry(1), nextEpisode: next, remaining: 4 });
  });

  it("drops a stalled series that is caught up, and one nothing was resolved for", () => {
    const nudges = selectStalledSeries([entry(1), entry(2), entry(3)], [result(1, null), result(3, { id: 5 })]);

    expect(nudges.map(({ entry: { item } }) => item.mediaId)).toEqual([3]);
  });

  it("keeps the order it was given", () => {
    const next = { id: 1, seasonNumber: 1, episodeNumber: 1 };

    const nudges = selectStalledSeries(
      [entry(3), entry(1), entry(2)],
      [result(1, next), result(2, next), result(3, next)]
    );

    expect(nudges.map(({ entry: { item } }) => item.mediaId)).toEqual([3, 1, 2]);
  });

  it("is empty when nothing is stalled", () => {
    expect(selectStalledSeries([], [result(1, { id: 1 })])).toEqual([]);
  });
});

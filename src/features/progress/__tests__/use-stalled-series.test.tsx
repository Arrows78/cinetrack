import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { renderHook } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import type { PropsWithChildren } from "react";
import {
  STALLED_SERIES_CANDIDATES,
  STALLED_SERIES_DAYS,
  stalledCutoff,
  toStalledEntries,
  useStalledSeries,
} from "../use-stalled-series";
import type { LibraryItem, StalledSeries } from "@/types/media";

const listStalledMock = vi.hoisted(() => vi.fn());
vi.mock("@/features/progress/progress-repository", () => ({
  progressRepository: { listStalledSeries: listStalledMock },
}));
vi.mock("@/features/preferences/use-preferences", () => ({
  useActiveProfileId: () => "default",
}));

function makeItem(overrides: Partial<LibraryItem> = {}): LibraryItem {
  return {
    id: "l1",
    profileId: "default",
    mediaId: 7,
    mediaType: "series",
    title: "Severance",
    posterPath: null,
    backdropPath: null,
    year: 2022,
    rating: 8.7,
    genres: [],
    status: "watching",
    favourite: false,
    userRating: null,
    notes: null,
    tags: [],
    startedAt: "2026-01-01T00:00:00.000Z",
    completedAt: null,
    rewatchCount: 0,
    createdAt: "2026-01-01T00:00:00.000Z",
    updatedAt: "2026-02-01T00:00:00.000Z",
    ...overrides,
  };
}

const now = new Date("2026-06-15T00:00:00.000Z");
const daysAgo = (days: number) => new Date(now.getTime() - days * 24 * 60 * 60 * 1000).toISOString();

describe("stalled series cutoff and entries", () => {
  it("puts the cutoff exactly STALLED_SERIES_DAYS before now", () => {
    expect(stalledCutoff(now).toISOString()).toBe(daysAgo(STALLED_SERIES_DAYS));
  });

  it("counts the idle days from the last watched episode", () => {
    const row: StalledSeries = {
      item: makeItem(),
      lastWatchedAt: new Date(now.getTime() - 45.9 * 86_400_000).toISOString(),
    };

    expect(toStalledEntries([row], now)).toEqual([{ item: row.item, daysIdle: 45, everWatched: true }]);
  });

  it("counts from when the series was started when no episode was ever watched, then from its last update", () => {
    const started = makeItem({ startedAt: daysAgo(60), updatedAt: daysAgo(10) });
    const untouched = makeItem({ mediaId: 8, startedAt: null, updatedAt: daysAgo(35) });

    expect(
      toStalledEntries(
        [
          { item: started, lastWatchedAt: null },
          { item: untouched, lastWatchedAt: null },
        ],
        now
      )
    ).toEqual([
      { item: started, daysIdle: 60, everWatched: false },
      { item: untouched, daysIdle: 35, everWatched: false },
    ]);
  });

  it("never reports a negative idle time for an instant slightly in the future", () => {
    const row: StalledSeries = { item: makeItem(), lastWatchedAt: new Date(now.getTime() + 60_000).toISOString() };

    expect(toStalledEntries([row], now)[0]?.daysIdle).toBe(0);
  });
});

describe("useStalledSeries", () => {
  beforeEach(() => {
    listStalledMock.mockReset();
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(now);
  });
  afterEach(() => vi.useRealTimers());

  it("asks Rust for the series last watched before the cutoff, with room for the ones the card drops, and stamps their idle time", async () => {
    const item = makeItem();
    listStalledMock.mockResolvedValue([{ item, lastWatchedAt: "2026-04-16T00:00:00.000Z" }]);
    const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    const wrapper = ({ children }: PropsWithChildren) => (
      <QueryClientProvider client={client}>{children}</QueryClientProvider>
    );

    const { result } = renderHook(() => useStalledSeries(), { wrapper });
    await vi.waitFor(() => expect(result.current.isSuccess).toBe(true));

    expect(listStalledMock).toHaveBeenCalledWith("2026-05-18T00:00:00.000Z", STALLED_SERIES_CANDIDATES);
    expect(result.current.data).toEqual([{ item, daysIdle: 60, everWatched: true }]);
  });
});

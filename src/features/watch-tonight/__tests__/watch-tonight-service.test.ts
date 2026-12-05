import { beforeEach, describe, expect, it, vi } from "vitest";
import type { Movie, Series } from "@/types/media";
import { mapMovieDto } from "@/features/media/api/mapper";

const mocks = vi.hoisted(() => ({
  plannedCandidates: vi.fn(),
  idsMatchingFilters: vi.fn(),
  completedCandidates: vi.fn(),
  getMovieDetails: vi.fn(),
  getSeriesDetails: vi.fn(),
  getWatchAvailability: vi.fn(),
  discoverMovies: vi.fn(),
  discoverSeries: vi.fn(),
  loggerWarn: vi.fn(),
  listDismissed: vi.fn(),
  bestRecommendationSeed: vi.fn(),
  getRecommendations: vi.fn(),
}));

vi.mock("@/features/library/library-repository", () => ({
  libraryRepository: {
    plannedCandidates: mocks.plannedCandidates,
    idsMatchingFilters: mocks.idsMatchingFilters,
    completedCandidates: mocks.completedCandidates,
    bestRecommendationSeed: mocks.bestRecommendationSeed,
  },
}));

vi.mock("@/features/recommendations/recommendations-repository", () => ({
  recommendationsRepository: {
    listDismissed: mocks.listDismissed,
  },
}));

vi.mock("@/features/media/media-repository", () => ({
  mediaRepository: {
    getMovieDetails: mocks.getMovieDetails,
    getSeriesDetails: mocks.getSeriesDetails,
    getWatchAvailability: mocks.getWatchAvailability,
    getRecommendations: mocks.getRecommendations,
    discoverMovies: mocks.discoverMovies,
    discoverSeries: mocks.discoverSeries,
  },
}));

vi.mock("@/shared/lib/logger", () => ({
  logger: { warn: mocks.loggerWarn },
}));

import { queryClient } from "@/app/query-client";
import { watchTonightService } from "../watch-tonight-service";

const movie = (id: number, overrides: Partial<Movie> = {}): Movie => ({
  id,
  mediaType: "movie",
  title: `Film ${id}`,
  overview: "",
  genres: [],
  genreIds: [],
  cast: [],
  runtime: 100,
  ...overrides,
});

const series = (id: number, overrides: Partial<Series> = {}): Series => ({
  id,
  mediaType: "series",
  title: `Série ${id}`,
  overview: "",
  genres: [],
  genreIds: [],
  cast: [],
  numberOfSeasons: 1,
  seasons: [],
  runtime: 40,
  ...overrides,
});

interface LibraryFixtureItem {
  mediaId: number;
  mediaType: "movie" | "series";
  status: "planned" | "completed";
  /** Only relevant for `status: "completed"` items — feeds the genre-affinity ranking signal (see completedCandidates in watch-tonight-service.ts). Canonical English labels, same format as LibraryItem.genres. */
  genres?: string[];
}

// pickMovies/pickSeries now get their planned candidates from
// list_planned_library_candidates_impl (pre-filtered/sorted server-side)
// and their hide-watched check from a completed-only key set
// (list_library_ids_matching_filters_impl) instead of a single full
// libraryRepository.list() array filtered in JS — this stands in for both,
// splitting one fixture array into the two shapes the real commands return.
function seedLibrary(items: LibraryFixtureItem[]) {
  mocks.plannedCandidates.mockImplementation((mediaType: "movie" | "series") =>
    Promise.resolve(
      items
        .filter((item) => item.mediaType === mediaType && item.status === "planned")
        .map((item) => ({ mediaId: item.mediaId, mediaType: item.mediaType }))
    )
  );
  mocks.idsMatchingFilters.mockResolvedValue(
    items
      .filter((item) => item.status === "completed")
      .map((item) => ({ mediaId: item.mediaId, mediaType: item.mediaType }))
  );
  mocks.completedCandidates.mockImplementation((mediaType: "movie" | "series") =>
    Promise.resolve(
      items
        .filter((item) => item.mediaType === mediaType && item.status === "completed")
        .map((item) => ({ mediaId: item.mediaId, mediaType: item.mediaType, genres: item.genres ?? [] }))
    )
  );
}

describe("watchTonightService", () => {
  it("matches a planned movie's country using the actual TMDB mapping", async () => {
    seedLibrary([{ mediaId: 40, mediaType: "movie", status: "planned" }]);
    mocks.getMovieDetails.mockResolvedValueOnce(
      mapMovieDto({
        id: 40,
        title: "Film français",
        original_title: "Film français",
        overview: "",
        poster_path: null,
        backdrop_path: null,
        release_date: "2024-01-01",
        vote_average: 8,
        production_countries: [{ iso_3166_1: "FR", name: "France" }],
      })
    );
    const result = await watchTonightService.pick({ originCountry: "FR" });
    expect(result.movies.map((item) => item.id)).toEqual([40]);
    expect(mocks.discoverMovies).not.toHaveBeenCalled();
  });

  beforeEach(() => {
    queryClient.clear();
    vi.clearAllMocks();
    seedLibrary([]);
    mocks.listDismissed.mockResolvedValue([]);
    mocks.bestRecommendationSeed.mockResolvedValue(null);
    mocks.getRecommendations.mockResolvedValue({ page: 1, totalPages: 1, totalResults: 0, results: [] });
    mocks.discoverMovies.mockResolvedValue({
      page: 1,
      totalPages: 1,
      totalResults: 4,
      results: [movie(1), movie(2), movie(3), movie(4)],
    });
    mocks.discoverSeries.mockResolvedValue({
      page: 1,
      totalPages: 1,
      totalResults: 4,
      results: [series(1), series(2), series(3), series(4)],
    });
  });

  it("falls back to catalogue discovery for both types for a new user without filters", async () => {
    const result = await watchTonightService.pick({});

    expect(mocks.discoverMovies).toHaveBeenCalledWith({
      genre: undefined,
      provider: undefined,
      maxRuntime: undefined,
      originCountry: undefined,
    });
    expect(mocks.discoverSeries).toHaveBeenCalledWith({
      genre: undefined,
      provider: undefined,
      maxRuntime: undefined,
      originCountry: undefined,
    });
    expect(result.movies).toHaveLength(4);
    expect(result.series).toHaveLength(4);
  });

  it("keeps planned movies only when the selected provider is available", async () => {
    seedLibrary([
      { mediaId: 10, mediaType: "movie", status: "planned" },
      { mediaId: 11, mediaType: "movie", status: "planned" },
    ]);
    mocks.getMovieDetails.mockImplementation((id: number) => Promise.resolve(movie(id)));
    mocks.getWatchAvailability.mockImplementation((_type: string, id: number) =>
      Promise.resolve({
        link: null,
        flatrate: id === 10 ? [{ id: 8, name: "Provider" }] : [],
        free: [],
        rent: [],
        buy: [],
      })
    );

    const result = await watchTonightService.pick({ provider: 8 });

    expect(result.movies.map((item) => item.id)).toEqual([10]);
    expect(mocks.discoverMovies).not.toHaveBeenCalled();
  });

  it("keeps planned series only when the selected provider is available", async () => {
    seedLibrary([
      { mediaId: 20, mediaType: "series", status: "planned" },
      { mediaId: 21, mediaType: "series", status: "planned" },
    ]);
    mocks.getSeriesDetails.mockImplementation((id: number) => Promise.resolve(series(id)));
    mocks.getWatchAvailability.mockImplementation((_type: string, id: number) =>
      Promise.resolve({
        link: null,
        flatrate: id === 20 ? [{ id: 8, name: "Provider" }] : [],
        free: [],
        rent: [],
        buy: [],
      })
    );

    const result = await watchTonightService.pick({ provider: 8 });

    expect(result.series.map((item) => item.id)).toEqual([20]);
    expect(mocks.discoverSeries).not.toHaveBeenCalled();
  });

  it("filters series candidates by the series-specific genre id and by episode runtime", async () => {
    seedLibrary([
      { mediaId: 30, mediaType: "series", status: "planned" },
      { mediaId: 31, mediaType: "series", status: "planned" },
    ]);
    mocks.getSeriesDetails.mockImplementation((id: number) =>
      Promise.resolve(series(id, { genreIds: id === 30 ? [10765] : [35], runtime: id === 30 ? 30 : 90 }))
    );

    const result = await watchTonightService.pick({ genreSeries: 10765, maxRuntime: 45 });

    expect(result.series.map((item) => item.id)).toEqual([30]);
  });

  it("excludes a title with an unknown or zero runtime when a maximum runtime is set, but keeps it with no limit", async () => {
    seedLibrary([
      { mediaId: 50, mediaType: "movie", status: "planned" },
      { mediaId: 51, mediaType: "movie", status: "planned" },
      { mediaId: 52, mediaType: "movie", status: "planned" },
      { mediaId: 60, mediaType: "series", status: "planned" },
      { mediaId: 61, mediaType: "series", status: "planned" },
    ]);
    const runtimes: Record<number, number | undefined> = { 50: 90, 51: undefined, 52: 0, 60: 30, 61: undefined };
    mocks.getMovieDetails.mockImplementation((id: number) => Promise.resolve(movie(id, { runtime: runtimes[id] })));
    mocks.getSeriesDetails.mockImplementation((id: number) => Promise.resolve(series(id, { runtime: runtimes[id] })));

    const limited = await watchTonightService.pick({ maxRuntime: 120 });
    expect(limited.movies.map((item) => item.id)).toEqual([50]);
    expect(limited.series.map((item) => item.id)).toEqual([60]);

    const unlimited = await watchTonightService.pick({});
    expect(unlimited.movies.map((item) => item.id).sort()).toEqual([50, 51, 52]);
    expect(unlimited.series.map((item) => item.id).sort()).toEqual([60, 61]);
  });

  it("filters planned candidates by origin country, and passes it through to the catalogue fallback", async () => {
    seedLibrary([
      { mediaId: 40, mediaType: "movie", status: "planned" },
      { mediaId: 41, mediaType: "movie", status: "planned" },
    ]);
    mocks.getMovieDetails.mockImplementation((id: number) =>
      Promise.resolve(movie(id, { country: id === 40 ? ["KR"] : ["US"] }))
    );

    const result = await watchTonightService.pick({ originCountry: "KR" });

    expect(result.movies.map((item) => item.id)).toEqual([40]);
    expect(mocks.discoverSeries).toHaveBeenCalledWith(expect.objectContaining({ originCountry: "KR" }));
  });

  it("logs a warning and drops the candidate when getMovieDetails rejects for one planned movie, without failing the whole pick", async () => {
    seedLibrary([
      { mediaId: 40, mediaType: "movie", status: "planned" },
      { mediaId: 41, mediaType: "movie", status: "planned" },
    ]);
    mocks.getMovieDetails.mockImplementation((id: number) =>
      id === 40 ? Promise.reject(new Error("network down")) : Promise.resolve(movie(id))
    );

    const result = await watchTonightService.pick({});

    expect(result.movies.map((item) => item.id)).toEqual([41]);
    expect(mocks.discoverMovies).not.toHaveBeenCalled();
    expect(mocks.loggerWarn).toHaveBeenCalledWith(expect.stringContaining("40"));
  });

  it("logs a warning and drops the candidate when getSeriesDetails rejects for one planned series, without failing the whole pick", async () => {
    seedLibrary([
      { mediaId: 50, mediaType: "series", status: "planned" },
      { mediaId: 51, mediaType: "series", status: "planned" },
    ]);
    mocks.getSeriesDetails.mockImplementation((id: number) =>
      id === 50 ? Promise.reject(new Error("network down")) : Promise.resolve(series(id))
    );

    const result = await watchTonightService.pick({});

    expect(result.series.map((item) => item.id)).toEqual([51]);
    expect(mocks.discoverSeries).not.toHaveBeenCalled();
    expect(mocks.loggerWarn).toHaveBeenCalledWith(expect.stringContaining("50"));
  });

  it("keeps a planned candidate available on any of several preferred providers (OR match)", async () => {
    seedLibrary([
      { mediaId: 10, mediaType: "movie", status: "planned" },
      { mediaId: 11, mediaType: "movie", status: "planned" },
      { mediaId: 12, mediaType: "movie", status: "planned" },
    ]);
    mocks.getMovieDetails.mockImplementation((id: number) => Promise.resolve(movie(id)));
    mocks.getWatchAvailability.mockImplementation((_type: string, id: number) =>
      Promise.resolve({
        link: null,
        flatrate: id === 10 ? [{ id: 8, name: "Netflix" }] : id === 11 ? [{ id: 337, name: "Disney+" }] : [],
        free: [],
        rent: [],
        buy: [],
      })
    );

    const result = await watchTonightService.pick({ provider: [8, 337] });

    expect(result.movies.map((item) => item.id).sort()).toEqual([10, 11]);
    expect(mocks.discoverMovies).not.toHaveBeenCalled();
  });

  it("joins multiple provider ids with a pipe when falling back to catalogue discovery", async () => {
    seedLibrary([]);

    await watchTonightService.pick({ provider: [8, 337] });

    expect(mocks.discoverMovies).toHaveBeenCalledWith({
      genre: undefined,
      provider: [8, 337],
      maxRuntime: undefined,
      originCountry: undefined,
    });
    expect(mocks.discoverSeries).toHaveBeenCalledWith({
      genre: undefined,
      provider: [8, 337],
      maxRuntime: undefined,
      originCountry: undefined,
    });
  });

  it("drops a catalogue-fallback movie already completed in the library when hideWatched is on", async () => {
    seedLibrary([{ mediaId: 2, mediaType: "movie", status: "completed" }]);

    const result = await watchTonightService.pick({ hideWatched: true });

    expect(result.movies.map((item) => item.id)).not.toContain(2);
  });

  it("drops a catalogue-fallback series already completed in the library when hideWatched is on", async () => {
    seedLibrary([{ mediaId: 2, mediaType: "series", status: "completed" }]);

    const result = await watchTonightService.pick({ hideWatched: true });

    expect(result.series.map((item) => item.id)).not.toContain(2);
  });

  it("keeps an already-completed catalogue-fallback title when hideWatched is off (the default)", async () => {
    seedLibrary([{ mediaId: 2, mediaType: "movie", status: "completed" }]);

    const result = await watchTonightService.pick({});

    expect(result.movies.map((item) => item.id)).toContain(2);
  });

  it("always drops a dismissed ('not interested') movie, regardless of hideWatched", async () => {
    mocks.listDismissed.mockResolvedValue([{ mediaId: 2, mediaType: "movie", title: "Film 2" }]);

    const result = await watchTonightService.pick({});

    expect(result.movies.map((item) => item.id)).not.toContain(2);
  });

  it("always drops a dismissed ('not interested') series, regardless of hideWatched", async () => {
    mocks.listDismissed.mockResolvedValue([{ mediaId: 3, mediaType: "series", title: "Série 3" }]);

    const result = await watchTonightService.pick({});

    expect(result.series.map((item) => item.id)).not.toContain(3);
  });

  it("falls back to the catalogue when the only planned candidates are dismissed, instead of returning nothing", async () => {
    seedLibrary([{ mediaId: 10, mediaType: "movie", status: "planned" }]);
    mocks.getMovieDetails.mockResolvedValue(movie(10));
    mocks.listDismissed.mockResolvedValue([{ mediaId: 10, mediaType: "movie", title: "Film 10" }]);

    const result = await watchTonightService.pick({});

    expect(mocks.discoverMovies).toHaveBeenCalled();
    expect(result.movies.map((item) => item.id).sort()).toEqual([1, 2, 3, 4]);
  });

  it("never returns a dismissed planned title, even when other planned titles remain", async () => {
    seedLibrary([
      { mediaId: 10, mediaType: "movie", status: "planned" },
      { mediaId: 11, mediaType: "movie", status: "planned" },
    ]);
    mocks.getMovieDetails.mockImplementation((id: number) => Promise.resolve(movie(id)));
    mocks.listDismissed.mockResolvedValue([{ mediaId: 10, mediaType: "movie", title: "Film 10" }]);

    const result = await watchTonightService.pick({});

    expect(result.movies.map((item) => item.id)).toEqual([11]);
  });

  it("still returns the series picks when only the movie catalogue is unreachable", async () => {
    mocks.discoverMovies.mockRejectedValue(new Error("network down"));

    const result = await watchTonightService.pick({});

    expect(result.movies).toEqual([]);
    expect(result.series).toHaveLength(4);
    expect(mocks.loggerWarn).toHaveBeenCalled();
  });

  it("rejects when neither catalogue is reachable, so the page can show its error state", async () => {
    mocks.discoverMovies.mockRejectedValue(new Error("network down"));
    mocks.discoverSeries.mockRejectedValue(new Error("network down"));

    await expect(watchTonightService.pick({})).rejects.toThrow("network down");
  });

  it("caps picks at PICKS_PER_TYPE (8) when more planned candidates match than that, for both movies and series", async () => {
    seedLibrary([
      { mediaId: 60, mediaType: "movie", status: "planned" },
      { mediaId: 61, mediaType: "movie", status: "planned" },
      { mediaId: 62, mediaType: "movie", status: "planned" },
      { mediaId: 63, mediaType: "movie", status: "planned" },
      { mediaId: 64, mediaType: "movie", status: "planned" },
      { mediaId: 65, mediaType: "movie", status: "planned" },
      { mediaId: 66, mediaType: "movie", status: "planned" },
      { mediaId: 67, mediaType: "movie", status: "planned" },
      { mediaId: 68, mediaType: "movie", status: "planned" },
      { mediaId: 70, mediaType: "series", status: "planned" },
      { mediaId: 71, mediaType: "series", status: "planned" },
      { mediaId: 72, mediaType: "series", status: "planned" },
      { mediaId: 73, mediaType: "series", status: "planned" },
      { mediaId: 74, mediaType: "series", status: "planned" },
      { mediaId: 75, mediaType: "series", status: "planned" },
      { mediaId: 76, mediaType: "series", status: "planned" },
      { mediaId: 77, mediaType: "series", status: "planned" },
    ]);
    mocks.getMovieDetails.mockImplementation((id: number) => Promise.resolve(movie(id)));
    mocks.getSeriesDetails.mockImplementation((id: number) => Promise.resolve(series(id)));

    const result = await watchTonightService.pick({});

    expect(result.movies).toHaveLength(8);
    expect(result.series).toHaveLength(8);
    expect(mocks.discoverMovies).not.toHaveBeenCalled();
    expect(mocks.discoverSeries).not.toHaveBeenCalled();
  });

  describe("ranking and reason", () => {
    it("ranks a candidate matching the profile's completed-genre affinity above one that doesn't, with a genre reason", async () => {
      seedLibrary([
        { mediaId: 1, mediaType: "movie", status: "completed", genres: ["Drama"] },
        { mediaId: 2, mediaType: "movie", status: "completed", genres: ["Drama"] },
        { mediaId: 100, mediaType: "movie", status: "planned" },
        { mediaId: 101, mediaType: "movie", status: "planned" },
      ]);
      mocks.getMovieDetails.mockImplementation(
        (id: number) => Promise.resolve(movie(id, { genreIds: id === 100 ? [18] : [27], runtime: 150 })) // 18 = Drama, 27 = Horror
      );

      const result = await watchTonightService.pick({});

      expect(result.movies.map((item) => item.id)).toEqual([100, 101]);
      expect(result.movies[0]?.watchTonightReason).toEqual({ kind: "genre", genreLabelKey: "genres.drama" });
      expect(result.movies[1]?.watchTonightReason).toBeNull();
    });

    it("falls back to a highlyRated reason, ranked by rating, when no candidate matches the genre affinity", async () => {
      seedLibrary([
        { mediaId: 200, mediaType: "movie", status: "planned" },
        { mediaId: 201, mediaType: "movie", status: "planned" },
      ]);
      mocks.getMovieDetails.mockImplementation((id: number) =>
        Promise.resolve(movie(id, { rating: id === 200 ? 9 : 5, runtime: 150 }))
      );

      const result = await watchTonightService.pick({});

      expect(result.movies.map((item) => item.id)).toEqual([200, 201]);
      expect(result.movies[0]?.watchTonightReason).toEqual({ kind: "highlyRated" });
      expect(result.movies[1]?.watchTonightReason).toBeNull();
    });

    it("does not surface a genre reason off a single completed title in that genre — ranking only, no explanation", async () => {
      seedLibrary([
        { mediaId: 1, mediaType: "movie", status: "completed", genres: ["Drama"] },
        { mediaId: 300, mediaType: "movie", status: "planned" },
      ]);
      mocks.getMovieDetails.mockImplementation((id: number) =>
        Promise.resolve(movie(id, { genreIds: [18], rating: 5, runtime: 150 }))
      );

      const result = await watchTonightService.pick({});

      expect(result.movies[0]?.watchTonightReason).toBeNull();
    });
  });

  describe("more reasons", () => {
    const watchProviders = (flatrate: Array<{ id: number; name: string }>) => ({
      link: null,
      flatrate,
      free: [],
      rent: [],
      buy: [],
    });
    const recommendations = (items: Array<Movie | Series>) => ({
      page: 1,
      totalPages: 1,
      totalResults: items.length,
      results: items,
    });
    const likedSeed = (overrides: Record<string, unknown> = {}) => ({
      mediaId: 329865,
      mediaType: "movie",
      title: "Arrival",
      favourite: true,
      userRating: null,
      ...overrides,
    });

    it("explains a pick recommended from a favourite title with 'Because you liked …'", async () => {
      seedLibrary([
        { mediaId: 400, mediaType: "movie", status: "planned" },
        { mediaId: 401, mediaType: "movie", status: "planned" },
      ]);
      mocks.getMovieDetails.mockImplementation((id: number) => Promise.resolve(movie(id, { runtime: 150 })));
      mocks.bestRecommendationSeed.mockResolvedValue(likedSeed());
      mocks.getRecommendations.mockResolvedValue(recommendations([movie(400)]));

      const result = await watchTonightService.pick({});

      expect(mocks.getRecommendations).toHaveBeenCalledWith("movie", 329865);
      const reasons = Object.fromEntries(result.movies.map((item) => [item.id, item.watchTonightReason]));
      expect(reasons[400]).toEqual({ kind: "becauseYouLiked", title: "Arrival" });
      expect(reasons[401]).toBeNull();
    });

    it("also counts a title the profile rated 7 or more as liked", async () => {
      seedLibrary([{ mediaId: 400, mediaType: "movie", status: "planned" }]);
      mocks.getMovieDetails.mockImplementation((id: number) => Promise.resolve(movie(id, { runtime: 150 })));
      mocks.bestRecommendationSeed.mockResolvedValue(likedSeed({ favourite: false, userRating: 7 }));
      mocks.getRecommendations.mockResolvedValue(recommendations([movie(400)]));

      const result = await watchTonightService.pick({});

      expect(result.movies[0]?.watchTonightReason).toEqual({ kind: "becauseYouLiked", title: "Arrival" });
    });

    it("never claims a liked title when the seed is only a completed or in-progress one", async () => {
      seedLibrary([{ mediaId: 400, mediaType: "movie", status: "planned" }]);
      mocks.getMovieDetails.mockImplementation((id: number) => Promise.resolve(movie(id, { runtime: 150 })));
      mocks.bestRecommendationSeed.mockResolvedValue(likedSeed({ favourite: false, userRating: 6 }));

      const result = await watchTonightService.pick({});

      expect(mocks.getRecommendations).not.toHaveBeenCalled();
      expect(result.movies[0]?.watchTonightReason).toBeNull();
    });

    it("keeps a series out of a movie seed's recommendations", async () => {
      seedLibrary([{ mediaId: 400, mediaType: "series", status: "planned" }]);
      mocks.getSeriesDetails.mockImplementation((id: number) => Promise.resolve(series(id)));
      mocks.bestRecommendationSeed.mockResolvedValue(likedSeed());
      // Same numeric id, different media type: a key collision must not count.
      mocks.getRecommendations.mockResolvedValue(recommendations([movie(400)]));

      const result = await watchTonightService.pick({});

      expect(result.series[0]?.watchTonightReason).toBeNull();
    });

    it("still returns the picks, and logs, when the liked-title lookup fails", async () => {
      seedLibrary([{ mediaId: 400, mediaType: "movie", status: "planned" }]);
      mocks.getMovieDetails.mockImplementation((id: number) => Promise.resolve(movie(id, { runtime: 150 })));
      mocks.bestRecommendationSeed.mockResolvedValue(likedSeed());
      mocks.getRecommendations.mockRejectedValue(new Error("tmdb down"));

      const result = await watchTonightService.pick({});

      expect(result.movies.map((item) => item.id)).toEqual([400]);
      expect(result.movies[0]?.watchTonightReason).toBeNull();
      expect(mocks.loggerWarn).toHaveBeenCalled();
    });

    it("still returns the picks, and logs, when the seed itself cannot be read", async () => {
      seedLibrary([{ mediaId: 400, mediaType: "movie", status: "planned" }]);
      mocks.getMovieDetails.mockImplementation((id: number) => Promise.resolve(movie(id, { runtime: 150 })));
      mocks.bestRecommendationSeed.mockRejectedValue(new Error("ipc down"));

      const result = await watchTonightService.pick({});

      expect(result.movies.map((item) => item.id)).toEqual([400]);
      expect(mocks.loggerWarn).toHaveBeenCalled();
    });

    it("names the profile's own service that streams the pick", async () => {
      seedLibrary([
        { mediaId: 500, mediaType: "movie", status: "planned" },
        { mediaId: 501, mediaType: "movie", status: "planned" },
      ]);
      mocks.getMovieDetails.mockImplementation((id: number) => Promise.resolve(movie(id, { runtime: 150 })));
      mocks.getWatchAvailability.mockImplementation((_type: string, id: number) =>
        Promise.resolve(watchProviders(id === 500 ? [{ id: 8, name: "Netflix" }] : [{ id: 2, name: "Apple TV" }]))
      );

      const result = await watchTonightService.pick({}, { preferredProviderIds: [337, 8] });

      const reasons = Object.fromEntries(result.movies.map((item) => [item.id, item.watchTonightReason]));
      expect(reasons[500]).toEqual({ kind: "availableOn", providerName: "Netflix" });
      expect(reasons[501]).toBeNull();
    });

    it("skips 'Available on' when the user already filtered by a provider, or has no services", async () => {
      seedLibrary([{ mediaId: 500, mediaType: "movie", status: "planned" }]);
      mocks.getMovieDetails.mockImplementation((id: number) => Promise.resolve(movie(id, { runtime: 150 })));
      mocks.getWatchAvailability.mockResolvedValue(watchProviders([{ id: 8, name: "Netflix" }]));

      const filtered = await watchTonightService.pick({ provider: 8 }, { preferredProviderIds: [8] });
      expect(filtered.movies[0]?.watchTonightReason).toBeNull();

      mocks.getWatchAvailability.mockClear();
      const noServices = await watchTonightService.pick({}, { preferredProviderIds: [] });
      expect(noServices.movies[0]?.watchTonightReason).toBeNull();
      expect(mocks.getWatchAvailability).not.toHaveBeenCalled();
    });

    it("does not look up availability for a pick a genre reason already explains", async () => {
      seedLibrary([
        { mediaId: 1, mediaType: "movie", status: "completed", genres: ["Drama"] },
        { mediaId: 2, mediaType: "movie", status: "completed", genres: ["Drama"] },
        { mediaId: 600, mediaType: "movie", status: "planned" },
      ]);
      mocks.getMovieDetails.mockImplementation((id: number) => Promise.resolve(movie(id, { genreIds: [18] })));
      mocks.getWatchAvailability.mockResolvedValue(watchProviders([{ id: 8, name: "Netflix" }]));

      const result = await watchTonightService.pick({}, { preferredProviderIds: [8] });

      expect(result.movies[0]?.watchTonightReason).toEqual({ kind: "genre", genreLabelKey: "genres.drama" });
      // (The series side has no planned title, so its catalogue picks are looked up — the movie is not.)
      expect(mocks.getWatchAvailability).not.toHaveBeenCalledWith("movie", 600);
    });

    it("keeps going, and logs, when one pick's availability cannot be fetched", async () => {
      seedLibrary([{ mediaId: 500, mediaType: "movie", status: "planned" }]);
      mocks.getMovieDetails.mockImplementation((id: number) => Promise.resolve(movie(id, { runtime: 150 })));
      mocks.getWatchAvailability.mockRejectedValue(new Error("tmdb down"));

      const result = await watchTonightService.pick({}, { preferredProviderIds: [8] });

      expect(result.movies.map((item) => item.id)).toEqual([500]);
      expect(result.movies[0]?.watchTonightReason).toBeNull();
      expect(mocks.loggerWarn).toHaveBeenCalled();
    });

    it("says 'Under 2 hours' for a film that fits an evening when nothing else explains it", async () => {
      seedLibrary([
        { mediaId: 700, mediaType: "movie", status: "planned" },
        { mediaId: 701, mediaType: "movie", status: "planned" },
        { mediaId: 702, mediaType: "movie", status: "planned" },
      ]);
      mocks.getMovieDetails.mockImplementation((id: number) =>
        Promise.resolve(movie(id, { runtime: id === 700 ? 120 : id === 701 ? 121 : null }))
      );

      const result = await watchTonightService.pick({});

      const reasons = Object.fromEntries(result.movies.map((item) => [item.id, item.watchTonightReason]));
      expect(reasons[700]).toEqual({ kind: "underTwoHours" });
      expect(reasons[701]).toBeNull();
      expect(reasons[702]).toBeNull();
    });

    it("never says 'Under 2 hours' of a series, nor when the user already capped the duration", async () => {
      seedLibrary([
        { mediaId: 800, mediaType: "series", status: "planned" },
        { mediaId: 801, mediaType: "movie", status: "planned" },
      ]);
      mocks.getSeriesDetails.mockImplementation((id: number) => Promise.resolve(series(id, { runtime: 40 })));
      mocks.getMovieDetails.mockImplementation((id: number) => Promise.resolve(movie(id, { runtime: 90 })));

      const uncapped = await watchTonightService.pick({});
      expect(uncapped.series[0]?.watchTonightReason).toBeNull();
      expect(uncapped.movies[0]?.watchTonightReason).toEqual({ kind: "underTwoHours" });

      const capped = await watchTonightService.pick({ maxRuntime: 120 });
      expect(capped.movies[0]?.watchTonightReason).toBeNull();
    });

    it("ranks the reasons: liked, then genre, then service, then rating, then length", async () => {
      seedLibrary([
        { mediaId: 1, mediaType: "movie", status: "completed", genres: ["Drama"] },
        { mediaId: 2, mediaType: "movie", status: "completed", genres: ["Drama"] },
        { mediaId: 900, mediaType: "movie", status: "planned" },
      ]);
      mocks.getMovieDetails.mockImplementation((id: number) =>
        Promise.resolve(movie(id, { genreIds: [18], rating: 9, runtime: 90 }))
      );
      mocks.getWatchAvailability.mockResolvedValue(watchProviders([{ id: 8, name: "Netflix" }]));
      mocks.bestRecommendationSeed.mockResolvedValue(likedSeed());
      mocks.getRecommendations.mockResolvedValue(recommendations([movie(900)]));

      const result = await watchTonightService.pick({}, { preferredProviderIds: [8] });

      expect(result.movies[0]?.watchTonightReason).toEqual({ kind: "becauseYouLiked", title: "Arrival" });
    });

    it("prefers 'Available on' to a high rating, and a high rating to 'Under 2 hours'", async () => {
      seedLibrary([{ mediaId: 901, mediaType: "movie", status: "planned" }]);
      mocks.getMovieDetails.mockImplementation((id: number) => Promise.resolve(movie(id, { rating: 9, runtime: 90 })));
      mocks.getWatchAvailability.mockResolvedValue(watchProviders([{ id: 8, name: "Netflix" }]));

      const onService = await watchTonightService.pick({}, { preferredProviderIds: [8] });
      expect(onService.movies[0]?.watchTonightReason).toEqual({ kind: "availableOn", providerName: "Netflix" });

      const offService = await watchTonightService.pick({}, { preferredProviderIds: [337] });
      expect(offService.movies[0]?.watchTonightReason).toEqual({ kind: "highlyRated" });
    });
  });

  describe("library only", () => {
    it("never falls back to the catalogue when no planned title matches", async () => {
      seedLibrary([]);

      const result = await watchTonightService.pick({ libraryOnly: true });

      expect(result).toEqual({ movies: [], series: [] });
      expect(mocks.discoverMovies).not.toHaveBeenCalled();
      expect(mocks.discoverSeries).not.toHaveBeenCalled();
    });

    it("does not fall back either when the filters rule out every planned title", async () => {
      seedLibrary([
        { mediaId: 10, mediaType: "movie", status: "planned" },
        { mediaId: 20, mediaType: "series", status: "planned" },
      ]);
      mocks.getMovieDetails.mockImplementation((id: number) => Promise.resolve(movie(id, { runtime: 200 })));
      mocks.getSeriesDetails.mockImplementation((id: number) => Promise.resolve(series(id, { runtime: 80 })));

      const result = await watchTonightService.pick({ libraryOnly: true, maxRuntime: 60 });

      expect(result).toEqual({ movies: [], series: [] });
      expect(mocks.discoverMovies).not.toHaveBeenCalled();
      expect(mocks.discoverSeries).not.toHaveBeenCalled();
    });

    it("does not fall back when the only planned titles are dismissed", async () => {
      seedLibrary([{ mediaId: 10, mediaType: "movie", status: "planned" }]);
      mocks.getMovieDetails.mockImplementation((id: number) => Promise.resolve(movie(id)));
      mocks.listDismissed.mockResolvedValue([{ mediaId: 10, mediaType: "movie" }]);

      const result = await watchTonightService.pick({ libraryOnly: true });

      expect(result.movies).toEqual([]);
      expect(mocks.discoverMovies).not.toHaveBeenCalled();
    });

    it("still returns the matching planned titles", async () => {
      seedLibrary([
        { mediaId: 10, mediaType: "movie", status: "planned" },
        { mediaId: 20, mediaType: "series", status: "planned" },
      ]);
      mocks.getMovieDetails.mockImplementation((id: number) => Promise.resolve(movie(id)));
      mocks.getSeriesDetails.mockImplementation((id: number) => Promise.resolve(series(id)));

      const result = await watchTonightService.pick({ libraryOnly: true });

      expect(result.movies.map((item) => item.id)).toEqual([10]);
      expect(result.series.map((item) => item.id)).toEqual([20]);
      expect(mocks.discoverMovies).not.toHaveBeenCalled();
    });
  });
});

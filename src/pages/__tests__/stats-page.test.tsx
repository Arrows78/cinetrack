import { beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { axe } from "jest-axe";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import i18n from "@/i18n";
import type { LibraryStats } from "@/types/media";
import type { WatchForecast, YearlyActivityBucket } from "@/features/stats/stats-repository";
import { StatsPage } from "../stats-page";

// ActivityBarChart/ViewingHeatmap are chart-rendering components (not this
// page's own logic) that may not play well with jsdom — shallow-stub them,
// same pattern as library-page.test.tsx stubbing media-grid/media-list.
vi.mock("@/components/media/activity/activity-bar-chart", () => ({
  ActivityBarChart: ({ data }: { data: Array<{ label: string; value: number }> }) => (
    <div data-testid="activity-bar-chart">{data.map((d) => `${d.label}:${d.value}`).join(",")}</div>
  ),
}));
vi.mock("@/components/media/activity/viewing-heatmap", () => ({
  ViewingHeatmap: () => <div data-testid="viewing-heatmap" />,
}));

const statsState = {
  data: undefined as LibraryStats | undefined,
  isError: false,
  error: null as unknown,
  refetch: vi.fn(),
  // A real useQuery's isPending is "no data yet", which is exactly what
  // this hand-mocked object's own `data` field already tracks — a getter
  // keeps the two from drifting apart as tests reassign `.data` directly.
  get isPending() {
    return this.data === undefined;
  },
};
const wrappedMock = vi.fn();
const forecastState = {
  data: undefined as WatchForecast | undefined,
  isError: false,
  error: null as unknown,
  refetch: vi.fn(),
  get isPending() {
    return this.data === undefined;
  },
};
const yearlyActivityState = {
  data: undefined as YearlyActivityBucket[] | undefined,
};
// The four insights sections below (monthly recap, rewatch analytics,
// rating distribution, milestones) each render null while their own query
// has no data, so a bare "no data yet" stub keeps this page-level test suite
// focused on the page's own logic — see each section's own component test
// (src/components/stats/__tests__/) for its actual rendering behaviour.
const noDataYet = { data: undefined, isError: false, error: null as unknown };

vi.mock("@/features/stats/use-stats", () => ({
  useStats: () => statsState,
  useWrapped: (year: number) => wrappedMock(year),
  useWatchForecast: () => forecastState,
  useYearlyActivity: () => yearlyActivityState,
  useMonthlyRecap: () => noDataYet,
  useRewatchStats: () => noDataYet,
  useRatingDistribution: () => noDataYet,
  useWatchMilestones: () => noDataYet,
}));

const renderWrappedCardMock = vi.fn();
const downloadWrappedCardMock = vi.fn();
let catchUpState: { backlog: unknown; isLoading: boolean } = {
  backlog: { minutes: 135, series: 2, approximate: false, partial: false },
  isLoading: false,
};
vi.mock("@/features/progress/use-progress", () => ({
  useTrackedSeries: () => ({ data: [], isPending: false }),
}));
vi.mock("@/features/progress/use-watch-next", () => ({
  useCatchUpBacklog: () => catchUpState,
}));

// Its own data and states are covered in people-stats-section.test.tsx.
vi.mock("@/components/stats/people-stats-section", () => ({ PeopleStatsSection: () => null }));

vi.mock("@/features/stats/wrapped-export", () => ({
  renderWrappedCard: (...args: unknown[]) => renderWrappedCardMock(...args),
  downloadWrappedCard: (...args: unknown[]) => downloadWrappedCardMock(...args),
  ShareCancelledError: class ShareCancelledError extends Error {},
}));

const toastMock = vi.fn();
vi.mock("@/components/ui/use-toast", () => ({
  toast: (...args: unknown[]) => toastMock(...args),
}));

const loggerWarnMock = vi.fn();
vi.mock("@/shared/lib/logger", () => ({
  logger: { warn: (...args: unknown[]) => loggerWarnMock(...args), error: vi.fn(), info: vi.fn() },
}));

const CURRENT_YEAR = new Date().getFullYear();

function makeStats(overrides: Partial<LibraryStats> = {}): LibraryStats {
  return {
    moviesWatched: 42,
    episodesWatched: 310,
    minutesWatched: 12000,
    movieMinutesWatched: 6000,
    episodeMinutesWatched: 6000,
    completedSeries: 5,
    averageUserRating: 7.5,
    favouriteGenres: [{ name: "Drama", count: 10 }],
    favouriteGenreByRating: "Sci-Fi",
    mostRewatchedTitle: { title: "The Office", count: 4 },
    monthlyActivity: [],
    currentStreakDays: 3,
    longestStreakDays: 12,
    biggestBingeDay: { day: "2026-01-05", count: 6 },
    libraryCompletionPercent: 67,
    heatmap: [],
    ...overrides,
  };
}

function makeWrapped(year: number) {
  return {
    year,
    movies: 10,
    episodes: 100,
    minutes: 6000,
    topTitles: [{ title: "Dune", count: 2 }],
    favouriteGenre: "Drama",
    activeDays: 50,
    dailyCounts: { [`${year}-01-15`]: 3 },
  };
}

function renderPage() {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(<StatsPage />, {
    wrapper: ({ children }) => <QueryClientProvider client={client}>{children}</QueryClientProvider>,
  });
}

describe("StatsPage", () => {
  beforeAll(async () => {
    await i18n.changeLanguage("en");
  });

  beforeEach(() => {
    catchUpState = { backlog: { minutes: 135, series: 2, approximate: false, partial: false }, isLoading: false };
    statsState.data = makeStats();
    statsState.isError = false;
    statsState.error = null;
    statsState.refetch.mockReset();

    wrappedMock.mockReset().mockImplementation((year: number) => ({
      data: makeWrapped(year),
      isPending: false,
      isError: false,
      error: null,
      refetch: vi.fn(),
    }));

    forecastState.data = { backlogEpisodes: 0, backlogMinutes: 0, episodesPerWeek: 0, catchUpDate: null };
    forecastState.isError = false;
    forecastState.error = null;
    forecastState.refetch.mockReset();

    yearlyActivityState.data = [];

    renderWrappedCardMock.mockReset().mockResolvedValue(new Blob(["fake"], { type: "image/png" }));
    downloadWrappedCardMock.mockReset();
    toastMock.mockReset();
    loggerWarnMock.mockReset();

    URL.createObjectURL = vi.fn(() => "blob:mock-wrapped-url");
    URL.revokeObjectURL = vi.fn();
  });

  it("shows the time left to catch up across series in progress", () => {
    renderPage();

    expect(screen.getByText("Left to catch up")).toBeInTheDocument();
    expect(screen.getByText("2h 15min")).toBeInTheDocument();
    expect(screen.getByText("Across 2 series in progress")).toBeInTheDocument();
  });

  it("says when nothing aired is left to catch up, and doesn't say so while still counting", () => {
    catchUpState = { backlog: null, isLoading: true };
    const { unmount } = renderPage();
    expect(screen.queryByText("Nothing aired left to watch")).not.toBeInTheDocument();
    unmount();

    catchUpState = { backlog: null, isLoading: false };
    renderPage();
    expect(screen.getByText("Nothing aired left to watch")).toBeInTheDocument();
  });

  it("shows a remote error state when stats or wrapped fail, and retry refetches both", async () => {
    statsState.isError = true;
    statsState.error = new Error("boom");
    const wrappedRefetch = vi.fn();
    wrappedMock.mockReturnValue({
      data: undefined,
      isPending: false,
      isError: false,
      error: null,
      refetch: wrappedRefetch,
    });

    renderPage();

    const retryButton = await screen.findByRole("button", { name: "Try again" });
    // The page keeps its own title over the failure.
    expect(screen.getByRole("heading", { level: 1, name: "Stats" })).toBeInTheDocument();
    retryButton.click();

    expect(statsState.refetch).toHaveBeenCalledTimes(1);
    expect(wrappedRefetch).toHaveBeenCalledTimes(1);
  });

  it("keeps the page and year switcher when only the chosen year's Wrapped fails, with a retry inside the card", async () => {
    const wrappedRefetch = vi.fn();
    wrappedMock.mockReturnValue({
      data: undefined,
      isPending: false,
      isError: true,
      error: new Error("boom"),
      refetch: wrappedRefetch,
    });

    renderPage();

    expect(await screen.findByRole("button", { name: "Previous year" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Export as image" })).toBeDisabled();
    screen.getByRole("button", { name: "Try again" }).click();
    expect(wrappedRefetch).toHaveBeenCalledTimes(1);
  });

  it("eases the loaded content in instead of snapping over the skeleton", async () => {
    const { container } = renderPage();

    await screen.findByText("Stats");

    expect(container.firstElementChild?.className).toContain("[animation:overlay-in_");
  });

  it("shows the skeleton while stats or wrapped data is not yet loaded", () => {
    statsState.data = undefined;
    renderPage();

    expect(screen.queryByText("Stats")).not.toBeInTheDocument();
  });

  it("renders the four type-agnostic overview cards from stats data, including fallbacks", async () => {
    statsState.data = makeStats({ averageUserRating: null });
    renderPage();

    await screen.findByText("Stats");

    // The figures roll up from zero when the page opens, so wait for each to land.
    expect(await screen.findByText("8 days 8h")).toBeInTheDocument(); // 12000 minutes
    expect(await screen.findByText("3 days")).toBeInTheDocument(); // currentStreakDays
    expect(screen.getByText("—")).toBeInTheDocument(); // averageUserRating fallback (may match others too, checked below)
    expect(await screen.findByText("67%")).toBeInTheDocument(); // libraryCompletionPercent
  });

  it("groups movie/series counts and watch time under their own Films/Series sections", async () => {
    renderPage();

    await screen.findByText("Stats");

    expect(screen.getByText("Films")).toBeInTheDocument();
    expect(screen.getByText("Series")).toBeInTheDocument();
    expect(await screen.findByText("42")).toBeInTheDocument(); // moviesWatched
    expect(await screen.findByText("310")).toBeInTheDocument(); // episodesWatched
    // movieMinutesWatched/episodeMinutesWatched are both 6000 in makeStats()
    // (and wrapped.minutes also happens to be 6000), so "4 days 4h" appears
    // more than once on the page — asserting the label pairing (rather than
    // counting a value shared with an unrelated section) confirms each
    // section has its own watch-time card.
    expect(screen.getByText("Movie time")).toBeInTheDocument();
    expect(screen.getByText("Series time")).toBeInTheDocument();
    await waitFor(() => expect(screen.getAllByText("4 days 4h").length).toBeGreaterThanOrEqual(2));

    // The old merged "Movies vs. series" ratio bar is gone now that each
    // type has its own section above.
    expect(screen.queryByText("Movies vs. series")).not.toBeInTheDocument();
  });

  it("renders a formatted average rating when present", async () => {
    statsState.data = makeStats({ averageUserRating: 8.25 });
    renderPage();

    await screen.findByText("Stats");
    expect(screen.getByText("8.3")).toBeInTheDocument();
  });

  it("shows a this-month delta section with an up badge when month-over-month activity increased", async () => {
    statsState.data = makeStats({
      monthlyActivity: [
        { month: "2026-06", count: 5, minutes: 300 },
        { month: "2026-07", count: 8, minutes: 250 },
      ],
    });
    renderPage();

    const section = (await screen.findByText("This month")).closest("section");
    expect(section).not.toBeNull();
    expect(within(section as HTMLElement).getByText("8")).toBeInTheDocument();
    expect(within(section as HTMLElement).getByText("+3 vs last month")).toBeInTheDocument();
    expect(within(section as HTMLElement).getByText("-0h 50min vs last month")).toBeInTheDocument();
  });

  it("shows a flat delta badge when the count and minutes are unchanged", async () => {
    statsState.data = makeStats({
      monthlyActivity: [
        { month: "2026-06", count: 4, minutes: 200 },
        { month: "2026-07", count: 4, minutes: 200 },
      ],
    });
    renderPage();

    await screen.findByText("This month");
    expect(screen.getAllByText("same as last month")).toHaveLength(2);
  });

  it("omits the this-month section entirely when there is not yet two months of activity", async () => {
    statsState.data = makeStats({ monthlyActivity: [] });
    renderPage();

    await screen.findByText("Stats");
    expect(screen.queryByText("This month")).not.toBeInTheDocument();
  });

  it("shows favourite genres as a chart, with the same data in an accessible sr-only table", async () => {
    statsState.data = makeStats({
      favouriteGenres: [
        { name: "Drama", count: 10 },
        { name: "Comedy", count: 4 },
      ],
    });
    renderPage();

    await screen.findByText("Stats");
    const table = screen.getByRole("table", { name: "Favourite genres" });
    expect(within(table).getByText("Drama")).toBeInTheDocument();
    expect(within(table).getByText("10")).toBeInTheDocument();
    expect(within(table).getByText("Comedy")).toBeInTheDocument();
  });

  it("only renders the forecast section when there is a backlog", async () => {
    forecastState.data = { backlogEpisodes: 0, backlogMinutes: 0, episodesPerWeek: 0, catchUpDate: null };
    renderPage();
    await screen.findByText("Stats");
    expect(screen.queryByText("Forecast")).not.toBeInTheDocument();
  });

  it("renders the forecast section when there is a backlog", async () => {
    forecastState.data = {
      backlogEpisodes: 12,
      backlogMinutes: 480,
      episodesPerWeek: 3.5,
      catchUpDate: "2026-09-15T00:00:00.000Z",
    };
    renderPage();

    await screen.findByText("Forecast");
    expect(screen.getByText("12 episodes left")).toBeInTheDocument();
    expect(screen.getByText("3.5")).toBeInTheDocument();
  });

  it("calls useWrapped with the incremented/decremented year on next/previous-year clicks, disabling at the bounds", async () => {
    yearlyActivityState.data = [{ year: CURRENT_YEAR - 2, moviesWatched: 1, episodesWatched: 1, minutesWatched: 10 }];
    renderPage();

    await screen.findByText("Stats");
    expect(wrappedMock).toHaveBeenCalledWith(CURRENT_YEAR);

    const nextButton = screen.getByRole("button", { name: "Next year" });
    const prevButton = screen.getByRole("button", { name: "Previous year" });

    // Upper bound: at currentYear, "next" is disabled.
    expect(nextButton).toBeDisabled();
    expect(prevButton).not.toBeDisabled();

    fireEvent.click(prevButton);
    await waitFor(() => expect(wrappedMock).toHaveBeenCalledWith(CURRENT_YEAR - 1));

    fireEvent.click(prevButton);
    await waitFor(() => expect(wrappedMock).toHaveBeenCalledWith(CURRENT_YEAR - 2));

    // Lower bound reached: minYear is CURRENT_YEAR - 2, previous now disabled.
    await waitFor(() => expect(screen.getByRole("button", { name: "Previous year" })).toBeDisabled());

    fireEvent.click(screen.getByRole("button", { name: "Next year" }));
    await waitFor(() => expect(wrappedMock).toHaveBeenCalledWith(CURRENT_YEAR - 1));
  });

  describe("year-over-year comparison", () => {
    function wrappedFor(year: number) {
      return { data: makeWrapped(year), isPending: false, isError: false, error: null, refetch: vi.fn() };
    }

    it("shows signed deltas against the previous year's totals", async () => {
      wrappedMock.mockReset().mockImplementation((year: number) => {
        if (year === CURRENT_YEAR) {
          return wrappedFor(CURRENT_YEAR);
        }
        return {
          ...wrappedFor(CURRENT_YEAR - 1),
          data: {
            ...makeWrapped(CURRENT_YEAR - 1),
            movies: 5,
            episodes: 50,
            minutes: 3000,
            activeDays: 30,
          },
        };
      });
      renderPage();

      await screen.findByText("Stats");

      // current: 10 movies + 100 episodes = 110; previous: 5 + 50 = 55 -> +55
      expect(screen.getByText("+55 vs last year")).toBeInTheDocument();
      // current 6000 minutes vs previous 3000 -> +50h vs last year
      expect(screen.getByText("+50h 0min vs last year")).toBeInTheDocument();
      // current 50 active days vs previous 30 -> +20
      expect(screen.getByText("+20 vs last year")).toBeInTheDocument();
    });

    it("hides the comparison while either year is still placeholder data from the previous selection", async () => {
      for (const placeholderYear of [CURRENT_YEAR, CURRENT_YEAR - 1]) {
        wrappedMock.mockReset().mockImplementation((year: number) => ({
          ...wrappedFor(year),
          data: year === CURRENT_YEAR ? makeWrapped(year) : { ...makeWrapped(year), movies: 5, episodes: 50 },
          isPlaceholderData: year === placeholderYear,
        }));
        const { unmount } = renderPage();
        await screen.findByText("Stats");
        expect(screen.queryByText(/vs last year/)).not.toBeInTheDocument();
        unmount();
      }
    });

    it("hides the comparison when the previous year has no recorded activity", async () => {
      wrappedMock.mockReset().mockImplementation((year: number) => {
        if (year === CURRENT_YEAR) return wrappedFor(CURRENT_YEAR);
        return {
          ...wrappedFor(CURRENT_YEAR - 1),
          data: { ...makeWrapped(CURRENT_YEAR - 1), movies: 0, episodes: 0, activeDays: 0 },
        };
      });
      renderPage();

      await screen.findByText("Stats");

      expect(screen.queryByText(/vs last year/)).not.toBeInTheDocument();
    });
  });

  it("renders the wrapped card and opens a preview dialog before saving anything", async () => {
    renderPage();
    await screen.findByText("Stats");

    fireEvent.click(screen.getByRole("button", { name: "Export as image" }));

    await waitFor(() => expect(renderWrappedCardMock).toHaveBeenCalledTimes(1));
    expect(await screen.findByRole("dialog")).toBeInTheDocument();
    expect(downloadWrappedCardMock).not.toHaveBeenCalled();

    const [data] = renderWrappedCardMock.mock.calls[0] as [{ year: number }];
    expect(data.year).toBe(CURRENT_YEAR);
  });

  it("exports the wrapped card: renders, previews, downloads on confirm, then shows a success toast", async () => {
    renderPage();
    await screen.findByText("Stats");

    fireEvent.click(screen.getByRole("button", { name: "Export as image" }));
    await screen.findByRole("dialog");
    fireEvent.click(screen.getByRole("button", { name: "Download" }));

    await waitFor(() => expect(downloadWrappedCardMock).toHaveBeenCalledTimes(1));

    const [blob, year] = downloadWrappedCardMock.mock.calls[0] as [Blob, number];
    expect(year).toBe(CURRENT_YEAR);
    expect(blob).toBeInstanceOf(Blob);

    expect(toastMock).toHaveBeenCalledWith({ description: "Wrapped image saved", variant: "success" });
    await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());
  });

  it("shows a translated error toast and logs a warning when rendering the card fails", async () => {
    renderWrappedCardMock.mockReset().mockRejectedValue(new Error("canvas exploded"));
    renderPage();
    await screen.findByText("Stats");

    fireEvent.click(screen.getByRole("button", { name: "Export as image" }));

    await waitFor(() => expect(toastMock).toHaveBeenCalled());

    expect(downloadWrappedCardMock).not.toHaveBeenCalled();
    expect(toastMock).toHaveBeenCalledWith({ description: "Couldn't export the Wrapped image", variant: "error" });
    expect(loggerWarnMock).toHaveBeenCalledWith(expect.stringContaining("canvas exploded"));
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
  });

  it("shows a translated error toast and logs a warning when saving the previewed card fails", async () => {
    downloadWrappedCardMock.mockReset().mockRejectedValue(new Error("disk full"));
    renderPage();
    await screen.findByText("Stats");

    fireEvent.click(screen.getByRole("button", { name: "Export as image" }));
    await screen.findByRole("dialog");
    fireEvent.click(screen.getByRole("button", { name: "Download" }));

    await waitFor(() => expect(toastMock).toHaveBeenCalled());

    expect(toastMock).toHaveBeenCalledWith({ description: "Couldn't export the Wrapped image", variant: "error" });
    expect(loggerWarnMock).toHaveBeenCalledWith(expect.stringContaining("disk full"));
  });

  it("has no detectable accessibility violations once stats have loaded", async () => {
    const { container } = renderPage();
    await screen.findByText("Stats");

    expect(await axe(container)).toHaveNoViolations();
  });
});

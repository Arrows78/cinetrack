import { useEffect, useState } from "react";
import { beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import type { PropsWithChildren } from "react";
import i18n from "@/i18n";
import { formatRuntime } from "@/shared/utils/format";
import type { Movie, Series, UserPreferences } from "@/types/media";
import { WatchTonightPage } from "../watch-tonight-page";

// Same fake router as search-page.test.tsx/history-page.test.tsx: `mockNavigate`
// mutates a shared "current URL search string" and `useSearch` polls it.
const { getRouterSearch, setRouterSearch, mockNavigate } = vi.hoisted(() => {
  let search = "";
  const getRouterSearch = () => search;
  const setRouterSearch = (next: string) => {
    search = next;
  };
  const mockNavigate = vi.fn(
    (opts: { search: (prev: Record<string, string | undefined>) => Record<string, string | undefined> }) => {
      const prevParams = new URLSearchParams(search);
      const prevObj: Record<string, string | undefined> = {};
      prevParams.forEach((value, key) => {
        prevObj[key] = value;
      });
      const nextObj = opts.search(prevObj);
      const nextParams = new URLSearchParams();
      Object.entries(nextObj).forEach(([key, value]) => {
        if (value !== undefined && value !== "") nextParams.set(key, String(value));
      });
      const nextSearch = nextParams.toString();
      setRouterSearch(nextSearch ? `?${nextSearch}` : "");
    }
  );
  return { getRouterSearch, setRouterSearch, mockNavigate };
});

vi.mock("@tanstack/react-router", () => ({
  Link: ({ children, to, params }: PropsWithChildren<{ to: string; params?: Record<string, string> }>) => (
    <a href={params ? `${to}::${JSON.stringify(params)}` : to}>{children}</a>
  ),
  useNavigate: () => mockNavigate,
  useSearch: () => {
    const [, forceRender] = useState(0);
    useEffect(() => {
      let search = getRouterSearch();
      const interval = window.setInterval(() => {
        const current = getRouterSearch();
        if (current !== search) {
          search = current;
          forceRender((tick) => tick + 1);
        }
      }, 10);
      return () => window.clearInterval(interval);
    }, []);
    const params = new URLSearchParams(getRouterSearch());
    const result: Record<string, string | boolean> = {};
    params.forEach((value, key) => {
      // The route's schema reads libraryOnly as a boolean.
      result[key] = key === "libraryOnly" ? value === "true" : value;
    });
    return result;
  },
}));

// MediaGrid pulls in its own library/progress hooks (add-to-library toggle,
// seen toggle, ...) that would need a much wider invoke() mock than this
// page's own filter/query logic is about — stub it down to the titles so
// assertions can target what WatchTonightPage itself passed through.
vi.mock("@/components/media/primitives/media-grid", () => ({
  MediaGrid: ({ items }: { items: Array<{ id: number; mediaType: string; title: string }> }) => (
    <div data-testid="grid">
      {items.map((item) => (
        <div key={`${item.mediaType}-${item.id}`}>{item.title}</div>
      ))}
    </div>
  ),
  MEDIA_GRID_CLASS_NAME: "grid",
}));

// AddToLibraryButton (rendered directly by the hero pick, not just inside
// MediaGrid's cards) pulls in the same library-hook chain — mocked at the
// hook boundary so the real button/label still renders.
vi.mock("@/features/library/use-add-to-library-toggle", () => ({
  useAddToLibraryToggle: () => ({
    isInLibrary: false,
    toggle: vi.fn(),
    isSaving: false,
    confirmingForceRemove: false,
    setConfirmingForceRemove: vi.fn(),
    confirmForceRemove: vi.fn(),
  }),
}));

let preferencesData: Partial<UserPreferences> = {};
vi.mock("@/features/preferences/use-preferences", () => ({
  useActiveProfileId: () => "profile-1",
  usePreferences: () => ({ data: preferencesData }),
}));

const pickMock = vi.fn();
vi.mock("@/features/watch-tonight/watch-tonight-service", () => ({
  watchTonightService: {
    pick: (...args: unknown[]) => pickMock(...args),
  },
}));

function movie(overrides: Partial<Movie> = {}): Movie {
  return {
    id: 1,
    mediaType: "movie",
    title: "Dune",
    overview: "",
    genres: [],
    cast: [],
    ...overrides,
  };
}

function series(overrides: Partial<Series> = {}): Series {
  return {
    id: 2,
    mediaType: "series",
    title: "Severance",
    overview: "",
    genres: [],
    cast: [],
    numberOfSeasons: 1,
    seasons: [],
    ...overrides,
  };
}

function renderPage(initialSearch = "") {
  setRouterSearch(initialSearch);
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(<WatchTonightPage />, {
    wrapper: ({ children }) => <QueryClientProvider client={client}>{children}</QueryClientProvider>,
  });
}

describe("WatchTonightPage", () => {
  beforeAll(async () => {
    await i18n.changeLanguage("en");
  });

  beforeEach(() => {
    mockNavigate.mockClear();
    setRouterSearch("");
    pickMock.mockReset().mockResolvedValue({ movies: [], series: [] });
    preferencesData = { preferredProviderIds: [] };
  });

  it("shows the grid skeleton while the pick is loading", async () => {
    let resolve: (value: { movies: Movie[]; series: Series[] }) => void = () => undefined;
    pickMock.mockReset().mockReturnValue(
      new Promise((r) => {
        resolve = r;
      })
    );

    const { container } = renderPage();

    expect(screen.queryByTestId("grid")).not.toBeInTheDocument();
    expect(container.querySelector(".animate-shimmer")).toBeInTheDocument();

    resolve({ movies: [], series: [] });
    await screen.findByText("No match for these filters");
  });

  it("shows a remote error state on failure, and retrying re-invokes pick", async () => {
    pickMock.mockReset().mockRejectedValueOnce(new Error("boom")).mockResolvedValueOnce({ movies: [], series: [] });

    renderPage();

    await screen.findByText("Unable to load the catalogue");
    expect(pickMock).toHaveBeenCalledTimes(1);

    screen.getByRole("button", { name: "Try again" }).click();

    await waitFor(() => expect(pickMock).toHaveBeenCalledTimes(2));
    await screen.findByText("No match for these filters");
  });

  it("shows the empty state when both movies and series are empty", async () => {
    pickMock.mockResolvedValue({ movies: [], series: [] });

    renderPage();

    expect(await screen.findByText("No match for these filters")).toBeInTheDocument();
    expect(
      screen.getByText('Try a wider genre, platform or duration — or add more titles to your "to watch" library.')
    ).toBeInTheDocument();
  });

  it("features the first pick prominently as a hero, with the rest as alternates below it", async () => {
    pickMock.mockResolvedValue({ movies: [movie(), movie({ id: 3, title: "Arrival" })], series: [series()] });

    renderPage();

    // The hero (first of the combined batch) renders through MediaDetailsHero
    // — its own title heading, not the mocked MediaGrid stub.
    expect(await screen.findByRole("heading", { name: "Dune" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Add to library" })).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "View details" })).toHaveAttribute(
      "href",
      expect.stringContaining("/movies/$movieId")
    );

    // The remaining two picks show up as alternates, via the (mocked) grid.
    expect(await screen.findByText("Or try one of these")).toBeInTheDocument();
    const grid = screen.getByTestId("grid");
    expect(grid).toHaveTextContent("Arrival");
    expect(grid).toHaveTextContent("Severance");
    expect(grid).not.toHaveTextContent("Dune");
  });

  it.each([
    [{ kind: "becauseYouLiked", title: "Arrival" }, "Because you liked Arrival"],
    [{ kind: "underTwoHours" }, "Under 2 hours"],
    [{ kind: "availableOn", providerName: "Netflix" }, "Available on Netflix"],
    [{ kind: "highlyRated" }, "Highly rated on TMDB"],
    [{ kind: "genre", genreLabelKey: "genres.drama" }, "Because you often watch Drama"],
  ])("explains the hero pick with its %j reason", async (reason, label) => {
    pickMock.mockResolvedValue({ movies: [{ ...movie(), watchTonightReason: reason }], series: [] });

    renderPage();

    expect(await screen.findByText(label)).toBeInTheDocument();
  });

  it("swaps the hero for the next pick when the dice are thrown again, the old one fading out", async () => {
    pickMock.mockResolvedValueOnce({ movies: [movie({ id: 1, title: "Dune" })], series: [] });
    pickMock.mockResolvedValueOnce({ movies: [movie({ id: 3, title: "Arrival" })], series: [] });
    renderPage();
    expect(await screen.findByRole("heading", { name: "Dune" })).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "Pick again" }));

    expect(await screen.findByRole("heading", { name: "Arrival" })).toBeInTheDocument();
    await waitFor(() => expect(screen.queryByRole("heading", { name: "Dune" })).not.toBeInTheDocument());
  });

  it("shows a Not interested action on the hero pick", async () => {
    pickMock.mockResolvedValue({ movies: [movie()], series: [] });
    renderPage();

    expect(await screen.findByRole("button", { name: "Not interested" })).toBeInTheDocument();
  });

  it("shows the hero pick's own overview — MediaDetailsHero itself no longer renders one", async () => {
    pickMock.mockResolvedValue({ movies: [movie({ overview: "A boy rises to fulfil a great destiny." })], series: [] });

    renderPage();

    expect(await screen.findByRole("heading", { name: "Dune" })).toBeInTheDocument();
    expect(screen.getByText("A boy rises to fulfil a great destiny.")).toBeInTheDocument();
  });

  it("falls back to the no-overview message when the hero pick has none", async () => {
    pickMock.mockResolvedValue({ movies: [movie({ overview: "" })], series: [] });

    renderPage();

    expect(await screen.findByRole("heading", { name: "Dune" })).toBeInTheDocument();
    expect(screen.getByText("No overview available for this content.")).toBeInTheDocument();
  });

  it("shows only the hero, with no alternates section, when the batch has a single item", async () => {
    pickMock.mockResolvedValue({ movies: [movie()], series: [] });

    renderPage();

    expect(await screen.findByRole("heading", { name: "Dune" })).toBeInTheDocument();
    expect(screen.queryByText("Or try one of these")).not.toBeInTheDocument();
    expect(screen.queryByTestId("grid")).not.toBeInTheDocument();
  });

  it("re-fetches with the selected genre's movie/series ids when the genre filter changes", async () => {
    renderPage();

    await waitFor(() => expect(pickMock).toHaveBeenCalledTimes(1));
    expect(pickMock).toHaveBeenLastCalledWith(
      {
        genreMovie: undefined,
        genreSeries: undefined,
        provider: undefined,
        maxRuntime: 120,
        hideWatched: false,
        originCountry: undefined,
      },
      expect.anything()
    );

    const genreSelect = screen.getByLabelText("Genre");
    fireEvent.change(genreSelect, { target: { value: "28" } }); // Action

    await waitFor(() => expect(pickMock).toHaveBeenCalledTimes(2));
    expect(pickMock).toHaveBeenLastCalledWith(
      {
        genreMovie: 28,
        genreSeries: 10759,
        provider: undefined,
        maxRuntime: 120,
        hideWatched: false,
        originCountry: undefined,
      },
      expect.anything()
    );
  });

  it("re-fetches with the selected provider id when the platform filter changes", async () => {
    renderPage();

    await waitFor(() => expect(pickMock).toHaveBeenCalledTimes(1));

    fireEvent.click(screen.getByRole("button", { name: "Platform" }));
    fireEvent.click(screen.getByRole("checkbox", { name: "Netflix" }));

    await waitFor(() => expect(pickMock).toHaveBeenCalledTimes(2));
    expect(pickMock).toHaveBeenLastCalledWith(
      {
        genreMovie: undefined,
        genreSeries: undefined,
        provider: 8,
        maxRuntime: 120,
        hideWatched: false,
        originCountry: undefined,
      },
      expect.anything()
    );
  });

  it("shows several selected platforms as a count, and fetches every one of them", async () => {
    renderPage();
    await waitFor(() => expect(pickMock).toHaveBeenCalledTimes(1));

    fireEvent.click(screen.getByRole("button", { name: "Platform" }));
    fireEvent.click(screen.getByRole("checkbox", { name: "Netflix" }));
    await waitFor(() => expect(screen.getByRole("checkbox", { name: "Netflix" })).toBeChecked());
    fireEvent.click(screen.getByRole("checkbox", { name: "Prime Video" }));
    await waitFor(() => expect(screen.getByRole("checkbox", { name: "Prime Video" })).toBeChecked());
    fireEvent.click(screen.getByRole("button", { name: "Close" }));

    await waitFor(() => expect(pickMock).toHaveBeenCalledTimes(3));
    expect(pickMock).toHaveBeenLastCalledWith(expect.objectContaining({ provider: [8, 119] }), expect.anything());
    expect(screen.getByRole("button", { name: "Platform" })).toHaveTextContent("2 platforms");
  });

  it("re-fetches with the selected origin country when the origin filter changes", async () => {
    renderPage();

    await waitFor(() => expect(pickMock).toHaveBeenCalledTimes(1));

    const originSelect = screen.getByLabelText("Origin");
    fireEvent.change(originSelect, { target: { value: "KR" } });

    await waitFor(() => expect(pickMock).toHaveBeenCalledTimes(2));
    expect(pickMock).toHaveBeenLastCalledWith(
      {
        genreMovie: undefined,
        genreSeries: undefined,
        provider: undefined,
        maxRuntime: 120,
        hideWatched: false,
        originCountry: "KR",
      },
      expect.anything()
    );
  });

  it("does not offer the 'My services' option when the user has no preferred providers", async () => {
    renderPage();
    await waitFor(() => expect(pickMock).toHaveBeenCalledTimes(1));

    fireEvent.click(screen.getByRole("button", { name: "Platform" }));
    expect(screen.queryByRole("checkbox", { name: "My services" })).not.toBeInTheDocument();
  });

  it("says no services are saved instead of searching every platform when 'My services' has nothing behind it", async () => {
    preferencesData = { preferredProviderIds: [] };
    renderPage("?provider=mine");

    expect(await screen.findByText(i18n.t("watchTonight.noServicesTitle"))).toBeInTheDocument();
    expect(pickMock).not.toHaveBeenCalled();
  });

  it("re-fetches with every preferred provider id when 'My services' is selected", async () => {
    preferencesData = { preferredProviderIds: [8, 337] };
    renderPage();

    await waitFor(() => expect(pickMock).toHaveBeenCalledTimes(1));

    fireEvent.click(screen.getByRole("button", { name: "Platform" }));
    expect(screen.getByRole("checkbox", { name: "My services" })).toBeInTheDocument();
    fireEvent.click(screen.getByRole("checkbox", { name: "My services" }));

    await waitFor(() => expect(pickMock).toHaveBeenCalledTimes(2));
    expect(pickMock).toHaveBeenLastCalledWith(
      {
        genreMovie: undefined,
        genreSeries: undefined,
        provider: [8, 337],
        maxRuntime: 120,
        hideWatched: false,
        originCountry: undefined,
      },
      expect.anything()
    );
  });

  it("re-fetches with the new numeric maxRuntime when the duration filter changes", async () => {
    renderPage();

    await waitFor(() => expect(pickMock).toHaveBeenCalledTimes(1));

    const runtimeInput = screen.getByLabelText("Max duration");
    fireEvent.change(runtimeInput, { target: { value: "45" } });

    await waitFor(() => expect(pickMock).toHaveBeenCalledTimes(2));
    expect(pickMock).toHaveBeenLastCalledWith(
      {
        genreMovie: undefined,
        genreSeries: undefined,
        provider: undefined,
        maxRuntime: 45,
        hideWatched: false,
        originCountry: undefined,
      },
      expect.anything()
    );
  });

  it("does not refetch for every keystroke in the duration field, only for the debounced value", async () => {
    renderPage();
    await waitFor(() => expect(pickMock).toHaveBeenCalledTimes(1));

    const runtimeInput = screen.getByLabelText("Max duration");
    fireEvent.change(runtimeInput, { target: { value: "4" } });
    fireEvent.change(runtimeInput, { target: { value: "45" } });

    await waitFor(() =>
      expect(pickMock).toHaveBeenLastCalledWith(expect.objectContaining({ maxRuntime: 45 }), expect.anything())
    );
    expect(pickMock).not.toHaveBeenCalledWith(expect.objectContaining({ maxRuntime: 4 }));
  });

  it("sets the runtime from a quick duration preset button", async () => {
    renderPage();
    await waitFor(() => expect(pickMock).toHaveBeenCalledTimes(1));

    fireEvent.click(screen.getByRole("button", { name: "< 30 min" }));

    await waitFor(() => expect(pickMock).toHaveBeenCalledTimes(2));
    expect(pickMock).toHaveBeenLastCalledWith(expect.objectContaining({ maxRuntime: 30 }), expect.anything());
    expect(screen.getByLabelText("Max duration")).toHaveValue(30);
  });

  it("passes the persistent hideWatchedInDiscovery preference through to pick(), reflected in the toggle's pressed state", async () => {
    preferencesData = { preferredProviderIds: [], hideWatchedInDiscovery: true };
    renderPage();

    await waitFor(() => expect(pickMock).toHaveBeenCalledTimes(1));
    expect(pickMock).toHaveBeenLastCalledWith(
      {
        genreMovie: undefined,
        genreSeries: undefined,
        provider: undefined,
        maxRuntime: 120,
        hideWatched: true,
        originCountry: undefined,
      },
      expect.anything()
    );
    expect(screen.getByRole("button", { name: "Hide watched" })).toHaveAttribute("aria-pressed", "true");
  });

  it("keeps picks inside the library only once 'Surprise me from my library' is turned on", async () => {
    renderPage();
    await waitFor(() => expect(pickMock).toHaveBeenCalledTimes(1));
    expect(pickMock).toHaveBeenLastCalledWith(expect.not.objectContaining({ libraryOnly: true }), expect.anything());
    const toggle = screen.getByRole("button", { name: "Surprise me from my library" });
    expect(toggle).toHaveAttribute("aria-pressed", "false");

    fireEvent.click(toggle);

    await waitFor(() => expect(pickMock).toHaveBeenCalledTimes(2));
    expect(pickMock).toHaveBeenLastCalledWith(expect.objectContaining({ libraryOnly: true }), expect.anything());
    expect(getRouterSearch()).toContain("libraryOnly=true");
    expect(screen.getByRole("button", { name: "Surprise me from my library" })).toHaveAttribute("aria-pressed", "true");
    expect(screen.getByText("My library only")).toBeInTheDocument();
  });

  it("restores the library-only mode from the URL, and turning it off removes it from the URL", async () => {
    renderPage("?libraryOnly=true");
    await waitFor(() => expect(pickMock).toHaveBeenCalledTimes(1));
    expect(pickMock).toHaveBeenLastCalledWith(expect.objectContaining({ libraryOnly: true }), expect.anything());

    fireEvent.click(screen.getByRole("button", { name: "Surprise me from my library" }));

    await waitFor(() => expect(pickMock).toHaveBeenCalledTimes(2));
    expect(getRouterSearch()).not.toContain("libraryOnly");
    expect(pickMock).toHaveBeenLastCalledWith(expect.not.objectContaining({ libraryOnly: true }), expect.anything());
  });

  it("lets the chip, and clear-all, leave library-only mode", async () => {
    renderPage("?libraryOnly=true&genreId=28");
    await waitFor(() => expect(pickMock).toHaveBeenCalledTimes(1));

    fireEvent.click(screen.getByRole("button", { name: i18n.t("filters.clearAll") }));

    await waitFor(() => expect(getRouterSearch()).not.toContain("libraryOnly"));
  });

  it("says nothing in the library matches, with a way out, when library-only mode finds nothing", async () => {
    renderPage("?libraryOnly=true");

    expect(await screen.findByText("Nothing in your library matches")).toBeInTheDocument();
    expect(screen.queryByText("No match for these filters")).not.toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "Include the catalogue" }));

    await waitFor(() => expect(getRouterSearch()).not.toContain("libraryOnly"));
    expect(await screen.findByText("No match for these filters")).toBeInTheDocument();
  });

  it("re-invokes pick when the retry (dices) button is clicked, even with unchanged filters", async () => {
    renderPage();

    await waitFor(() => expect(pickMock).toHaveBeenCalledTimes(1));

    screen.getByRole("button", { name: "Pick again" }).click();

    await waitFor(() => expect(pickMock).toHaveBeenCalledTimes(2));
  });

  it("pushes genre/platform/origin filter changes into the URL, but never the reroll seed", async () => {
    renderPage();
    await waitFor(() => expect(pickMock).toHaveBeenCalledTimes(1));

    fireEvent.change(screen.getByLabelText("Genre"), { target: { value: "28" } });
    await waitFor(() => expect(getRouterSearch()).toContain("genreId=28"));

    fireEvent.click(screen.getByRole("button", { name: "Platform" }));
    fireEvent.click(screen.getByRole("checkbox", { name: "Netflix" }));
    fireEvent.click(screen.getByRole("button", { name: "Close" }));
    await waitFor(() => expect(getRouterSearch()).toContain("provider=8"));

    fireEvent.change(screen.getByLabelText("Origin"), { target: { value: "KR" } });
    await waitFor(() => expect(getRouterSearch()).toContain("originCountry=KR"));

    screen.getByRole("button", { name: "Pick again" }).click();
    expect(getRouterSearch()).not.toContain("seed");
  });

  it("restores genre/platform/origin/runtime from the URL on a deep link", async () => {
    renderPage("?genreId=28&provider=8&originCountry=KR&runtime=45");

    await waitFor(() => expect(pickMock).toHaveBeenCalledTimes(1));
    expect(pickMock).toHaveBeenLastCalledWith(
      {
        genreMovie: 28,
        genreSeries: 10759,
        provider: 8,
        maxRuntime: 45,
        hideWatched: false,
        originCountry: "KR",
      },
      expect.anything()
    );
    expect(screen.getByLabelText("Max duration")).toHaveValue(45);
    expect(screen.getByRole("button", { name: "Platform" })).toHaveTextContent("Netflix");
  });

  it("debounces the runtime filter's push to the URL, without delaying the pick() re-fetch itself", async () => {
    renderPage();
    await waitFor(() => expect(pickMock).toHaveBeenCalledTimes(1));

    fireEvent.change(screen.getByLabelText("Max duration"), { target: { value: "45" } });

    // Same-tick re-fetch, unlike the URL push (see the assertion below).
    await waitFor(() => expect(pickMock).toHaveBeenCalledTimes(2));

    await waitFor(() => expect(getRouterSearch()).toContain("runtime=45"));
  });

  it("clears every active filter at once from the chips row's own clear-all action", async () => {
    renderPage("?genreId=28&provider=8&originCountry=KR&runtime=45");
    await waitFor(() => expect(pickMock).toHaveBeenCalledTimes(1));

    fireEvent.click(screen.getByRole("button", { name: i18n.t("filters.clearAll") }));

    await waitFor(() => {
      const search = getRouterSearch();
      expect(search).not.toContain("genreId");
      expect(search).not.toContain("provider");
      expect(search).not.toContain("originCountry");
      // runtime=0 is "no cap", not a leftover filter: clearing has to remove
      // the 120-minute default outright, and an absent param would mean
      // exactly that default (see watchTonightRoute's schema comment).
      expect(search).toContain("runtime=0");
    });
    await waitFor(() =>
      expect(pickMock).toHaveBeenLastCalledWith(expect.objectContaining({ maxRuntime: undefined }), expect.anything())
    );
  });

  it("shows the default 120-minute cap as a removable chip, and removing it lifts the cap", async () => {
    renderPage();
    await waitFor(() => expect(pickMock).toHaveBeenCalledTimes(1));
    // The default is a real, results-shrinking filter — it has to be visible
    // rather than silently applied.
    expect(pickMock).toHaveBeenLastCalledWith(expect.objectContaining({ maxRuntime: 120 }), expect.anything());

    const chipLabel = i18n.t("filters.chips.duration", { value: formatRuntime(120) });
    fireEvent.click(screen.getByRole("button", { name: i18n.t("filters.removeFilter", { filter: chipLabel }) }));

    await waitFor(() =>
      expect(pickMock).toHaveBeenLastCalledWith(expect.objectContaining({ maxRuntime: undefined }), expect.anything())
    );
    await waitFor(() => expect(getRouterSearch()).toContain("runtime=0"));
  });

  it("restores an explicitly-lifted cap from the URL rather than snapping back to 120", async () => {
    renderPage("?runtime=0");

    await waitFor(() => expect(pickMock).toHaveBeenCalledTimes(1));
    expect(pickMock).toHaveBeenLastCalledWith(expect.objectContaining({ maxRuntime: undefined }), expect.anything());
  });
});

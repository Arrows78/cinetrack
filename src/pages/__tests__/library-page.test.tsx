import { beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { axe } from "jest-axe";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import type { PropsWithChildren } from "react";
import i18n from "@/i18n";
import { LibraryExplorer } from "@/components/media/library/library-explorer";
import { DEFAULT_PROFILE_ID } from "@/shared/constants/profile";
import type { LibraryItem } from "@/types/media";
import { LibraryPage } from "../library-page";
import { chooseSelectValue, selectedValue } from "@/shared/test-utils";

vi.mock("@tanstack/react-router", () => ({
  Link: ({ children, to }: PropsWithChildren<{ to: string }>) => <a href={to}>{children}</a>,
}));

// Shallow stubs so lockedMediaType branches can be asserted on without
// exercising these sections' own hooks (next-episode resolution, seen
// toggles, ...) — that behavior belongs to library-sections.test.tsx.
vi.mock("@/components/media/library/library-sections", () => ({
  SeriesLibrarySections: ({ items }: { items: Array<{ id: number; title: string }> }) => (
    <div data-testid="series-sections">
      {items.map((item) => (
        <div key={item.id}>{item.title}</div>
      ))}
    </div>
  ),
  MovieLibrarySections: ({ items }: { items: Array<{ id: number; title: string }> }) => (
    <div data-testid="movie-sections">
      {items.map((item) => (
        <div key={item.id}>{item.title}</div>
      ))}
    </div>
  ),
}));

// MediaGrid/MediaCard pull in their own library/progress hooks (add-to-library
// toggle, seen toggle, ...) that would need a much wider invoke() mock than
// this page's own filtering/list-management logic is about — stub it down to
// the titles so assertions can target what LibraryPage itself computed.
vi.mock("@/components/media/primitives/media-grid", () => ({
  MediaGrid: ({ items }: { items: Array<{ id: number; mediaType: string; title: string }> }) => (
    <div data-testid="grid">
      {items.map((item) => (
        <div key={`${item.mediaType}-${item.id}`}>{item.title}</div>
      ))}
    </div>
  ),
}));

vi.mock("@/components/media/primitives/media-list", () => ({
  MediaList: ({ items }: { items: Array<{ id: number; mediaType: string; title: string }> }) => (
    <div data-testid="list">
      {items.map((item) => (
        <div key={`${item.mediaType}-${item.id}`}>{item.title}</div>
      ))}
    </div>
  ),
}));

const updatePreferenceMock = vi.fn();
const preferencesDataMock = vi.fn(() => ({ libraryViewMode: "grid" as "grid" | "list" }));
vi.mock("@/features/preferences/use-preferences", () => ({
  usePreferences: () => ({
    data: preferencesDataMock(),
    updatePreference: updatePreferenceMock,
    setPreference: updatePreferenceMock,
    isSaving: false,
  }),
  // LibraryExplorer's saved-filters bar (see saved-filters-bar.tsx) resolves
  // the active profile via this hook — fixed to "default" so it isn't
  // this suite's concern which profile is active.
  useActiveProfileId: () => DEFAULT_PROFILE_ID,
}));

// Rendered for real below (its own behavior — save/apply/delete — is covered
// by saved-filters-bar.test.tsx) but stubbed down to a fixed, empty list here
// so this suite's own filtering/list-management assertions don't also need
// to account for a real invoke() round-trip.
const savedFiltersState = {
  data: [] as Array<{ id: string; name: string; filters?: Record<string, unknown> }>,
  isLoading: false,
  isError: false,
  error: null as unknown,
  refetch: vi.fn(),
  create: vi.fn(),
  remove: vi.fn(),
  isSaving: false,
};
vi.mock("@/features/saved-filters/use-saved-filters", () => ({
  useSavedFilters: () => savedFiltersState,
}));

const libraryQueryMock = vi.fn();
// useLibraryPage backs LibraryExplorer's default "browse everything" view
// (no list/smart-list filter, no lockedMediaType) — its real implementation
// moves filtering/sorting server-side (see src-tauri/src/library/queries.rs's
// list_page_impl, and that file's own tests for the actual filtering
// correctness guarantee). This mock derives its response from the same
// libraryQueryMock() fixture every test in this file already configures, so
// existing sort/status/favourites/search assertions stay meaningful without
// duplicating Rust's filtering logic as a second "real" implementation —
// it's a test double for wiring/rendering behavior, not a correctness check.
const libraryPageQueryMock = vi.fn(
  (filters: { mediaType?: string; status: string; favouritesOnly: boolean; search: string; sort: string }) => {
    const source = libraryQueryMock();
    if (source.isLoading) {
      return {
        data: undefined,
        isLoading: true,
        isError: false,
        error: null,
        fetchNextPage: vi.fn(),
        hasNextPage: false,
        isFetchingNextPage: false,
        refetch: vi.fn(),
      };
    }
    if (source.isError) {
      return {
        data: undefined,
        isLoading: false,
        isError: true,
        error: source.error,
        fetchNextPage: vi.fn(),
        hasNextPage: false,
        isFetchingNextPage: false,
        refetch: source.refetch,
      };
    }

    type SourceItem = {
      mediaId: number;
      mediaType: string;
      title: string;
      posterPath: string | null;
      backdropPath: string | null;
      year: number;
      rating: number | null;
      userRating: number | null;
      genres: string[];
      status: string;
      favourite: boolean;
      updatedAt: string;
    };
    const normalizedSearch = filters.search.trim().toLowerCase();
    const items = ((source.data ?? []) as SourceItem[])
      .filter((item) => (filters.mediaType ? item.mediaType === filters.mediaType : true))
      .filter((item) => (filters.status === "all" ? true : item.status === filters.status))
      .filter((item) => (filters.favouritesOnly ? item.favourite : true))
      .filter((item) => (normalizedSearch ? item.title.toLowerCase().includes(normalizedSearch) : true))
      .slice()
      .sort((a, b) => {
        if (filters.sort === "title") return a.title.localeCompare(b.title);
        if (filters.sort === "rating") return (b.userRating ?? b.rating ?? 0) - (a.userRating ?? a.rating ?? 0);
        return b.updatedAt.localeCompare(a.updatedAt);
      });

    return {
      data: { pages: [{ items, nextCursor: null }] },
      isLoading: false,
      isError: false,
      error: null,
      fetchNextPage: vi.fn(),
      hasNextPage: false,
      isFetchingNextPage: false,
      refetch: source.refetch,
    };
  }
);
// A membership-only view of the same libraryQueryMock() fixture — mirrors
// how the real useLibraryMediaKeys derives from list_library_media_keys
// (a lighter server-side query over the same table), not a second
// independent test fixture to keep in sync.
const libraryMediaKeysQueryMock = vi.fn(() => {
  const source = libraryQueryMock();
  if (source.isLoading || source.isError) return { data: undefined };
  type SourceItem = { mediaId: number; mediaType: string };
  return {
    data: ((source.data ?? []) as SourceItem[]).map((item) => ({ mediaId: item.mediaId, mediaType: item.mediaType })),
  };
});
vi.mock("@/features/library/use-library", () => ({
  useLibrary: () => libraryQueryMock(),
  useLibraryMediaKeys: () => libraryMediaKeysQueryMock(),
  useLibraryPage: (filters: {
    mediaType?: string;
    status: string;
    favouritesOnly: boolean;
    search: string;
    sort: string;
  }) => libraryPageQueryMock(filters),
  // This suite never activates a smart list (smartListFilter stays "all"),
  // but useSmartListMatches calls these unconditionally regardless — stub
  // to an empty, always-settled result so the component doesn't crash.
  useLibraryIdsMatchingFilters: () => ({ data: [], isLoading: false, isError: false, error: null, refetch: vi.fn() }),
  useLibraryItemsByKeys: () => ({ data: [], isPending: false, isError: false, error: null, refetch: vi.fn() }),
}));

vi.mock("@/features/progress/use-progress", () => ({
  useTrackedSeries: () => ({ data: [] }),
}));

const customListsState = {
  data: [] as Array<{ id: string; name: string; description?: string | null }>,
  isLoading: false,
  isError: false,
  error: null as unknown,
  refetch: vi.fn(),
  create: vi.fn(),
  remove: vi.fn(),
  isSaving: false,
};
const listItemsErrorRefetchMock = vi.fn();
// Stable across renders (unlike an inline vi.fn() per call) so a test can
// grab it once and assert on calls made to it after user interaction —
// ListItemRow re-renders on every state change, and an inline vi.fn() would
// be a fresh, uninspectable instance each time.
const listItemRemoveMock = vi.fn();
const customListItemsMock = vi.fn((listId: string) => {
  if (listId === "list-err") {
    return {
      data: [],
      isLoading: false,
      isError: true,
      error: new Error("list items failed"),
      refetch: listItemsErrorRefetchMock,
      remove: vi.fn(),
      isSaving: false,
    };
  }
  if (listId === "list-loading") {
    return {
      data: undefined,
      isLoading: true,
      isError: false,
      error: null,
      refetch: vi.fn(),
      remove: vi.fn(),
      isSaving: false,
    };
  }
  if (listId === "list-1") {
    return {
      data: [
        {
          id: "cli-only",
          listId: "list-1",
          mediaId: 10,
          mediaType: "movie",
          title: "Only In List",
          posterPath: null,
          position: 0,
          addedAt: "2026-01-05T00:00:00.000Z",
          updatedAt: "2026-01-05T00:00:00.000Z",
        },
        {
          id: "cli-dune",
          listId: "list-1",
          mediaId: 1,
          mediaType: "movie",
          title: "Dune",
          posterPath: null,
          position: 1,
          addedAt: "2026-01-04T00:00:00.000Z",
          updatedAt: "2026-01-04T00:00:00.000Z",
        },
      ],
      isLoading: false,
      isError: false,
      error: null,
      refetch: vi.fn(),
      remove: listItemRemoveMock,
      isSaving: false,
    };
  }
  return {
    data: [],
    isLoading: false,
    isError: false,
    error: null,
    refetch: vi.fn(),
    remove: vi.fn(),
    isSaving: false,
  };
});
vi.mock("@/features/custom-lists/use-custom-lists", () => ({
  useCustomLists: () => customListsState,
  useCustomListItems: (listId: string) => customListItemsMock(listId),
  // Mirrors the real hook's merge: one query per list, flattened — used by
  // useLibraryExplorer to surface list-only items in the default "browse
  // everything" view (see library-filtering.test.ts for the actual merge
  // logic under test; this just wires the same per-list mock into it).
  useAllCustomListItems: (listIds: string[]) => {
    const perList = listIds.map((listId) => customListItemsMock(listId));
    const data = perList.some((result) => result.data === undefined)
      ? undefined
      : perList.flatMap((result) => result.data ?? []);
    return { data, isLoading: perList.some((result) => result.isLoading) };
  },
}));

// Succinct fixture builder for the sort/filter test groups below — returns a
// full LibraryItem (rather than a hand-picked subset) so it can't silently
// drift out of sync with fields the real filtering/sorting logic reads, the
// way a partial shape once did for `tags`.
function makeLibraryItem(overrides: {
  mediaId: number;
  mediaType?: "movie" | "series";
  title: string;
  rating?: number | null;
  status?: "planned" | "watching" | "paused" | "completed" | "dropped";
  favourite?: boolean;
  updatedAt?: string;
}): LibraryItem {
  return {
    id: `item-${overrides.mediaId}`,
    profileId: DEFAULT_PROFILE_ID,
    mediaId: overrides.mediaId,
    mediaType: overrides.mediaType ?? "movie",
    title: overrides.title,
    posterPath: null,
    backdropPath: null,
    year: 2020,
    rating: overrides.rating ?? null,
    userRating: null,
    genres: [],
    status: overrides.status ?? "planned",
    favourite: overrides.favourite ?? false,
    notes: null,
    tags: [],
    startedAt: null,
    completedAt: null,
    rewatchCount: 0,
    createdAt: "2026-01-01T00:00:00.000Z",
    updatedAt: overrides.updatedAt ?? "2026-01-01T00:00:00.000Z",
  };
}

function renderPage() {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(<LibraryPage />, {
    wrapper: ({ children }) => <QueryClientProvider client={client}>{children}</QueryClientProvider>,
  });
}

// Renders LibraryExplorer standalone for props LibraryPage never passes
// (lockedMediaType, onBrowseAll, browseAllLabel) — those are only supplied
// by the /movies and /series "My list" tab hosts.
function renderExplorer(props: Parameters<typeof LibraryExplorer>[0] = {}) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(<LibraryExplorer {...props} />, {
    wrapper: ({ children }) => <QueryClientProvider client={client}>{children}</QueryClientProvider>,
  });
}

// Hoisted to file scope (rather than nested in one describe) so every
// describe block below — including the LibraryExplorer-focused ones added
// alongside the original LibraryPage list-management tests — starts from
// the same default library/custom-lists fixtures and mock reset.
beforeAll(async () => {
  await i18n.changeLanguage("en");
});

beforeEach(() => {
  libraryQueryMock.mockReset().mockReturnValue({
    data: [
      makeLibraryItem({
        mediaId: 1,
        title: "Dune",
        rating: 8,
        status: "planned",
        updatedAt: "2026-01-02T00:00:00.000Z",
      }),
      makeLibraryItem({
        mediaId: 2,
        mediaType: "series",
        title: "Severance",
        rating: 9,
        status: "watching",
        updatedAt: "2026-01-01T00:00:00.000Z",
      }),
    ],
    isLoading: false,
    isError: false,
    error: null,
    refetch: vi.fn(),
  });
  savedFiltersState.data = [];
  customListsState.data = [];
  customListsState.isLoading = false;
  customListsState.isError = false;
  customListsState.error = null;
  customListsState.refetch = vi.fn();
  customListsState.create.mockReset().mockResolvedValue(undefined);
  customListsState.remove.mockReset().mockResolvedValue(undefined);
  customListItemsMock.mockClear();
  listItemsErrorRefetchMock.mockReset();
  listItemRemoveMock.mockReset().mockResolvedValue(undefined);
  updatePreferenceMock.mockReset();
  preferencesDataMock.mockReset().mockReturnValue({ libraryViewMode: "grid" });
});

describe("LibraryPage — lists", () => {
  it("persists the grid/list choice as a preference instead of resetting on remount", async () => {
    const { unmount } = renderPage();
    await screen.findByText("Dune");

    screen.getByRole("button", { name: "List view" }).click();

    expect(updatePreferenceMock).toHaveBeenCalledWith({ key: "libraryViewMode", value: "list" });

    // Simulate the preference having been saved, then remount — the choice
    // should come from preferences, not reset to a fresh component's default.
    preferencesDataMock.mockReturnValue({ libraryViewMode: "list" });
    unmount();
    renderPage();

    expect(await screen.findByTestId("list")).toBeInTheDocument();
    expect(screen.queryByTestId("grid")).not.toBeInTheDocument();
  });

  it("switches back to grid view via the grid-view toggle button (never clicked elsewhere in this suite)", async () => {
    preferencesDataMock.mockReturnValue({ libraryViewMode: "list" });
    renderPage();
    await screen.findByTestId("list");

    fireEvent.click(screen.getByRole("button", { name: "Grid view" }));

    expect(updatePreferenceMock).toHaveBeenCalledWith({ key: "libraryViewMode", value: "grid" });
  });

  it("shows every library item when no list is selected", async () => {
    renderPage();

    expect(await screen.findByText("Dune")).toBeInTheDocument();
    expect(screen.getByText("Severance")).toBeInTheDocument();
    expect(screen.queryByLabelText("Filter by list")).not.toBeInTheDocument();
  });

  it("also shows, in the default browse view, a title that only sits in a list — the same one the hubs show", async () => {
    customListsState.data = [{ id: "list-1", name: "Weekend", description: null }];
    renderPage();

    expect(await screen.findByText("Dune")).toBeInTheDocument();
    expect(await screen.findByText("Only In List")).toBeInTheDocument();
    // Dune is a library row: it stays a single card.
    expect(screen.getAllByText("Dune")).toHaveLength(1);
  });

  it("hides a list-only title from the default view once a filter it cannot satisfy is active", async () => {
    customListsState.data = [{ id: "list-1", name: "Weekend", description: null }];
    renderPage();
    await screen.findByText("Only In List");

    fireEvent.click(screen.getByRole("button", { name: /favourites/i }));

    await waitFor(() => expect(screen.queryByText("Only In List")).not.toBeInTheDocument());
  });

  it("filtering by a list shows its items, including one not yet in the library, without duplicating one that is", async () => {
    customListsState.data = [{ id: "list-1", name: "Weekend", description: null }];
    renderPage();

    const select = await screen.findByLabelText("Filter by list");
    chooseSelectValue(select, "list-1");

    expect(await screen.findByText("Only In List")).toBeInTheDocument();
    expect(screen.getAllByText("Dune")).toHaveLength(1);
    expect(screen.queryByText("Severance")).not.toBeInTheDocument();
  });

  it("creates a new list from the manage-lists panel", async () => {
    renderPage();

    screen.getByRole("button", { name: /Custom lists/i }).click();
    fireEvent.change(await screen.findByLabelText("List name"), { target: { value: "Weekend" } });

    const createButton = screen.getByRole("button", { name: "Create" });
    await waitFor(() => expect(createButton).toBeEnabled());
    createButton.click();

    await waitFor(() => expect(customListsState.create).toHaveBeenCalledWith({ name: "Weekend", description: "" }));
  });

  it("disables Create while a list is being saved, so a double click cannot create it twice", async () => {
    customListsState.isSaving = true;
    try {
      renderPage();

      screen.getByRole("button", { name: /Custom lists/i }).click();
      fireEvent.change(await screen.findByLabelText("List name"), { target: { value: "Weekend" } });

      expect(screen.getByRole("button", { name: "Create" })).toBeDisabled();
    } finally {
      customListsState.isSaving = false;
    }
  });

  it("deleting a list goes through ConfirmDialog before calling remove", async () => {
    customListsState.data = [{ id: "list-1", name: "Weekend", description: null }];
    renderPage();

    screen.getByRole("button", { name: /Custom lists/i }).click();
    (await screen.findByRole("button", { name: "Delete list Weekend" })).click();

    const dialogConfirm = await screen.findByRole("button", { name: "Delete" });
    expect(customListsState.remove).not.toHaveBeenCalled();
    dialogConfirm.click();

    await waitFor(() => expect(customListsState.remove).toHaveBeenCalledWith("list-1"));
  });

  it("shows a translated error and keeps the typed name/description when list creation rejects", async () => {
    customListsState.create.mockReset().mockRejectedValueOnce(new Error("boom"));
    renderPage();

    screen.getByRole("button", { name: /Custom lists/i }).click();
    fireEvent.change(await screen.findByLabelText("List name"), { target: { value: "Weekend" } });
    fireEvent.change(screen.getByLabelText("List description"), { target: { value: "Movies to watch" } });

    const createButton = screen.getByRole("button", { name: "Create" });
    await waitFor(() => expect(createButton).toBeEnabled());
    createButton.click();

    expect(await screen.findByText("Operation failed.")).toBeInTheDocument();
    // Unlike the success path, the inputs are not cleared on failure.
    expect(screen.getByLabelText("List name")).toHaveValue("Weekend");
    expect(screen.getByLabelText("List description")).toHaveValue("Movies to watch");
  });

  it("shows a translated error and leaves the list in place when list deletion rejects", async () => {
    customListsState.data = [{ id: "list-1", name: "Weekend", description: null }];
    customListsState.remove.mockReset().mockRejectedValueOnce(new Error("boom"));
    renderPage();

    screen.getByRole("button", { name: /Custom lists/i }).click();
    (await screen.findByRole("button", { name: "Delete list Weekend" })).click();
    (await screen.findByRole("button", { name: "Delete" })).click();

    expect(await screen.findByText("Operation failed.")).toBeInTheDocument();
    expect(customListsState.remove).toHaveBeenCalledWith("list-1");

    // The dialog stays open on failure so the user can retry (see
    // library-explorer.tsx) — close it before checking the list is
    // still there, since it's aria-hidden behind the open modal.
    screen.getByRole("button", { name: "Cancel" }).click();
    await waitFor(() => expect(screen.getByRole("button", { name: "Weekend" })).toBeInTheDocument());
  });

  it("resets the active list filter back to All lists when the currently filtered-to list is deleted", async () => {
    customListsState.data = [{ id: "list-1", name: "Weekend", description: null }];
    renderPage();

    const select = await screen.findByLabelText<HTMLSelectElement>("Filter by list");
    chooseSelectValue(select, "list-1");
    expect(selectedValue(select)).toBe("list-1");

    screen.getByRole("button", { name: /Custom lists/i }).click();
    (await screen.findByRole("button", { name: "Delete list Weekend" })).click();
    (await screen.findByRole("button", { name: "Delete" })).click();

    await waitFor(() => expect(customListsState.remove).toHaveBeenCalledWith("list-1"));
    await waitFor(() => expect(selectedValue(select)).toBe("all"));
  });

  it("cancelling the delete-list ConfirmDialog closes it without calling remove", async () => {
    customListsState.data = [{ id: "list-1", name: "Weekend", description: null }];
    renderPage();

    screen.getByRole("button", { name: /Custom lists/i }).click();
    (await screen.findByRole("button", { name: "Delete list Weekend" })).click();
    const cancelButton = await screen.findByRole("button", { name: "Cancel" });
    fireEvent.click(cancelButton);

    await waitFor(() => expect(screen.queryByRole("button", { name: "Cancel" })).not.toBeInTheDocument());
    expect(customListsState.remove).not.toHaveBeenCalled();
    expect(screen.getByRole("button", { name: "Weekend" })).toBeInTheDocument();
  });

  it("renders a RemoteErrorState with working retry when the custom-lists query itself errors", async () => {
    customListsState.isError = true;
    customListsState.error = new Error("lists down");
    const refetch = vi.fn();
    customListsState.refetch = refetch;
    renderPage();

    screen.getByRole("button", { name: /Custom lists/i }).click();
    expect(await screen.findByText("Unable to load the catalogue")).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "Try again" }));
    expect(refetch).toHaveBeenCalledTimes(1);
  });
});

describe("LibraryExplorer — ListItemRow (a list opened from the Custom lists panel)", () => {
  it("shows a loading state while a newly opened list's items are still loading", async () => {
    customListsState.data = [{ id: "list-loading", name: "Loading List", description: null }];
    renderPage();

    screen.getByRole("button", { name: /Custom lists/i }).click();
    (await screen.findByRole("button", { name: "Loading List" })).click();

    expect(await screen.findByRole("status")).toHaveTextContent("Loading…");
  });

  it("shows its own RemoteErrorState with working retry when the opened list's own items query errors", async () => {
    customListsState.data = [{ id: "list-err", name: "Broken List", description: null }];
    renderPage();

    screen.getByRole("button", { name: /Custom lists/i }).click();
    (await screen.findByRole("button", { name: "Broken List" })).click();

    expect(await screen.findByText("Unable to load the catalogue")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Try again" }));
    expect(listItemsErrorRefetchMock).toHaveBeenCalledTimes(1);
  });

  it("shows the itemsEmpty message when the opened list has no items", async () => {
    customListsState.data = [{ id: "list-2", name: "Empty List", description: null }];
    renderPage();

    screen.getByRole("button", { name: /Custom lists/i }).click();
    (await screen.findByRole("button", { name: "Empty List" })).click();

    expect(await screen.findByText("This list is empty.")).toBeInTheDocument();
  });

  it("toggles a list open and closed when its name is clicked twice", async () => {
    customListsState.data = [{ id: "list-1", name: "Weekend", description: null }];
    renderPage();

    screen.getByRole("button", { name: /Custom lists/i }).click();
    const listButton = await screen.findByRole("button", { name: "Weekend" });

    // The title also sits in the default grid (a list-only title is browsable
    // from "all"), so the opened list is told apart by its own row action.
    const removeFromList = { name: "Remove Only In List from this list" };
    fireEvent.click(listButton);
    expect(await screen.findByRole("button", removeFromList)).toBeInTheDocument();

    fireEvent.click(listButton);
    await waitFor(() => expect(screen.queryByRole("button", removeFromList)).not.toBeInTheDocument());
  });

  it("exports the opened list's own items (not another list's) as a downloaded JSON file", async () => {
    customListsState.data = [{ id: "list-1", name: "Weekend", description: null }];
    renderPage();
    // jsdom doesn't implement these; the export button calls them directly —
    // same stubbing pattern as backup-tools.test.tsx's own export test.
    URL.createObjectURL = vi.fn(() => "blob:mock-url");
    URL.revokeObjectURL = vi.fn();
    const anchorClickSpy = vi.spyOn(HTMLAnchorElement.prototype, "click").mockImplementation(() => undefined);
    const blobSpy = vi.spyOn(global, "Blob");

    screen.getByRole("button", { name: /Custom lists/i }).click();
    (await screen.findByRole("button", { name: "Weekend" })).click();
    await screen.findByRole("button", { name: "Remove Only In List from this list" });

    fireEvent.click(screen.getByRole("button", { name: "Export this list" }));

    expect(anchorClickSpy).toHaveBeenCalledTimes(1);
    const parts = blobSpy.mock.calls[0]?.[0] as string[] | undefined;
    const payload = JSON.parse(parts![0]!) as {
      kind: string;
      list: { name: string };
      items: Array<{ mediaId: number }>;
    };
    expect(payload.kind).toBe("list-export");
    expect(payload.list.name).toBe("Weekend");
    expect(payload.items.map((item) => item.mediaId).sort()).toEqual([1, 10]);

    blobSpy.mockRestore();
  });

  it("removes an item after confirming, calling remove with the right mediaId/mediaType", async () => {
    customListsState.data = [{ id: "list-1", name: "Weekend", description: null }];
    renderPage();

    screen.getByRole("button", { name: /Custom lists/i }).click();
    (await screen.findByRole("button", { name: "Weekend" })).click();
    await screen.findByRole("button", { name: "Remove Only In List from this list" });

    fireEvent.click(screen.getByRole("button", { name: "Remove Only In List from this list" }));

    const dialogConfirm = await screen.findByRole("button", { name: "Remove" });
    expect(screen.getByText("Remove Only In List from this list?")).toBeInTheDocument();
    expect(listItemRemoveMock).not.toHaveBeenCalled();
    dialogConfirm.click();

    await waitFor(() => expect(listItemRemoveMock).toHaveBeenCalledWith({ mediaId: 10, mediaType: "movie" }));
  });

  it("shows a translated error when confirming item removal rejects", async () => {
    customListsState.data = [{ id: "list-1", name: "Weekend", description: null }];
    listItemRemoveMock.mockRejectedValueOnce(new Error("boom"));
    renderPage();

    screen.getByRole("button", { name: /Custom lists/i }).click();
    (await screen.findByRole("button", { name: "Weekend" })).click();
    await screen.findByRole("button", { name: "Remove Only In List from this list" });

    fireEvent.click(screen.getByRole("button", { name: "Remove Only In List from this list" }));
    (await screen.findByRole("button", { name: "Remove" })).click();

    expect(await screen.findByText("Operation failed.")).toBeInTheDocument();
  });

  it("cancelling the item-removal ConfirmDialog closes it without calling remove", async () => {
    customListsState.data = [{ id: "list-1", name: "Weekend", description: null }];
    renderPage();

    screen.getByRole("button", { name: /Custom lists/i }).click();
    (await screen.findByRole("button", { name: "Weekend" })).click();
    await screen.findByRole("button", { name: "Remove Only In List from this list" });

    fireEvent.click(screen.getByRole("button", { name: "Remove Only In List from this list" }));
    const cancelButton = await screen.findByRole("button", { name: "Cancel" });
    fireEvent.click(cancelButton);

    await waitFor(() => expect(screen.queryByRole("button", { name: "Cancel" })).not.toBeInTheDocument());
    expect(listItemRemoveMock).not.toHaveBeenCalled();
    // The row itself is still there — only the dialog closed.
    expect(screen.getByRole("button", { name: "Remove Only In List from this list" })).toBeInTheDocument();
  });
});

describe("LibraryExplorer — saved filters per surface", () => {
  const savedViews = [
    { id: "s-all", name: "Older view", filters: { statusFilter: "paused" } },
    { id: "s-movie", name: "Movie view", filters: { typeFilter: "movie", statusFilter: "all" } },
    { id: "s-series", name: "Series view", filters: { typeFilter: "series", statusFilter: "all" } },
  ];

  it("lists every saved view on /library, including those saved before the hubs were told apart", async () => {
    savedFiltersState.data = savedViews;
    renderExplorer();

    expect(await screen.findByRole("button", { name: "Older view" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Movie view" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Series view" })).toBeInTheDocument();
  });

  it("lists only the views saved for its own media type on a hub", async () => {
    savedFiltersState.data = savedViews;
    renderExplorer({ lockedMediaType: "movie" });

    expect(await screen.findByRole("button", { name: "Movie view" })).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Series view" })).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Older view" })).not.toBeInTheDocument();
  });
});

describe("LibraryExplorer — lockedMediaType", () => {
  it("hides the type filter and pre-applies it when locked to movies", async () => {
    renderExplorer({ lockedMediaType: "movie" });

    const sections = await screen.findByTestId("movie-sections");
    expect(within(sections).getByText("Dune")).toBeInTheDocument();
    expect(within(sections).queryByText("Severance")).not.toBeInTheDocument();
    expect(screen.queryByTestId("series-sections")).not.toBeInTheDocument();
    expect(screen.queryByTestId("grid")).not.toBeInTheDocument();

    expect(screen.queryByRole("button", { name: "Movies" })).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Series" })).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /Custom lists/i })).not.toBeInTheDocument();
  });

  it("hides the type filter and pre-applies it when locked to series, rendering SeriesLibrarySections", async () => {
    renderExplorer({ lockedMediaType: "series" });

    const sections = await screen.findByTestId("series-sections");
    expect(within(sections).getByText("Severance")).toBeInTheDocument();
    expect(within(sections).queryByText("Dune")).not.toBeInTheDocument();
    expect(screen.queryByTestId("movie-sections")).not.toBeInTheDocument();

    expect(screen.queryByRole("button", { name: "Movies" })).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Series" })).not.toBeInTheDocument();
  });

  it("shows the type filter and the plain grid when no type is locked", async () => {
    renderExplorer();

    expect(await screen.findByRole("button", { name: "Movies" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Series" })).toBeInTheDocument();
    expect(screen.getByTestId("grid")).toBeInTheDocument();
  });

  it("surfaces a list-only movie in the locked /movies hub without selecting its list first", async () => {
    // "Only In List" (list-1, per customListItemsMock) has no library status
    // at all — this is the exact gap reported against the Series/Movies
    // pages: a title added to a list but never marked planned/watching/etc.
    // used to be invisible outside that one list's own filtered view.
    customListsState.data = [{ id: "list-1", name: "Weekend", description: null }];
    renderExplorer({ lockedMediaType: "movie" });

    const sections = await screen.findByTestId("movie-sections");
    expect(within(sections).getByText("Dune")).toBeInTheDocument();
    expect(within(sections).getByText("Only In List")).toBeInTheDocument();
  });
});

describe("LibraryExplorer — favourites filter", () => {
  it("filters down to favourites only and reflects the pressed state", async () => {
    libraryQueryMock.mockReturnValue({
      data: [
        makeLibraryItem({ mediaId: 1, title: "Dune", favourite: false }),
        makeLibraryItem({ mediaId: 2, mediaType: "series", title: "Severance", favourite: true }),
      ],
      isLoading: false,
      isError: false,
      error: null,
      refetch: vi.fn(),
    });
    renderPage();

    await screen.findByText("Dune");
    const favouritesButton = screen.getByRole("button", { name: "Favourites" });
    expect(favouritesButton).toHaveAttribute("aria-pressed", "false");

    fireEvent.click(favouritesButton);

    expect(favouritesButton).toHaveAttribute("aria-pressed", "true");
    expect(screen.queryByText("Dune")).not.toBeInTheDocument();
    expect(screen.getByText("Severance")).toBeInTheDocument();
  });
});

describe("LibraryExplorer — sorting", () => {
  beforeEach(() => {
    // Title (asc) order: Apple, Banana, Cherry.
    // Rating (desc, null -> 0) order: Banana(9), Cherry(5), Apple(null).
    // Recent (desc updatedAt) order: Cherry, Apple, Banana.
    libraryQueryMock.mockReturnValue({
      data: [
        makeLibraryItem({ mediaId: 1, title: "Apple", rating: null, updatedAt: "2026-01-02T00:00:00.000Z" }),
        makeLibraryItem({ mediaId: 2, title: "Banana", rating: 9, updatedAt: "2026-01-01T00:00:00.000Z" }),
        makeLibraryItem({ mediaId: 3, title: "Cherry", rating: 5, updatedAt: "2026-01-03T00:00:00.000Z" }),
      ],
      isLoading: false,
      isError: false,
      error: null,
      refetch: vi.fn(),
    });
  });

  function titlesInGrid() {
    return within(screen.getByTestId("grid"))
      .getAllByText(/^(Apple|Banana|Cherry)$/)
      .map((el) => el.textContent);
  }

  it("sorts by most recently updated by default", async () => {
    renderPage();

    await screen.findByText("Apple");
    expect(titlesInGrid()).toEqual(["Cherry", "Apple", "Banana"]);
  });

  it("sorts alphabetically by title when selected", async () => {
    renderPage();
    await screen.findByText("Apple");

    fireEvent.click(screen.getByRole("button", { name: "Title" }));

    expect(titlesInGrid()).toEqual(["Apple", "Banana", "Cherry"]);
  });

  it("sorts by rating descending, falling back to 0 for a null rating", async () => {
    renderPage();
    await screen.findByText("Apple");

    fireEvent.click(screen.getByRole("button", { name: "Rating" }));

    expect(titlesInGrid()).toEqual(["Banana", "Cherry", "Apple"]);
  });
});

describe("LibraryExplorer — status filter", () => {
  beforeEach(() => {
    libraryQueryMock.mockReturnValue({
      data: [
        makeLibraryItem({ mediaId: 1, title: "PlannedItem", status: "planned" }),
        makeLibraryItem({ mediaId: 2, title: "WatchingItem", status: "watching" }),
        makeLibraryItem({ mediaId: 3, title: "PausedItem", status: "paused" }),
        makeLibraryItem({ mediaId: 4, title: "CompletedItem", status: "completed" }),
        makeLibraryItem({ mediaId: 5, title: "DroppedItem", status: "dropped" }),
      ],
      isLoading: false,
      isError: false,
      error: null,
      refetch: vi.fn(),
    });
  });

  it.each([
    { label: "To watch", visible: "PlannedItem" },
    { label: "Watching", visible: "WatchingItem" },
    { label: "Paused", visible: "PausedItem" },
    { label: "Completed", visible: "CompletedItem" },
    { label: "Dropped", visible: "DroppedItem" },
  ])("filtering by status $label shows only $visible", async ({ label, visible }) => {
    renderPage();
    await screen.findByText("PlannedItem");

    fireEvent.click(screen.getByRole("button", { name: label }));

    expect(screen.getByText(visible)).toBeInTheDocument();
    ["PlannedItem", "WatchingItem", "PausedItem", "CompletedItem", "DroppedItem"]
      .filter((title) => title !== visible)
      .forEach((title) => expect(screen.queryByText(title)).not.toBeInTheDocument());
  });
});

describe("LibraryExplorer — onBrowseAll / browseAllLabel", () => {
  it("renders the browse-all button and calls onBrowseAll when clicked", async () => {
    const onBrowseAll = vi.fn();
    renderExplorer({ onBrowseAll, browseAllLabel: "See all movies" });

    const button = await screen.findByRole("button", { name: "See all movies" });
    fireEvent.click(button);

    expect(onBrowseAll).toHaveBeenCalledTimes(1);
  });

  it("does not render a browse-all button when onBrowseAll is not provided", async () => {
    renderExplorer({ browseAllLabel: "See all movies" });

    await screen.findByText("Dune");
    expect(screen.queryByRole("button", { name: "See all movies" })).not.toBeInTheDocument();
  });

  it("does not render a browse-all-labeled button when browseAllLabel is not provided", async () => {
    renderExplorer({ onBrowseAll: vi.fn() });

    await screen.findByText("Dune");
    expect(screen.queryByRole("button", { name: "See all movies" })).not.toBeInTheDocument();
  });

  it("does not render the browse-all button when there are no results", async () => {
    libraryQueryMock.mockReturnValue({
      data: [],
      isLoading: false,
      isError: false,
      error: null,
      refetch: vi.fn(),
    });
    renderExplorer({ onBrowseAll: vi.fn(), browseAllLabel: "See all movies" });

    await screen.findByText("Your library is empty");
    expect(screen.queryByRole("button", { name: "See all movies" })).not.toBeInTheDocument();
  });
});

describe("LibraryExplorer — empty states", () => {
  it("shows the generic empty-library state with an explore-catalogue CTA when nothing matches at all", async () => {
    libraryQueryMock.mockReturnValue({
      data: [],
      isLoading: false,
      isError: false,
      error: null,
      refetch: vi.fn(),
    });
    renderPage();

    expect(await screen.findByText("Your library is empty")).toBeInTheDocument();
    const cta = screen.getByRole("link", { name: "Discover movies & series" });
    expect(cta).toHaveAttribute("href", "/search");
    expect(screen.queryByText("This list is empty")).not.toBeInTheDocument();
  });

  it("shows the no-results state (not the empty-library state) when filtered to a list with no matching items", async () => {
    customListsState.data = [{ id: "list-empty", name: "Weekend", description: null }];
    renderPage();

    const select = await screen.findByLabelText("Filter by list");
    chooseSelectValue(select, "list-empty");

    expect(await screen.findByText("No matches")).toBeInTheDocument();
    expect(screen.queryByText("Your library is empty")).not.toBeInTheDocument();
    expect(screen.queryByRole("link", { name: "Discover movies & series" })).not.toBeInTheDocument();
  });

  it("shows the no-results state with a working Clear filters button when a status filter matches nothing", async () => {
    renderPage();
    await screen.findByText("Dune");

    fireEvent.click(screen.getByRole("button", { name: "Watching" }));
    await screen.findByText("Severance");
    fireEvent.click(screen.getByRole("button", { name: "Paused" }));

    expect(await screen.findByText("No matches")).toBeInTheDocument();
    expect(screen.queryByText("Your library is empty")).not.toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "Clear filters" }));

    expect(await screen.findByText("Dune")).toBeInTheDocument();
    expect(screen.getByText("Severance")).toBeInTheDocument();
  });

  it("shows the no-results state when the text search matches nothing, and Clear filters resets it", async () => {
    renderPage();
    await screen.findByText("Dune");

    fireEvent.change(screen.getByLabelText("Search your library by title, notes or tags…"), {
      target: { value: "nonexistent title" },
    });

    expect(await screen.findByText("No matches")).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "Clear filters" }));

    expect(await screen.findByText("Dune")).toBeInTheDocument();
    expect(screen.getByText("Severance")).toBeInTheDocument();
  });
});

describe("LibraryExplorer — text search", () => {
  it("filters items by case-insensitive title substring match", async () => {
    renderPage();
    await screen.findByText("Dune");

    fireEvent.change(screen.getByLabelText("Search your library by title, notes or tags…"), {
      target: { value: "dun" },
    });

    // The server-paginated search term is debounced (see DEBOUNCE_MS in
    // library-explorer.tsx), so the filtered result lands a moment after
    // the keystroke rather than in the same tick.
    await waitFor(() => expect(screen.queryByText("Severance")).not.toBeInTheDocument());
    expect(screen.getByText("Dune")).toBeInTheDocument();
  });

  it("combines the text search with other active filters using AND semantics", async () => {
    libraryQueryMock.mockReturnValue({
      data: [
        makeLibraryItem({ mediaId: 1, title: "Dune", status: "planned" }),
        makeLibraryItem({ mediaId: 2, title: "Dune Two", status: "watching" }),
      ],
      isLoading: false,
      isError: false,
      error: null,
      refetch: vi.fn(),
    });
    renderPage();
    await screen.findByText("Dune");

    fireEvent.change(screen.getByLabelText("Search your library by title, notes or tags…"), {
      target: { value: "dune" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Watching" }));

    // Same debounce note as the test above — the search half of this
    // combined filter lands a moment after the keystroke.
    await waitFor(() => expect(screen.queryByText("Dune")).not.toBeInTheDocument());
    expect(screen.getByText("Dune Two")).toBeInTheDocument();
  });
});

describe("LibraryExplorer — remote error states", () => {
  it("renders a RemoteErrorState with working retry when the library query itself errors", async () => {
    const refetch = vi.fn();
    libraryQueryMock.mockReturnValue({
      data: undefined,
      isLoading: false,
      isError: true,
      error: new Error("network down"),
      refetch,
    });
    renderPage();

    expect(await screen.findByText("Unable to load the catalogue")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Try again" }));

    expect(refetch).toHaveBeenCalledTimes(1);
  });

  it("renders its own RemoteErrorState with working retry when the filtered list's items query errors", async () => {
    customListsState.data = [{ id: "list-err", name: "Broken list", description: null }];
    renderPage();

    const select = await screen.findByLabelText("Filter by list");
    chooseSelectValue(select, "list-err");

    expect(await screen.findByText("Unable to load the catalogue")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Try again" }));

    expect(listItemsErrorRefetchMock).toHaveBeenCalledTimes(1);
  });
});

describe("LibraryExplorer — accessibility", () => {
  it("has no detectable accessibility violations with a populated library", async () => {
    const { container } = renderExplorer();

    expect(await screen.findByText("Dune")).toBeInTheDocument();
    expect(await axe(container)).toHaveNoViolations();
  });
});

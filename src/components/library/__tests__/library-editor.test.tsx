import { beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import type { PropsWithChildren } from "react";
import i18n from "@/i18n";
import { LibraryEditor } from "../library-editor";
import type { LibraryStatus, MediaSummary } from "@/types/media";
import { chooseSelectValue, selectedValue } from "@/shared/test-utils";

const save = vi.fn(() => Promise.resolve());
const refetch = vi.fn();
const useLibraryItemMock = vi.fn();

vi.mock("@/features/library/use-library", () => ({
  useLibraryItem: () => useLibraryItemMock(),
  useLibraryDistinctTags: () => ({ data: [] }),
}));

const toastMock = vi.fn();
vi.mock("@/components/ui/use-toast", () => ({ toast: (...args: unknown[]) => toastMock(...args) }));

// LibraryEditor now renders AddToListButton inline (see the "within the
// library panel" fix) — stub the lists it reads so this suite stays focused
// on the save/remove form instead of also exercising list data.
vi.mock("@/features/custom-lists/custom-list-repository", () => ({
  customListRepository: { list: () => Promise.resolve([]) },
}));

// AddToListButton's no-lists-yet state links to /library — no RouterProvider
// exists in this render, same workaround as media-card.test.tsx's own mock.
vi.mock("@tanstack/react-router", () => ({
  Link: ({ children, to }: PropsWithChildren<{ to: string }>) => <a href={to}>{children}</a>,
}));

const media: MediaSummary = {
  id: 7,
  mediaType: "movie",
  title: "Test Movie",
  overview: "",
  genres: [],
  cast: [],
};

const libraryItem = {
  id: "item-1",
  profileId: "default",
  mediaId: 7,
  mediaType: "movie" as const,
  status: "watching" as const,
  favourite: true,
  userRating: 8,
  notes: "Great film",
  tags: ["favourite-director"],
  rewatchCount: 1,
  startedAt: null,
  completedAt: null,
  createdAt: "2026-01-01T00:00:00.000Z",
  updatedAt: "2026-01-01T00:00:00.000Z",
};

// AddToListButton (rendered inline once the entry has loaded, see below)
// reads real react-query hooks — only that render path needs a QueryClient.
function renderLoaded() {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(<LibraryEditor media={media} />, {
    wrapper: ({ children }) => <QueryClientProvider client={client}>{children}</QueryClientProvider>,
  });
}

describe("LibraryEditor", () => {
  beforeAll(async () => {
    await i18n.changeLanguage("en");
  });

  beforeEach(() => {
    save.mockReset();
    refetch.mockReset();
    useLibraryItemMock.mockReset();
    toastMock.mockReset();
  });

  it("does not render a Save button while the initial fetch is still in flight", () => {
    useLibraryItemMock.mockReturnValue({
      data: undefined,
      isLoading: true,
      isError: false,
      save,
      remove: vi.fn(),
      isSaving: false,
      refetch,
    });

    render(<LibraryEditor media={media} />);

    expect(screen.queryByRole("button", { name: /save/i })).not.toBeInTheDocument();
  });

  it("does not render a Save button when the initial fetch failed, and offers a retry instead", () => {
    useLibraryItemMock.mockReturnValue({
      data: undefined,
      isLoading: false,
      isError: true,
      error: new Error("sqlite unavailable"),
      save,
      remove: vi.fn(),
      isSaving: false,
      refetch,
    });

    render(<LibraryEditor media={media} />);

    expect(screen.queryByRole("button", { name: /save/i })).not.toBeInTheDocument();
    const retryButton = screen.getByRole("button", { name: /try again/i });
    retryButton.click();
    expect(refetch).toHaveBeenCalled();
  });

  it("renders the form and lets the user save once the existing entry has loaded", () => {
    useLibraryItemMock.mockReturnValue({
      data: libraryItem,
      isLoading: false,
      isError: false,
      save,
      remove: vi.fn(),
      isSaving: false,
      refetch,
    });

    renderLoaded();

    const saveButton = screen.getByRole("button", { name: /save/i });
    expect(saveButton).toBeEnabled();
    saveButton.click();

    expect(save).toHaveBeenCalledWith(
      expect.objectContaining({
        status: "watching",
        userRating: 8,
        notes: "Great film",
        tags: ["favourite-director"],
        rewatchCount: 1,
      })
    );
    // favourite is FavouriteButton's field now (see the page hero), not
    // this form's — its save() payload should never carry it.
    const [payload] = save.mock.calls[0] as unknown as [Record<string, unknown>];
    expect(payload).not.toHaveProperty("favourite");
  });

  it("renders the add-to-list control inside the same library panel", () => {
    useLibraryItemMock.mockReturnValue({
      data: libraryItem,
      isLoading: false,
      isError: false,
      save,
      remove: vi.fn(),
      isSaving: false,
      refetch,
    });

    const { container } = renderLoaded();

    // Both live inside the editor's single top-level Panel — this used to be
    // a separate, unlabeled control rendered below it instead.
    const panel = container.firstElementChild;
    expect(panel).toHaveTextContent("Add to a list");
    expect(panel).toHaveTextContent("Save");
  });

  it("shows the add-to-list control right away, with no accordion to open first", async () => {
    useLibraryItemMock.mockReturnValue({
      data: libraryItem,
      isLoading: false,
      isError: false,
      save,
      remove: vi.fn(),
      isSaving: false,
      refetch,
    });

    renderLoaded();

    // Right after marking something is the moment a user is most likely to
    // also want to add it to a list — it used to take an extra click to
    // reveal this (a collapsed accordion), which this asserts is gone.
    expect(await screen.findByText(/don't have any lists yet/i)).toBeInTheDocument();
  });

  it("shows a success toast once the save resolves", async () => {
    useLibraryItemMock.mockReturnValue({
      data: libraryItem,
      isLoading: false,
      isError: false,
      save,
      remove: vi.fn(),
      isSaving: false,
      refetch,
    });

    renderLoaded();
    screen.getByRole("button", { name: /save/i }).click();

    await vi.waitFor(() => expect(toastMock).toHaveBeenCalledWith({ description: "Saved.", variant: "success" }));
  });

  // The app-wide MutationCache.onError handler (see query-client.ts and its
  // own test) is now the single place a save failure surfaces to the user —
  // this component no longer shows its own error toast, which would
  // otherwise double up with that global one. Covered here as "doesn't
  // duplicate", not "shows an error toast".
  it("does not show its own error toast when saving fails, leaving that to the app-wide mutation error handler", async () => {
    save.mockReset().mockRejectedValueOnce(new Error("sql.execute not allowed"));
    useLibraryItemMock.mockReturnValue({
      data: libraryItem,
      isLoading: false,
      isError: false,
      save,
      remove: vi.fn(),
      isSaving: false,
      refetch,
    });

    renderLoaded();
    screen.getByRole("button", { name: /save/i }).click();

    await vi.waitFor(() => expect(save).toHaveBeenCalled());
    expect(toastMock).not.toHaveBeenCalled();
  });

  it("changes the status and sends the new value on save", () => {
    useLibraryItemMock.mockReturnValue({
      data: libraryItem, // status: "watching"
      isLoading: false,
      isError: false,
      save,
      remove: vi.fn(),
      isSaving: false,
      refetch,
    });

    renderLoaded();
    chooseSelectValue(screen.getByLabelText("Status"), "completed");
    screen.getByRole("button", { name: /save/i }).click();

    expect(save).toHaveBeenCalledWith(expect.objectContaining({ status: "completed" }));
  });

  describe("automatic status", () => {
    const resetStatusToAuto = vi.fn();

    function mockEntry(data: typeof libraryItem | null, saved: object) {
      save.mockResolvedValue(saved as never);
      resetStatusToAuto.mockReset().mockResolvedValue(undefined);
      useLibraryItemMock.mockReturnValue({
        data,
        isLoading: false,
        isError: false,
        save,
        resetStatusToAuto,
        remove: vi.fn(),
        isSaving: false,
        refetch,
      });
    }

    it("switches to Automatic: the status stays out of the patch and is recomputed after the save", async () => {
      mockEntry({ ...libraryItem, statusOrigin: "manual" } as typeof libraryItem, {
        ...libraryItem,
        statusOrigin: "manual",
      });

      renderLoaded();
      chooseSelectValue(screen.getByLabelText("Status"), "auto");
      expect(screen.getByText("Follows what you watch — currently Watching.")).toBeInTheDocument();
      screen.getByRole("button", { name: /save/i }).click();

      await waitFor(() => expect(resetStatusToAuto).toHaveBeenCalledTimes(1));
      const [patch] = save.mock.calls[0] as unknown as [Record<string, unknown>];
      expect(patch).not.toHaveProperty("status");
    });

    it("shows an already automatic entry as Automatic and does not reset it again", async () => {
      mockEntry({ ...libraryItem, statusOrigin: "auto" } as typeof libraryItem, {
        ...libraryItem,
        statusOrigin: "auto",
      });

      renderLoaded();
      expect(selectedValue(screen.getByLabelText("Status"))).toBe(String("auto"));
      screen.getByRole("button", { name: /save/i }).click();

      await waitFor(() => expect(save).toHaveBeenCalledTimes(1));
      const [patch] = save.mock.calls[0] as unknown as [Record<string, unknown>];
      expect(patch).not.toHaveProperty("status");
      expect(resetStatusToAuto).not.toHaveBeenCalled();
    });

    it("picking a concrete status turns Automatic off and saves the choice", async () => {
      mockEntry({ ...libraryItem, statusOrigin: "auto" } as typeof libraryItem, {
        ...libraryItem,
        statusOrigin: "manual",
      });

      renderLoaded();
      chooseSelectValue(screen.getByLabelText("Status"), "paused");
      screen.getByRole("button", { name: /save/i }).click();

      await waitFor(() => expect(save).toHaveBeenCalledWith(expect.objectContaining({ status: "paused" })));
      expect(resetStatusToAuto).not.toHaveBeenCalled();
    });

    it("explains Automatic for a title that is not in the library yet, and applies it once saved", async () => {
      mockEntry(null, { ...libraryItem, statusOrigin: "manual" });

      renderLoaded();
      chooseSelectValue(screen.getByLabelText("Status"), "auto");
      expect(screen.getByText("Follows what you watch once you have started.")).toBeInTheDocument();
      screen.getByRole("button", { name: /save/i }).click();

      await waitFor(() => expect(resetStatusToAuto).toHaveBeenCalledTimes(1));
    });
  });

  it("moves the star rating via the keyboard and saves the new value", () => {
    useLibraryItemMock.mockReturnValue({
      data: libraryItem, // userRating: 8
      isLoading: false,
      isError: false,
      save,
      remove: vi.fn(),
      isSaving: false,
      refetch,
    });

    renderLoaded();
    const slider = screen.getByRole("slider", { name: "My rating / 10" });
    expect(slider).toHaveAttribute("aria-valuenow", "8");
    fireEvent.keyDown(slider, { key: "End" });
    expect(slider).toHaveAttribute("aria-valuenow", "10");
    screen.getByRole("button", { name: /save/i }).click();

    expect(save).toHaveBeenCalledWith(expect.objectContaining({ userRating: 10 }));
  });

  it("floors a negative rewatch count to 0 on save", () => {
    useLibraryItemMock.mockReturnValue({
      data: libraryItem,
      isLoading: false,
      isError: false,
      save,
      remove: vi.fn(),
      isSaving: false,
      refetch,
    });

    renderLoaded();
    fireEvent.change(screen.getByLabelText("Rewatches"), { target: { value: "-3" } });
    screen.getByRole("button", { name: /save/i }).click();

    expect(save).toHaveBeenCalledWith(expect.objectContaining({ rewatchCount: 0 }));
  });

  it("trims and splits the tags field, and edits private notes, sending both on save", () => {
    useLibraryItemMock.mockReturnValue({
      data: libraryItem,
      isLoading: false,
      isError: false,
      save,
      remove: vi.fn(),
      isSaving: false,
      refetch,
    });

    renderLoaded();
    const tagsInput = screen.getByLabelText("Tags");
    fireEvent.change(tagsInput, { target: { value: " comfort watch ,  rewatch , " } });
    fireEvent.keyDown(tagsInput, { key: "Enter" });
    fireEvent.change(screen.getByLabelText("Private notes"), { target: { value: "   " } });
    screen.getByRole("button", { name: /save/i }).click();

    expect(save).toHaveBeenCalledWith(
      expect.objectContaining({ tags: ["favourite-director", "comfort watch", "rewatch"], notes: null })
    );
  });

  it("saves a tag still being typed when Save is clicked right after", () => {
    useLibraryItemMock.mockReturnValue({
      data: libraryItem,
      isLoading: false,
      isError: false,
      save,
      remove: vi.fn(),
      isSaving: false,
      refetch,
    });

    renderLoaded();
    const tagsInput = screen.getByLabelText("Tags");
    fireEvent.change(tagsInput, { target: { value: "weekend" } });
    // What a real click on Save does first: the tag field loses focus.
    fireEvent.blur(tagsInput);
    screen.getByRole("button", { name: /save/i }).click();

    expect(save).toHaveBeenCalledWith(expect.objectContaining({ tags: ["favourite-director", "weekend"] }));
  });

  it("keeps unsaved edits when the stored entry changes underneath (e.g. the favourite toggle)", () => {
    const state: { data: typeof libraryItem } = { data: libraryItem };
    useLibraryItemMock.mockImplementation(() => ({
      data: state.data,
      isLoading: false,
      isError: false,
      save,
      remove: vi.fn(),
      isSaving: false,
      refetch,
    }));

    const view = renderLoaded();
    fireEvent.change(screen.getByLabelText("Private notes"), { target: { value: "Rewatch with Sam" } });

    // FavouriteButton saved: the query now holds a new object.
    state.data = { ...libraryItem, favourite: false, updatedAt: "2026-02-01T00:00:00.000Z" };
    view.rerender(<LibraryEditor media={media} />);

    expect(screen.getByLabelText("Private notes")).toHaveValue("Rewatch with Sam");
    screen.getByRole("button", { name: /save/i }).click();
    expect(save).toHaveBeenCalledWith(expect.objectContaining({ notes: "Rewatch with Sam" }));
  });

  it("still picks up a stored change on a field the user has not touched", () => {
    const state: { data: Omit<typeof libraryItem, "status"> & { status: LibraryStatus } } = { data: libraryItem };
    useLibraryItemMock.mockImplementation(() => ({
      data: state.data,
      isLoading: false,
      isError: false,
      save,
      remove: vi.fn(),
      isSaving: false,
      refetch,
    }));

    const view = renderLoaded();
    // Watching episodes moved the entry to "completed" behind the form's back.
    state.data = { ...libraryItem, status: "completed" as const };
    view.rerender(<LibraryEditor media={media} />);

    expect(selectedValue(screen.getByLabelText("Status"))).toBe(String("completed"));
  });

  it("clears the form once the entry has been removed, so Save can't bring its old rating and notes back", () => {
    const state: { data: typeof libraryItem | null } = { data: libraryItem };
    useLibraryItemMock.mockImplementation(() => ({
      data: state.data,
      isLoading: false,
      isError: false,
      save,
      remove: vi.fn(),
      isSaving: false,
      refetch,
    }));

    const view = renderLoaded();
    expect(screen.getByLabelText("Private notes")).toHaveValue("Great film");

    // useLibraryItem's remove() writes null into the query once it succeeds.
    state.data = null;
    view.rerender(<LibraryEditor media={media} />);

    expect(screen.getByLabelText("Private notes")).toHaveValue("");
    expect(selectedValue(screen.getByLabelText("Status"))).toBe(String("planned"));
    expect(screen.queryByText("favourite-director")).not.toBeInTheDocument();
    screen.getByRole("button", { name: /save/i }).click();
    expect(save).toHaveBeenCalledWith(
      expect.objectContaining({ status: "planned", userRating: null, notes: null, tags: [], rewatchCount: 0 })
    );
  });

  it("rounds a fractional rewatch count down to a whole number on save", () => {
    useLibraryItemMock.mockReturnValue({
      data: libraryItem,
      isLoading: false,
      isError: false,
      save,
      remove: vi.fn(),
      isSaving: false,
      refetch,
    });

    renderLoaded();
    fireEvent.change(screen.getByLabelText("Rewatches"), { target: { value: "2.5" } });
    screen.getByRole("button", { name: /save/i }).click();

    expect(save).toHaveBeenCalledWith(expect.objectContaining({ rewatchCount: 2 }));
  });

  it("renders the form with no Remove button for a title that isn't in the library yet", () => {
    useLibraryItemMock.mockReturnValue({
      data: undefined,
      isLoading: false,
      isError: false,
      save,
      remove: vi.fn(),
      isSaving: false,
      refetch,
    });

    renderLoaded();

    expect(screen.getByRole("button", { name: /save/i })).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Remove" })).not.toBeInTheDocument();
  });

  it("sends a null rating and null notes when the loaded entry has neither and they're left untouched", () => {
    useLibraryItemMock.mockReturnValue({
      data: { ...libraryItem, userRating: null, notes: null },
      isLoading: false,
      isError: false,
      save,
      remove: vi.fn(),
      isSaving: false,
      refetch,
    });

    renderLoaded();
    screen.getByRole("button", { name: /save/i }).click();

    expect(save).toHaveBeenCalledWith(expect.objectContaining({ userRating: null, notes: null }));
  });

  it("removes the entry from the library once removal is confirmed", async () => {
    const remove = vi.fn(() => Promise.resolve());
    useLibraryItemMock.mockReturnValue({
      data: libraryItem,
      isLoading: false,
      isError: false,
      save,
      remove,
      isSaving: false,
      refetch,
    });

    renderLoaded();
    screen.getByRole("button", { name: "Remove" }).click();

    // Scoped to the dialog: the page's own "Remove" trigger stays mounted
    // behind it and shares the exact same accessible name as the confirm
    // button now that confirmLabel is "library.remove", not "common.confirm".
    const dialog = await screen.findByRole("dialog");
    const dialogConfirm = within(dialog).getByRole("button", { name: "Remove" });
    expect(remove).not.toHaveBeenCalled();
    dialogConfirm.click();

    expect(remove).toHaveBeenCalled();
  });

  it("keeps the entry when removal is canceled", async () => {
    const remove = vi.fn();
    useLibraryItemMock.mockReturnValue({
      data: libraryItem,
      isLoading: false,
      isError: false,
      save,
      remove,
      isSaving: false,
      refetch,
    });

    renderLoaded();
    screen.getByRole("button", { name: "Remove" }).click();

    const dialogCancel = await screen.findByRole("button", { name: "Cancel" });
    dialogCancel.click();

    expect(remove).not.toHaveBeenCalled();
  });
});

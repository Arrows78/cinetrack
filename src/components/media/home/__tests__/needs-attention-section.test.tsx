import { beforeAll, describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import type { PropsWithChildren } from "react";
import i18n from "@/i18n";
import { NeedsAttentionSection } from "../needs-attention-section";
import type { StalledNudge } from "../select-stalled-series";
import type { Episode, LibraryItem, TrackedSeriesItem } from "@/types/media";

vi.mock("@tanstack/react-router", () => ({
  Link: ({ children, to, params }: PropsWithChildren<{ to: string; params?: Record<string, string> }>) => (
    <a href={to} data-params={params ? JSON.stringify(params) : undefined}>
      {children}
    </a>
  ),
}));

function makeSeries(overrides: Partial<TrackedSeriesItem> = {}): TrackedSeriesItem {
  return {
    id: "t1",
    profileId: null,
    seriesId: 1,
    title: "The Wire",
    posterPath: null,
    backdropPath: null,
    totalEpisodes: 10,
    watchedEpisodes: 3,
    status: null,
    createdAt: "2026-01-01T00:00:00.000Z",
    updatedAt: "2026-01-01T00:00:00.000Z",
    ...overrides,
  };
}

function makeLibraryItem(overrides: Partial<LibraryItem> = {}): LibraryItem {
  return {
    id: "l1",
    profileId: "default",
    mediaId: 7,
    mediaType: "movie",
    title: "Dune",
    posterPath: null,
    backdropPath: null,
    year: 2021,
    rating: 8,
    genres: [],
    status: "planned",
    favourite: false,
    userRating: null,
    notes: null,
    tags: [],
    startedAt: null,
    completedAt: null,
    rewatchCount: 0,
    createdAt: "2026-01-01T00:00:00.000Z",
    updatedAt: "2026-01-01T00:00:00.000Z",
    ...overrides,
  };
}

const noop = () => {};

function makeNudge(overrides: Partial<StalledNudge["entry"]> = {}, nextEpisode: Partial<Episode> = {}): StalledNudge {
  return {
    entry: {
      item: makeLibraryItem({ mediaType: "series", mediaId: 7, title: "Severance", status: "watching" }),
      daysIdle: 40,
      everWatched: true,
      ...overrides,
    },
    nextEpisode: { id: 900, seasonNumber: 2, episodeNumber: 5, title: "", overview: "", ...nextEpisode },
    remaining: 3,
  };
}

function renderSection(props: Partial<Parameters<typeof NeedsAttentionSection>[0]> = {}) {
  return render(
    <NeedsAttentionSection
      stalled={[]}
      backlog={[]}
      stale={[]}
      onSetStalledStatus={noop}
      isUpdatingStalled={false}
      {...props}
    />
  );
}

describe("NeedsAttentionSection", () => {
  beforeAll(async () => {
    await i18n.changeLanguage("en");
  });

  it("renders nothing when both backlog and stale are empty", () => {
    const { container } = renderSection();
    expect(container).toBeEmptyDOMElement();
  });

  it("renders a backlog row linking to the series, with the remaining-count badge", () => {
    const series = makeSeries({ seriesId: 5, title: "The Wire" });
    renderSection({ backlog: [{ series, remaining: 4 }] });

    expect(screen.getByRole("heading", { name: i18n.t("home.needsAttentionTitle") })).toBeInTheDocument();
    expect(screen.getByText("The Wire")).toBeInTheDocument();
    expect(screen.getByText(i18n.t("home.needsAttentionBacklogBadge", { count: 4 }))).toBeInTheDocument();

    const link = screen.getByRole("link");
    expect(link).toHaveAttribute("href", "/series/$seriesId");
    expect(link).toHaveAttribute("data-params", JSON.stringify({ seriesId: "5" }));
  });

  it("renders a stale-planned row linking to the right media route, with the days-ago badge", () => {
    const item = makeLibraryItem({ mediaType: "movie", mediaId: 9, title: "Dune" });
    renderSection({ stale: [{ item, daysSinceUpdate: 45 }] });

    expect(screen.getByText("Dune")).toBeInTheDocument();
    expect(screen.getByText(i18n.t("home.needsAttentionStaleBadge", { days: 45 }))).toBeInTheDocument();

    const link = screen.getByRole("link");
    expect(link).toHaveAttribute("href", "/movies/$movieId");
    expect(link).toHaveAttribute("data-params", JSON.stringify({ movieId: "9" }));
  });

  it("renders nothing when only stalled is empty alongside empty backlog and stale", () => {
    const { container } = renderSection({ stalled: [] });
    expect(container).toBeEmptyDOMElement();
  });

  it("renders a stalled series with how long it has been quiet, what is waiting, and resume / pause / drop", () => {
    renderSection({ stalled: [makeNudge()] });

    expect(screen.getByText("Severance")).toBeInTheDocument();
    expect(screen.getByText(i18n.t("home.needsAttentionStalledBadge", { days: 40 }))).toBeInTheDocument();
    expect(screen.getByText(i18n.t("home.needsAttentionStalledWaiting", { count: 3 }))).toBeInTheDocument();
    const resume = screen.getByRole("link", { name: "Resume S2E5" });
    expect(resume).toHaveAttribute("href", "/series/$seriesId/season/$seasonNumber/episode/$episodeNumber");
    expect(resume).toHaveAttribute(
      "data-params",
      JSON.stringify({ seriesId: "7", seasonNumber: "2", episodeNumber: "5" })
    );
    expect(screen.getByRole("link", { name: /Severance/ })).toHaveAttribute("href", "/series/$seriesId");
    expect(screen.getByRole("button", { name: "Pause Severance" })).toBeEnabled();
    expect(screen.getByRole("button", { name: "Drop Severance" })).toBeEnabled();
  });

  it("says when nothing was ever watched, counting from the start", () => {
    renderSection({ stalled: [makeNudge({ everWatched: false, daysIdle: 33 })] });

    expect(screen.getByText(i18n.t("home.needsAttentionStalledNeverBadge", { days: 33 }))).toBeInTheDocument();
  });

  it("pauses or drops the series with one click, naming the item", () => {
    const onSetStalledStatus = vi.fn();
    const nudge = makeNudge();
    renderSection({ stalled: [nudge], onSetStalledStatus });

    fireEvent.click(screen.getByRole("button", { name: "Pause Severance" }));
    expect(onSetStalledStatus).toHaveBeenLastCalledWith(nudge.entry.item, "paused");

    fireEvent.click(screen.getByRole("button", { name: "Drop Severance" }));
    expect(onSetStalledStatus).toHaveBeenLastCalledWith(nudge.entry.item, "dropped");
    expect(onSetStalledStatus).toHaveBeenCalledTimes(2);
  });

  it("disables pause and drop while a status move is saving, but keeps resume available", () => {
    renderSection({ stalled: [makeNudge()], isUpdatingStalled: true });

    expect(screen.getByRole("button", { name: "Pause Severance" })).toBeDisabled();
    expect(screen.getByRole("button", { name: "Drop Severance" })).toBeDisabled();
    expect(screen.getByRole("link", { name: "Resume S2E5" })).toBeInTheDocument();
  });

  it("lists stalled series ahead of backlog and stale rows", () => {
    const series = makeSeries({ seriesId: 5, title: "The Wire" });
    const item = makeLibraryItem({ mediaType: "movie", mediaId: 9, title: "Dune" });
    renderSection({
      stalled: [makeNudge()],
      backlog: [{ series, remaining: 4 }],
      stale: [{ item, daysSinceUpdate: 45 }],
    });

    const titles = screen.getAllByText(/^(Severance|The Wire|Dune)$/).map((node) => node.textContent);
    expect(titles).toEqual(["Severance", "The Wire", "Dune"]);
  });

  it("folds a row away instead of removing it at once when it leaves the list, and keeps the others", async () => {
    const second = makeNudge({}, {});
    second.entry = { ...second.entry, item: { ...second.entry.item, mediaId: 8, title: "Dark" } };
    const { rerender } = renderSection({ stalled: [makeNudge(), second] });
    expect(screen.getByText("Dark")).toBeInTheDocument();

    rerender(
      <NeedsAttentionSection
        stalled={[makeNudge()]}
        backlog={[]}
        stale={[]}
        onSetStalledStatus={noop}
        isUpdatingStalled={false}
      />
    );

    expect(screen.getByText("Severance")).toBeInTheDocument();
    await waitFor(() => expect(screen.queryByText("Dark")).not.toBeInTheDocument());
  });
});

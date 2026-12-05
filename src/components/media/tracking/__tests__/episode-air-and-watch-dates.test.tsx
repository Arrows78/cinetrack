import { beforeAll, describe, expect, it } from "vitest";
import { render, screen } from "@testing-library/react";

import i18n from "@/i18n";
import { EpisodeAirAndWatchDates } from "../episode-air-and-watch-dates";

describe("EpisodeAirAndWatchDates", () => {
  beforeAll(async () => {
    await i18n.changeLanguage("en");
  });

  it("shows only the air date while the episode is unwatched", () => {
    render(<EpisodeAirAndWatchDates episode={{ airDate: "2026-03-12", watched: false }} />);
    expect(screen.getByText("12 Mar 2026")).toBeInTheDocument();
  });

  it("shows the air date alone for a watched episode with no recorded watch date", () => {
    render(<EpisodeAirAndWatchDates episode={{ airDate: "2026-03-12", watched: true, watchedAt: null }} />);
    expect(screen.getByText("12 Mar 2026")).toBeInTheDocument();
  });

  it("shows the catch-up gap for a watched episode", () => {
    render(
      <EpisodeAirAndWatchDates
        episode={{ airDate: "2026-03-12", watched: true, watchedAt: "2026-03-26T12:00:00.000Z" }}
      />
    );
    expect(screen.getByText("Aired 12 Mar 2026 · Watched 26 Mar 2026 · 14 days later")).toBeInTheDocument();
  });

  it("uses the singular for a one-day gap", () => {
    render(
      <EpisodeAirAndWatchDates
        episode={{ airDate: "2026-03-12", watched: true, watchedAt: "2026-03-13T12:00:00.000Z" }}
      />
    );
    expect(screen.getByText(/· 1 day later$/)).toBeInTheDocument();
  });

  it("says same day when watched the day it aired", () => {
    render(
      <EpisodeAirAndWatchDates
        episode={{ airDate: "2026-03-12", watched: true, watchedAt: "2026-03-12T12:00:00.000Z" }}
      />
    );
    expect(screen.getByText("Aired 12 Mar 2026 · Watched 12 Mar 2026 · Same day")).toBeInTheDocument();
  });

  it("omits the gap when the watch predates the air date", () => {
    render(
      <EpisodeAirAndWatchDates
        episode={{ airDate: "2026-03-12", watched: true, watchedAt: "2026-03-01T12:00:00.000Z" }}
      />
    );
    expect(screen.getByText("Aired 12 Mar 2026 · Watched 01 Mar 2026")).toBeInTheDocument();
  });

  it("omits the aired part and the gap when the air date is unknown", () => {
    render(
      <EpisodeAirAndWatchDates episode={{ airDate: null, watched: true, watchedAt: "2026-03-26T12:00:00.000Z" }} />
    );
    expect(screen.getByText("Watched 26 Mar 2026")).toBeInTheDocument();
  });
});

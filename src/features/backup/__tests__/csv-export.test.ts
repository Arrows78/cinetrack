import { beforeEach, describe, expect, it, vi } from "vitest";
import type { PortableData } from "../portable-data-common";

const exportMock = vi.hoisted(() => vi.fn());
vi.mock("@/features/backup/portable-data", () => ({ portableData: { export: exportMock } }));

import { buildCsv, csvExport, csvFileName, toCsv, CSV_DATASETS } from "../csv-export";
import { emptyData } from "../portable-data-common";

const BOM = String.fromCharCode(0xfeff);
const lines = (csv: string) => csv.replace(BOM, "").split("\r\n").slice(0, -1);

function data(overrides: Partial<PortableData> = {}): PortableData {
  return {
    ...emptyData(),
    profiles: [{ id: "p1", name: "Alice" }],
    ...overrides,
  } as PortableData;
}

const libraryItem = (overrides: Record<string, unknown> = {}) => ({
  profileId: "p1",
  mediaId: 603,
  mediaType: "movie",
  title: "The Matrix",
  year: 1999,
  rating: 8.2,
  createdAt: "2026-01-01T00:00:00.000Z",
  genres: ["Action", "Science Fiction"],
  status: "completed",
  favourite: true,
  userRating: 9,
  notes: null,
  tags: ["classic", "rewatch"],
  startedAt: null,
  completedAt: "2026-01-02T00:00:00.000Z",
  rewatchCount: 1,
  updatedAt: "2026-01-03T00:00:00.000Z",
  ...overrides,
});

describe("toCsv", () => {
  it("starts with a byte order mark, ends every line with CRLF, and leaves plain cells bare", () => {
    expect(toCsv(["a", "b"], [["x", 1]])).toBe(`${BOM}a,b\r\nx,1\r\n`);
  });

  it("quotes cells with commas, quotes or line breaks, doubling the quotes", () => {
    expect(lines(toCsv(["a"], [['say "hi", ok'], ["two\nlines"]]))).toEqual(["a", '"say ""hi"", ok"', '"two\nlines"']);
  });

  it("writes empty, boolean and numeric cells without quoting, and drops non-finite numbers", () => {
    expect(lines(toCsv(["a", "b", "c", "d", "e"], [[null, undefined, true, 7.5, Number.NaN]]))[1]).toBe(",,true,7.5,");
  });

  it("neutralises text a spreadsheet would run as a formula, but not real negative numbers", () => {
    const row = ["=SUM(A1)", "+1", "-1", "@cmd", "\tx", -3];
    expect(lines(toCsv(["a", "b", "c", "d", "e", "f"], [row]))[1]).toBe("'=SUM(A1),'+1,'-1,'@cmd,'\tx,-3");
  });
});

describe("buildCsv", () => {
  it("exports the library with the profile's name, joined genres and tags, and typed flags", () => {
    const csv = buildCsv("library", data({ library: [libraryItem()] as never }));

    expect(lines(csv)).toEqual([
      "profile,type,tmdb_id,title,year,status,favourite,my_rating,tmdb_rating,genres,tags,notes,started_at,completed_at,rewatch_count,added_at,updated_at",
      "Alice,movie,603,The Matrix,1999,completed,true,9,8.2,Action; Science Fiction,classic; rewatch,,,2026-01-02T00:00:00.000Z,1,2026-01-01T00:00:00.000Z,2026-01-03T00:00:00.000Z",
    ]);
  });

  it("falls back to the profile id when a profile has no name, or is unknown", () => {
    const csv = buildCsv(
      "library",
      data({
        profiles: [{ id: "p1", name: null }] as never,
        library: [libraryItem(), libraryItem({ profileId: "ghost", mediaId: 2 })] as never,
      })
    );

    expect(lines(csv)[1]?.startsWith("p1,")).toBe(true);
    expect(lines(csv)[2]?.startsWith("ghost,")).toBe(true);
  });

  it("exports the viewing history oldest first, ties in the order they were logged", () => {
    const event = (id: string, watchedAt: string, insertSeq: number) => ({
      id,
      profileId: "p1",
      mediaId: 1,
      mediaType: "series",
      title: id,
      eventType: "watched",
      watchedAt,
      durationMinutes: 45,
      episodeId: 10,
      seasonNumber: 1,
      episodeNumber: 2,
      note: "great, really",
      insertSeq,
    });
    const csv = buildCsv(
      "history",
      data({
        viewingEvents: [
          event("late", "2026-03-02T00:00:00.000Z", 1),
          event("tie-second", "2026-03-01T00:00:00.000Z", 5),
          event("tie-first", "2026-03-01T00:00:00.000Z", 2),
        ] as never,
      })
    );

    expect(
      lines(csv)
        .slice(1)
        .map((line) => line.split(",")[5])
    ).toEqual(["tie-first", "tie-second", "late"]);
    expect(lines(csv)[0]).toBe("profile,watched_at,event,type,tmdb_id,title,season,episode,duration_minutes,note");
    expect(lines(csv)[1]).toContain('"great, really"');
  });

  it("exports episodes with their series' title, in series, season, episode order", () => {
    const episode = (seasonNumber: number, episodeNumber: number, extra: Record<string, unknown> = {}) => ({
      id: `e${seasonNumber}${episodeNumber}`,
      profileId: "p1",
      seriesId: 7,
      episodeId: seasonNumber * 100 + episodeNumber,
      seasonNumber,
      episodeNumber,
      watched: true,
      watchedAt: "2026-02-01T00:00:00.000Z",
      createdAt: "",
      updatedAt: "",
      ...extra,
    });
    const csv = buildCsv(
      "episodes",
      data({
        trackedSeries: [{ id: "t", profileId: "p1", seriesId: 7, title: "Severance" }] as never,
        episodeProgress: [episode(2, 1), episode(1, 2, { rating: 4, watched: false, watchedAt: null })] as never,
      })
    );

    expect(lines(csv)).toEqual([
      "profile,series_tmdb_id,series,season,episode,episode_tmdb_id,watched,watched_at,rating",
      "Alice,7,Severance,1,2,102,false,,4",
      "Alice,7,Severance,2,1,201,true,2026-02-01T00:00:00.000Z,",
    ]);
  });

  it("names a series from the library when it is not tracked, and leaves it empty when unknown", () => {
    const episode = (seriesId: number) => ({
      id: String(seriesId),
      profileId: "p1",
      seriesId,
      episodeId: 1,
      seasonNumber: 1,
      episodeNumber: 1,
      watched: true,
      createdAt: "",
      updatedAt: "",
    });
    const csv = buildCsv(
      "episodes",
      data({
        library: [libraryItem({ mediaType: "series", mediaId: 7, title: "Dark" })] as never,
        episodeProgress: [episode(7), episode(8)] as never,
      })
    );

    expect(lines(csv)[1]).toContain("Alice,7,Dark,");
    expect(lines(csv)[2]).toContain("Alice,8,,");
  });

  it("exports title and episode ratings as separate rows, each with its scale", () => {
    const csv = buildCsv(
      "ratings",
      data({
        library: [libraryItem(), libraryItem({ mediaId: 2, title: "Unrated", userRating: null })] as never,
        trackedSeries: [{ id: "t", profileId: "p1", seriesId: 7, title: "Severance" }] as never,
        episodeProgress: [
          {
            id: "e",
            profileId: "p1",
            seriesId: 7,
            episodeId: 1,
            seasonNumber: 1,
            episodeNumber: 3,
            watched: true,
            createdAt: "",
            updatedAt: "",
            rating: 5,
          },
          {
            id: "f",
            profileId: "p1",
            seriesId: 7,
            episodeId: 2,
            seasonNumber: 1,
            episodeNumber: 4,
            watched: true,
            createdAt: "",
            updatedAt: "",
          },
        ] as never,
      })
    );

    expect(lines(csv)).toEqual([
      "profile,kind,type,tmdb_id,title,season,episode,rating,scale",
      "Alice,title,movie,603,The Matrix,,,9,1-10",
      "Alice,episode,series,7,Severance,1,3,5,1-5",
    ]);
  });

  it("exports list items by position, and keeps an empty list as a row of its own", () => {
    const csv = buildCsv(
      "lists",
      data({
        customLists: [
          { id: "l1", profileId: "p1", name: "Weekend", description: "cosy ones", createdAt: "", updatedAt: "" },
          { id: "l2", profileId: "p1", name: "Empty", description: null, createdAt: "", updatedAt: "" },
        ] as never,
        customListItems: [
          {
            id: "i2",
            listId: "l1",
            mediaId: 2,
            mediaType: "movie",
            title: "Second",
            position: 1,
            addedAt: "b",
            updatedAt: "",
          },
          {
            id: "i1",
            listId: "l1",
            mediaId: 1,
            mediaType: "movie",
            title: "First",
            position: 0,
            addedAt: "a",
            updatedAt: "",
          },
        ] as never,
      })
    );

    expect(lines(csv)).toEqual([
      "profile,list,description,position,type,tmdb_id,title,added_at",
      "Alice,Weekend,cosy ones,0,movie,1,First,a",
      "Alice,Weekend,cosy ones,1,movie,2,Second,b",
      "Alice,Empty,,,,,,",
    ]);
  });

  it("gives every dataset a header row even when there is nothing to export", () => {
    for (const dataset of CSV_DATASETS) {
      const csv = lines(buildCsv(dataset, data()));
      expect(csv).toHaveLength(1);
      expect(csv[0]).toMatch(/^profile,/);
    }
  });
});

describe("csvFileName", () => {
  it("is timestamped without colons or dots", () => {
    expect(csvFileName("history", "2026-06-15T10:00:00.123Z")).toBe("cinetrack-history-2026-06-15T10-00-00-123Z.csv");
  });
});

describe("csvExport.export", () => {
  beforeEach(() => {
    exportMock.mockReset();
  });

  it("renders one dataset from the same export the JSON backup reads", async () => {
    exportMock.mockResolvedValue({
      exportedAt: "2026-06-15T10:00:00.123Z",
      data: data({ library: [libraryItem()] as never }),
    });

    const { filename, contents } = await csvExport.export("library");

    expect(filename).toBe("cinetrack-library-2026-06-15T10-00-00-123Z.csv");
    expect(lines(contents)).toHaveLength(2);
  });

  it("lets a failed read reach the caller", async () => {
    exportMock.mockRejectedValue(new Error("ipc down"));

    await expect(csvExport.export("library")).rejects.toThrow("ipc down");
  });
});

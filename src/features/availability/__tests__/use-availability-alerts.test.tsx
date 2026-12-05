import { beforeEach, describe, expect, it, vi } from "vitest";
import { act, renderHook, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import type { PropsWithChildren } from "react";
import { DEFAULT_PROFILE_ID } from "@/shared/constants/profile";
import { queryKeys } from "@/shared/constants/query-keys";
import type { AvailabilityAlert, AvailabilitySnapshot, MediaSummary } from "@/types/media";

const media: MediaSummary = {
  id: 7,
  mediaType: "movie",
  title: "Test Movie",
  overview: "",
  genres: [],
  cast: [],
};

const alert: AvailabilityAlert = {
  id: "alert-1",
  profileId: DEFAULT_PROFILE_ID,
  mediaId: media.id,
  mediaType: media.mediaType,
  title: media.title,
  region: "FR",
  providerIds: [8],
  enabled: true,
  createdAt: "2026-01-01T00:00:00.000Z",
};

const listAlertsMock = vi.fn(async (): Promise<AvailabilityAlert[]> => [alert]);
const getAlertMock = vi.fn<(mediaId: number, mediaType: string) => Promise<AvailabilityAlert | null>>(async () => null);
const setAlertMock = vi.fn<
  (media: MediaSummary, region: string, providerIds: number[], enabled: boolean) => Promise<AvailabilityAlert | null>
>(async () => alert);
const removeMock = vi.fn<(id: string) => Promise<undefined>>(async () => undefined);
const snapshot: AvailabilitySnapshot = {
  mediaId: 1,
  mediaType: "movie",
  region: "FR",
  providerIds: [8],
  checkedAt: "2026-01-01T00:00:00.000Z",
};
const listSnapshotsMock = vi.fn(async (): Promise<AvailabilitySnapshot[]> => [snapshot]);
// useActiveProfileId() (see use-preferences.ts) resolves to this via
// preferencesRepository.getPreferences() — fixed to "default" so every key
// assertion below is deterministic regardless of when it resolves (it
// matches useActiveProfileId's own pre-resolution fallback too).
const getPreferencesMock = vi.fn(async () => ({ activeProfileId: DEFAULT_PROFILE_ID }) as never);

vi.mock("@/features/availability/availability-repository", () => ({
  availabilityRepository: {
    listAlerts: () => listAlertsMock(),
    getAlert: (mediaId: number, mediaType: string) => getAlertMock(mediaId, mediaType),
    setAlert: (mediaArg: MediaSummary, region: string, providerIds: number[], enabled: boolean) =>
      setAlertMock(mediaArg, region, providerIds, enabled),
    remove: (id: string) => removeMock(id),
    removeMany: (ids: string[]) => Promise.all(ids.map((id) => removeMock(id))),
    listSnapshots: () => listSnapshotsMock(),
  },
}));

const forgetBaselineMock = vi.fn<(id: string) => void>();
const seedBaselineMock = vi.fn<(alert: unknown) => Promise<boolean>>(async () => true);
vi.mock("@/features/availability/availability-monitor", () => ({
  availabilityMonitor: {
    seedBaseline: (alertArg: unknown) => seedBaselineMock(alertArg),
    forgetBaseline: (id: string) => forgetBaselineMock(id),
  },
}));

vi.mock("@/features/preferences/preferences-repository", () => ({
  preferencesRepository: { getPreferences: getPreferencesMock },
}));

function createWrapper() {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return {
    client,
    Wrapper: function Wrapper({ children }: PropsWithChildren) {
      return <QueryClientProvider client={client}>{children}</QueryClientProvider>;
    },
  };
}

beforeEach(() => {
  listAlertsMock.mockClear().mockResolvedValue([alert]);
  getAlertMock.mockClear().mockResolvedValue(null);
  setAlertMock.mockClear().mockResolvedValue(alert);
  removeMock.mockClear().mockResolvedValue(undefined);
  listSnapshotsMock.mockClear().mockResolvedValue([snapshot]);
  getPreferencesMock.mockClear();
  forgetBaselineMock.mockClear();
});

describe("useAvailabilityAlerts", () => {
  it("loads the alert list for the active profile", async () => {
    const { useAvailabilityAlerts } = await import("../use-availability-alerts");
    const { Wrapper } = createWrapper();
    const { result } = renderHook(() => useAvailabilityAlerts(), { wrapper: Wrapper });

    await waitFor(() => expect(result.current.isLoading).toBe(false));

    expect(result.current.data).toEqual([alert]);
    expect(listAlertsMock).toHaveBeenCalledTimes(1);
  });

  it("removing an alert invalidates the alert list and tracking queries", async () => {
    const { useAvailabilityAlerts } = await import("../use-availability-alerts");
    const { client, Wrapper } = createWrapper();
    const invalidateSpy = vi.spyOn(client, "invalidateQueries");
    const { result } = renderHook(() => useAvailabilityAlerts(), { wrapper: Wrapper });
    await waitFor(() => expect(result.current.isLoading).toBe(false));

    await act(async () => {
      await result.current.remove(alert.id);
    });

    expect(removeMock).toHaveBeenCalledWith(alert.id);
    const invalidatedKeys = invalidateSpy.mock.calls.map((call) => call[0]?.queryKey);
    expect(invalidatedKeys).toContainEqual(queryKeys.local.availabilityAlerts(DEFAULT_PROFILE_ID));
    expect(invalidatedKeys).toContainEqual(queryKeys.local.tracking(DEFAULT_PROFILE_ID));
  });
});

describe("baseline cleanup", () => {
  it("forgets the baseline of a removed alert", async () => {
    const { useAvailabilityAlerts } = await import("../use-availability-alerts");
    const { Wrapper } = createWrapper();
    const { result } = renderHook(() => useAvailabilityAlerts(), { wrapper: Wrapper });
    await waitFor(() => expect(result.current.isLoading).toBe(false));

    await act(async () => {
      await result.current.remove(alert.id);
    });

    expect(forgetBaselineMock).toHaveBeenCalledWith(alert.id);
  });

  it("forgets the baseline of every alert removed in bulk, only once they are removed", async () => {
    const { useAvailabilityAlerts } = await import("../use-availability-alerts");
    const { Wrapper } = createWrapper();
    const { result } = renderHook(() => useAvailabilityAlerts(), { wrapper: Wrapper });
    await waitFor(() => expect(result.current.isLoading).toBe(false));

    removeMock.mockRejectedValueOnce(new Error("boom"));
    await act(async () => {
      await result.current.removeMany(["a", "b"]).catch(() => undefined);
    });
    expect(forgetBaselineMock).not.toHaveBeenCalled();

    await act(async () => {
      await result.current.removeMany(["a", "b"]);
    });
    expect(forgetBaselineMock.mock.calls.map((call) => call[0])).toEqual(["a", "b"]);
  });

  it("forgets the baseline when a toggle switches the alert off, not when it creates one", async () => {
    const { useAvailabilityAlert } = await import("../use-availability-alerts");
    const { Wrapper } = createWrapper();
    getAlertMock.mockResolvedValue(alert);
    const { result } = renderHook(() => useAvailabilityAlert(media, "FR", [8]), { wrapper: Wrapper });
    await waitFor(() => expect(result.current.data).toEqual(alert));

    await act(async () => {
      await result.current.toggle();
    });
    expect(forgetBaselineMock).not.toHaveBeenCalled();
    // An alert exists, so the wanted state is "off".
    expect(setAlertMock).toHaveBeenLastCalledWith(media, "FR", [8], false);

    setAlertMock.mockResolvedValue(null);
    await act(async () => {
      await result.current.toggle();
    });
    expect(forgetBaselineMock).toHaveBeenCalledWith(alert.id);
  });
});

describe("useAvailabilityAlert", () => {
  it("is disabled when options.enabled is false", async () => {
    const { useAvailabilityAlert } = await import("../use-availability-alerts");
    const { Wrapper } = createWrapper();
    const { result } = renderHook(() => useAvailabilityAlert(media, "FR", [8], { enabled: false }), {
      wrapper: Wrapper,
    });

    expect(result.current.fetchStatus).toBe("idle");
    expect(getAlertMock).not.toHaveBeenCalled();
  });

  it("loads the per-media alert when enabled (default)", async () => {
    const { useAvailabilityAlert } = await import("../use-availability-alerts");
    const { Wrapper } = createWrapper();
    const { result } = renderHook(() => useAvailabilityAlert(media, "FR", [8]), { wrapper: Wrapper });

    await waitFor(() => expect(result.current.isLoading).toBe(false));
    expect(getAlertMock).toHaveBeenCalledWith(media.id, media.mediaType);
  });

  it("toggling sets the per-media cache entry and invalidates the list and tracking queries", async () => {
    const { useAvailabilityAlert } = await import("../use-availability-alerts");
    const { client, Wrapper } = createWrapper();
    const setQueryDataSpy = vi.spyOn(client, "setQueryData");
    const invalidateSpy = vi.spyOn(client, "invalidateQueries");
    const { result } = renderHook(() => useAvailabilityAlert(media, "FR", [8]), { wrapper: Wrapper });
    await waitFor(() => expect(result.current.isLoading).toBe(false));

    await act(async () => {
      await result.current.toggle();
    });

    // No alert yet: the wanted state is "on" — not a blind flip.
    expect(setAlertMock).toHaveBeenCalledWith(media, "FR", [8], true);

    const perMediaKey = [...queryKeys.local.availabilityAlerts(DEFAULT_PROFILE_ID), media.mediaType, media.id];
    expect(setQueryDataSpy).toHaveBeenCalledWith(perMediaKey, alert);

    const invalidatedKeys = invalidateSpy.mock.calls.map((call) => call[0]?.queryKey);
    expect(invalidatedKeys).toContainEqual(queryKeys.local.availabilityAlerts(DEFAULT_PROFILE_ID));
    expect(invalidatedKeys).toContainEqual(queryKeys.local.tracking(DEFAULT_PROFILE_ID));
  });

  it("saving the editor switches the alert on with the chosen providers, creating or updating it", async () => {
    const { useAvailabilityAlert } = await import("../use-availability-alerts");
    const { client, Wrapper } = createWrapper();
    const setQueryDataSpy = vi.spyOn(client, "setQueryData");
    getAlertMock.mockResolvedValue(alert);
    const { result } = renderHook(() => useAvailabilityAlert(media, "FR", []), { wrapper: Wrapper });
    await waitFor(() => expect(result.current.data).toEqual(alert));

    await act(async () => {
      await result.current.save([337, 119]);
    });

    // An alert already exists, and saving still asks for "on" — never a flip.
    expect(setAlertMock).toHaveBeenLastCalledWith(media, "FR", [337, 119], true);
    const perMediaKey = [...queryKeys.local.availabilityAlerts(DEFAULT_PROFILE_ID), media.mediaType, media.id];
    expect(setQueryDataSpy).toHaveBeenCalledWith(perMediaKey, alert);
    expect(seedBaselineMock).toHaveBeenCalledWith(alert);
  });

  it("seeds the baseline snapshot when the toggle creates an alert, not when it removes one", async () => {
    const { useAvailabilityAlert } = await import("../use-availability-alerts");
    const { client, Wrapper } = createWrapper();
    const invalidateSpy = vi.spyOn(client, "invalidateQueries");
    const { result } = renderHook(() => useAvailabilityAlert(media, "FR", [8]), { wrapper: Wrapper });
    await waitFor(() => expect(result.current.isLoading).toBe(false));

    await act(async () => {
      await result.current.toggle();
    });
    expect(seedBaselineMock).toHaveBeenCalledWith(alert);
    await waitFor(() =>
      expect(invalidateSpy.mock.calls.map((call) => call[0]?.queryKey)).toContainEqual(
        queryKeys.local.availabilitySnapshots
      )
    );

    seedBaselineMock.mockClear();
    setAlertMock.mockResolvedValue(null);
    await act(async () => {
      await result.current.toggle();
    });
    expect(seedBaselineMock).not.toHaveBeenCalled();
  });
});

// A snapshot for the same media the `alert` fixture watches — the shared
// top-level `snapshot` fixture deliberately references a different,
// unrelated media item (mediaId 1) for the useAvailabilitySnapshots suite
// below, so the join tests here need their own matching one.
const matchingSnapshot: AvailabilitySnapshot = {
  mediaId: alert.mediaId,
  mediaType: alert.mediaType,
  region: alert.region,
  providerIds: [8],
  checkedAt: "2026-01-01T00:00:00.000Z",
};

describe("computeAlertStatuses", () => {
  it.each([false, true])("matches the alert's country regardless of snapshot order (reversed: %s)", async (reverse) => {
    const { computeAlertStatuses } = await import("../use-availability-alerts");
    const snapshots = [
      { ...matchingSnapshot, providerIds: [] },
      { ...matchingSnapshot, region: "US" },
    ];
    const groups = computeAlertStatuses([alert], reverse ? snapshots.reverse() : snapshots);
    expect(groups.availableNow).toEqual([]);
    expect(groups.pending.map((item) => item.alert.id)).toEqual([alert.id]);
  });

  it("puts an enabled alert with a matching provider in the snapshot into availableNow", async () => {
    const { computeAlertStatuses } = await import("../use-availability-alerts");
    const groups = computeAlertStatuses([alert], [matchingSnapshot]);

    expect(groups.availableNow).toEqual([{ alert, matchedProviderIds: [8], available: true }]);
    expect(groups.pending).toEqual([]);
  });

  it("puts an enabled alert with no matching snapshot provider into pending", async () => {
    const { computeAlertStatuses } = await import("../use-availability-alerts");
    const otherSnapshot: AvailabilitySnapshot = { ...matchingSnapshot, providerIds: [337] };
    const groups = computeAlertStatuses([alert], [otherSnapshot]);

    expect(groups.pending).toEqual([{ alert, matchedProviderIds: [], available: false }]);
    expect(groups.availableNow).toEqual([]);
  });

  it("puts an enabled alert with no snapshot at all into pending", async () => {
    const { computeAlertStatuses } = await import("../use-availability-alerts");
    const groups = computeAlertStatuses([alert], []);

    expect(groups.pending).toEqual([{ alert, matchedProviderIds: [], available: false }]);
  });

  it("ignores disabled alerts entirely", async () => {
    const { computeAlertStatuses } = await import("../use-availability-alerts");
    const groups = computeAlertStatuses([{ ...alert, enabled: false }], [matchingSnapshot]);

    expect(groups).toEqual({ availableNow: [], pending: [] });
  });

  it("falls back to matching any provider when the alert has none selected and no preference is known either", async () => {
    const { computeAlertStatuses } = await import("../use-availability-alerts");
    const noProviderAlert = { ...alert, providerIds: [] };
    const groups = computeAlertStatuses([noProviderAlert], [matchingSnapshot]);

    expect(groups.availableNow).toEqual([{ alert: noProviderAlert, matchedProviderIds: [8], available: true }]);
  });

  it("restricts an alert with no provider selection to the profile's preferred providers instead of any", async () => {
    const { computeAlertStatuses } = await import("../use-availability-alerts");
    const noProviderAlert = { ...alert, providerIds: [] };
    // matchingSnapshot is on provider 8, but the profile only prefers 337
    // (e.g. Disney+) — that's not a match this alert should have surfaced.
    const groups = computeAlertStatuses([noProviderAlert], [matchingSnapshot], [337]);

    expect(groups.pending).toEqual([{ alert: noProviderAlert, matchedProviderIds: [], available: false }]);
    expect(groups.availableNow).toEqual([]);
  });
});

describe("useAvailabilityStatus", () => {
  it("joins alerts and snapshots into availableNow/pending groups", async () => {
    listSnapshotsMock.mockResolvedValueOnce([matchingSnapshot]);

    const { useAvailabilityStatus } = await import("../use-availability-alerts");
    const { Wrapper } = createWrapper();
    const { result } = renderHook(() => useAvailabilityStatus(), { wrapper: Wrapper });

    await waitFor(() => expect(result.current.isLoading).toBe(false));

    expect(result.current.isError).toBe(false);
    expect(result.current.availableNow).toEqual([{ alert, matchedProviderIds: [8], available: true }]);
    expect(result.current.pending).toEqual([]);
  });

  it("reports an aggregate isError when either underlying query fails", async () => {
    listSnapshotsMock.mockRejectedValueOnce(new Error("boom"));

    const { useAvailabilityStatus } = await import("../use-availability-alerts");
    const { Wrapper } = createWrapper();
    const { result } = renderHook(() => useAvailabilityStatus(), { wrapper: Wrapper });

    await waitFor(() => expect(result.current.isError).toBe(true));
  });
});

describe("useAvailabilitySnapshots", () => {
  it("loads every cached snapshot under the shared, non-profile-scoped query key", async () => {
    const { useAvailabilitySnapshots } = await import("../use-availability-alerts");
    const { Wrapper } = createWrapper();
    const { result } = renderHook(() => useAvailabilitySnapshots(), { wrapper: Wrapper });

    await waitFor(() => expect(result.current.isLoading).toBe(false));
    expect(result.current.data).toEqual([snapshot]);
    expect(listSnapshotsMock).toHaveBeenCalledTimes(1);
  });
});

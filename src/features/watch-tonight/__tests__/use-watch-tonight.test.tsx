import { beforeEach, describe, expect, it, vi } from "vitest";
import { renderHook, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import type { PropsWithChildren } from "react";

const pickMock = vi.fn();
vi.mock("@/features/watch-tonight/watch-tonight-service", () => ({
  watchTonightService: { pick: (...args: unknown[]) => pickMock(...args) },
}));

const preferencesHolder = vi.hoisted(() => ({ preferredProviderIds: [] as number[] }));
vi.mock("@/features/preferences/use-preferences", () => ({
  useActiveProfileId: () => "profile-1",
  usePreferences: () => ({ data: { preferredProviderIds: preferencesHolder.preferredProviderIds } }),
}));

function createWrapper() {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return function Wrapper({ children }: PropsWithChildren) {
    return <QueryClientProvider client={client}>{children}</QueryClientProvider>;
  };
}

beforeEach(() => {
  pickMock.mockReset().mockResolvedValue({ movies: [], series: [] });
  preferencesHolder.preferredProviderIds = [];
});

describe("useWatchTonightPicks", () => {
  it("calls watchTonightService.pick with the given filters", async () => {
    const { useWatchTonightPicks } = await import("../use-watch-tonight");
    const { result } = renderHook(() => useWatchTonightPicks({ maxRuntime: 90 }), { wrapper: createWrapper() });

    await waitFor(() => expect(result.current.isSuccess).toBe(true));
    expect(pickMock).toHaveBeenCalledWith({ maxRuntime: 90 }, { preferredProviderIds: [] });
  });

  it("re-fetches when only the seed changes, even with identical filters", async () => {
    const { useWatchTonightPicks } = await import("../use-watch-tonight");
    const { result, rerender } = renderHook(({ seed }) => useWatchTonightPicks({}, seed), {
      wrapper: createWrapper(),
      initialProps: { seed: 0 },
    });

    await waitFor(() => expect(result.current.isSuccess).toBe(true));
    expect(pickMock).toHaveBeenCalledTimes(1);

    rerender({ seed: 1 });
    await waitFor(() => expect(pickMock).toHaveBeenCalledTimes(2));
  });

  it("re-fetches when only originCountry changes, with an otherwise identical filter set", async () => {
    const { useWatchTonightPicks } = await import("../use-watch-tonight");
    const { rerender } = renderHook(({ originCountry }) => useWatchTonightPicks({ originCountry }), {
      wrapper: createWrapper(),
      initialProps: { originCountry: undefined as string | undefined },
    });

    await waitFor(() => expect(pickMock).toHaveBeenCalledTimes(1));

    rerender({ originCountry: "KR" });
    await waitFor(() => expect(pickMock).toHaveBeenCalledTimes(2));
  });

  it("does not re-fetch when filters and seed are both unchanged across a re-render", async () => {
    const { useWatchTonightPicks } = await import("../use-watch-tonight");
    const { rerender } = renderHook(() => useWatchTonightPicks({ maxRuntime: 90 }, 0), { wrapper: createWrapper() });

    await waitFor(() => expect(pickMock).toHaveBeenCalledTimes(1));
    rerender();

    expect(pickMock).toHaveBeenCalledTimes(1);
  });

  it("hands the profile's own services to the service, to explain the picks", async () => {
    preferencesHolder.preferredProviderIds = [8, 337];
    const { useWatchTonightPicks } = await import("../use-watch-tonight");
    const { result } = renderHook(() => useWatchTonightPicks({}), { wrapper: createWrapper() });

    await waitFor(() => expect(result.current.isSuccess).toBe(true));
    expect(pickMock).toHaveBeenCalledWith({}, { preferredProviderIds: [8, 337] });
  });

  it("re-fetches when only the library-only mode changes", async () => {
    const { useWatchTonightPicks } = await import("../use-watch-tonight");
    const { result, rerender } = renderHook(({ libraryOnly }) => useWatchTonightPicks({ libraryOnly }), {
      wrapper: createWrapper(),
      initialProps: { libraryOnly: false },
    });

    await waitFor(() => expect(result.current.isSuccess).toBe(true));
    rerender({ libraryOnly: true });

    await waitFor(() => expect(pickMock).toHaveBeenCalledTimes(2));
    expect(pickMock).toHaveBeenLastCalledWith({ libraryOnly: true }, { preferredProviderIds: [] });
  });

  it("re-fetches when the profile's services change, since the reasons depend on them", async () => {
    const { useWatchTonightPicks } = await import("../use-watch-tonight");
    const { result, rerender } = renderHook(() => useWatchTonightPicks({}), { wrapper: createWrapper() });

    await waitFor(() => expect(result.current.isSuccess).toBe(true));
    preferencesHolder.preferredProviderIds = [8];
    rerender();

    await waitFor(() => expect(pickMock).toHaveBeenCalledTimes(2));
  });
});

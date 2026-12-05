import { afterEach, describe, expect, it, vi } from "vitest";
import { act, renderHook } from "@testing-library/react";
import { useMotionAllowed } from "../use-motion-allowed";

afterEach(() => {
  document.documentElement.classList.remove("reduce-motion");
  vi.unstubAllGlobals();
});

describe("useMotionAllowed", () => {
  it("allows motion by default", () => {
    expect(renderHook(() => useMotionAllowed()).result.current).toBe(true);
  });

  it("turns off with the app's own Reduce animations setting, live", async () => {
    const { result } = renderHook(() => useMotionAllowed());

    await act(async () => {
      document.documentElement.classList.add("reduce-motion");
      await Promise.resolve();
    });

    expect(result.current).toBe(false);
  });

  it("turns off with the OS reduced-motion preference", () => {
    vi.stubGlobal("matchMedia", () => ({ matches: true, addEventListener: vi.fn(), removeEventListener: vi.fn() }));

    expect(renderHook(() => useMotionAllowed()).result.current).toBe(false);
  });
});

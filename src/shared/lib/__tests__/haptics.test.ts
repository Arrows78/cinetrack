import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  isMobile: true,
  impactFeedback: vi.fn(),
  selectionFeedback: vi.fn(),
  notificationFeedback: vi.fn(),
  warn: vi.fn(),
}));

vi.mock("@/shared/lib/platform", () => ({ isMobileApp: () => mocks.isMobile }));
vi.mock("@/shared/lib/logger", () => ({ logger: { warn: mocks.warn } }));
vi.mock("@tauri-apps/plugin-haptics", () => ({
  impactFeedback: mocks.impactFeedback,
  selectionFeedback: mocks.selectionFeedback,
  notificationFeedback: mocks.notificationFeedback,
}));

import { haptics, resetHapticsWarning } from "../haptics";

const settle = () => new Promise((resolve) => setTimeout(resolve, 0));

beforeEach(() => {
  mocks.isMobile = true;
  for (const fn of [mocks.impactFeedback, mocks.selectionFeedback, mocks.notificationFeedback, mocks.warn]) {
    fn.mockReset().mockResolvedValue(undefined);
  }
  resetHapticsWarning();
});

describe("haptics", () => {
  it("plays each kind of feedback through the native plugin on mobile", async () => {
    haptics.tap();
    haptics.press();
    haptics.select();
    haptics.success();
    await settle();

    expect(mocks.impactFeedback).toHaveBeenNthCalledWith(1, "light");
    expect(mocks.impactFeedback).toHaveBeenNthCalledWith(2, "medium");
    expect(mocks.selectionFeedback).toHaveBeenCalledTimes(1);
    expect(mocks.notificationFeedback).toHaveBeenCalledWith("success");
  });

  it("does nothing off mobile, and never even loads the plugin", async () => {
    mocks.isMobile = false;

    haptics.tap();
    haptics.select();
    await settle();

    expect(mocks.impactFeedback).not.toHaveBeenCalled();
    expect(mocks.selectionFeedback).not.toHaveBeenCalled();
  });

  it("logs a failure once per session instead of on every tap, and never throws", async () => {
    mocks.impactFeedback.mockRejectedValue(new Error("no haptic engine"));

    expect(() => {
      haptics.tap();
      haptics.tap();
    }).not.toThrow();
    await settle();

    expect(mocks.warn).toHaveBeenCalledTimes(1);
    expect(mocks.warn).toHaveBeenCalledWith(expect.stringContaining("no haptic engine"));
  });
});

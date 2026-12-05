// @vitest-environment node
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";
import { CASCADE_MAX_MS, DURATION, EASE_OUT_EXPO, FADE_IN_CLASSNAME, cascadeDelayMs } from "../tokens";

const css = readFileSync(resolve(__dirname, "../../../styles/index.css"), "utf8");

describe("motion tokens", () => {
  it.each(Object.entries(DURATION))("keeps the %s duration equal to --duration-%s in the CSS", (name, seconds) => {
    const match = css.match(new RegExp(`--duration-${name}:\\s*(\\d+)ms`));
    expect(match, `--duration-${name} in index.css`).not.toBeNull();
    expect(Number(match?.[1]) / 1000).toBe(seconds);
  });

  it("keeps the easing equal to --ease-out-expo in the CSS", () => {
    const match = css.match(/--ease-out-expo:\s*cubic-bezier\(([^)]+)\)/);
    expect(match?.[1]?.split(",").map(Number)).toEqual([...EASE_OUT_EXPO]);
  });
});

describe("cascadeDelayMs", () => {
  it("steps by 30 ms, never goes negative, and is capped", () => {
    expect(cascadeDelayMs(0)).toBe(0);
    expect(cascadeDelayMs(3)).toBe(90);
    expect(cascadeDelayMs(-4)).toBe(0);
    expect(cascadeDelayMs(10_000)).toBe(CASCADE_MAX_MS);
  });
});

describe("FADE_IN_CLASSNAME", () => {
  it("names a keyframe that exists in the CSS, on the shared duration token", () => {
    const keyframe = FADE_IN_CLASSNAME.match(/animation:([a-z-]+)_/)?.[1];
    expect(keyframe).toBeDefined();
    expect(css).toContain(`@keyframes ${keyframe}`);
    expect(FADE_IN_CLASSNAME).toContain("var(--duration-base)");
  });
});

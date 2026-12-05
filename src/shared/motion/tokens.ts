import type { Transition } from "framer-motion";

/**
 * The JS side of the motion scale. The CSS side is `--duration-*` and
 * `--ease-out-expo` in `src/styles/index.css`; a test pins the two together
 * (`src/shared/motion/__tests__/tokens.test.ts`), so a Framer Motion animation
 * and a Tailwind `duration-*` transition of the same name always last the same.
 * Seconds, because that is Framer Motion's unit.
 */
export const DURATION = {
  fast: 0.2,
  base: 0.3,
  medium: 0.5,
  slow: 0.6,
  slower: 0.7,
} as const;

export const EASE_OUT_EXPO = [0.16, 1, 0.3, 1] as const;

/** Springs for things that physically settle: a pill sliding to its place, a check popping. */
export const SPRING = {
  /** Quick and well damped: an indicator moving between two options. */
  snappy: { type: "spring", stiffness: 500, damping: 34 },
  /** A small overshoot: a control that just got confirmed. */
  pop: { type: "spring", stiffness: 600, damping: 18 },
  /** Soft: a block of content moving to its new place. */
  gentle: { type: "spring", stiffness: 260, damping: 26 },
} as const satisfies Record<string, Transition>;

/** The transition every plain fade/slide uses. */
export const TWEEN_BASE: Transition = { duration: DURATION.base, ease: EASE_OUT_EXPO };
export const TWEEN_FAST: Transition = { duration: DURATION.fast, ease: EASE_OUT_EXPO };

/** Delay between two items of a quick cascade (a season being ticked), capped so a long list never lags. */
export const CASCADE_STEP_MS = 30;
export const CASCADE_MAX_MS = 600;
export const cascadeDelayMs = (index: number): number => Math.min(Math.max(index, 0) * CASCADE_STEP_MS, CASCADE_MAX_MS);

/**
 * Fades a block in (opacity only, so nothing shifts) — put on the root of the
 * content that replaces a loading skeleton, so it eases in instead of
 * snapping. Uses the shared `overlay-in` keyframe; flattened by the
 * reduced-motion rule like every CSS animation.
 */
export const FADE_IN_CLASSNAME = "[animation:overlay-in_var(--duration-base)_ease-out_both]";

/** A transition that lands instantly — what every animation uses when motion is off. */
export const INSTANT: Transition = { duration: 0 };

import type * as HapticsPlugin from "@tauri-apps/plugin-haptics";
import { isMobileApp } from "@/shared/lib/platform";
import { logger } from "@/shared/lib/logger";
import { errorMessage } from "@/shared/lib/errors";

// Light physical feedback on a phone for the few actions worth feeling: ticking
// something off, adding to the library, moving a selection. Always a no-op
// off mobile (the plugin is not even linked into the desktop binary), always
// fire-and-forget (feedback must never delay or fail the action it confirms),
// and loaded on first use so the desktop bundle never pays for it.

let warned = false;

function run(feedback: (plugin: typeof HapticsPlugin) => Promise<unknown>): void {
  if (!isMobileApp()) return;
  void import("@tauri-apps/plugin-haptics").then(feedback).catch((error: unknown) => {
    // One line per session, not one per tap: a device without a haptic engine fails every time.
    if (warned) return;
    warned = true;
    logger.warn(`Haptic feedback unavailable: ${errorMessage(error)}`);
  });
}

export const haptics = {
  /** A light tap: an item added, a toggle flipped. */
  tap: () => run((plugin) => plugin.impactFeedback("light")),
  /** A firmer tap: a gesture that crossed its threshold (a swipe that marks watched). */
  press: () => run((plugin) => plugin.impactFeedback("medium")),
  /** The tick of a selection moving between options. */
  select: () => run((plugin) => plugin.selectionFeedback()),
  /** A completed action worth celebrating a little (a season finished). */
  success: () => run((plugin) => plugin.notificationFeedback("success")),
};

/** Test seam: forget that a failure was already logged. */
export function resetHapticsWarning(): void {
  warned = false;
}

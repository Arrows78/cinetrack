import type { ReactNode } from "react";
import { motion } from "framer-motion";
import { TWEEN_BASE } from "@/shared/motion/tokens";

/**
 * One row of a list that folds away (height and opacity) when it leaves
 * instead of vanishing, and lets its neighbours slide into the gap. Rendered
 * inside `<AnimatePresence initial={false}>` — `initial={false}` there keeps
 * the rows already on the page from animating in when it first appears.
 * Overflow is clipped only while folding, so a focus ring is never cut off.
 */
const FOLDING = { opacity: 0, height: 0, overflow: "hidden" } as const;

export function CollapsingItem({ children }: { children: ReactNode }) {
  return (
    <motion.div layout="position" exit={FOLDING} transition={TWEEN_BASE}>
      {children}
    </motion.div>
  );
}

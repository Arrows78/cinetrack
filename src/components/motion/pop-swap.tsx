import type { ReactNode } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { SPRING } from "@/shared/motion/tokens";

/**
 * Swaps one glyph for another with a small pop: a bookmark that becomes a
 * checked bookmark, a heart that fills. `stateKey` is what the glyph stands
 * for — it pops each time it changes, and not when first shown. The wrapper is
 * an inline box the size of its content, so nothing around it moves.
 */
export function PopSwap({ stateKey, children }: { stateKey: string | number | boolean; children: ReactNode }) {
  return (
    <AnimatePresence initial={false}>
      <motion.span
        key={String(stateKey)}
        className="inline-flex"
        initial={{ scale: 0.5, opacity: 0 }}
        animate={{ scale: 1, opacity: 1 }}
        transition={SPRING.pop}
      >
        {children}
      </motion.span>
    </AnimatePresence>
  );
}

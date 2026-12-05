import { motion } from "framer-motion";
import { DURATION, EASE_OUT_EXPO, INSTANT } from "@/shared/motion/tokens";
import { useMotionAllowed } from "@/shared/motion/use-motion-allowed";

const STROKE = "currentColor";
const CHECK_PATH = "M5 12.5l4.5 4.5L19 7.5";

/**
 * A check mark that draws itself when `checked` turns on and un-draws when it
 * turns off. `currentColor`, so the caller colours it; the box it sits in is
 * the caller's too. `delayMs` offsets the draw — a row of them ticking one
 * after the other.
 */
export function AnimatedCheck({
  checked,
  className,
  delayMs = 0,
  ghost = false,
}: {
  checked: boolean;
  className?: string;
  delayMs?: number;
  /** Keeps a faint, always-visible check under the drawn one — the "tick me" hint of an unchecked button. */
  ghost?: boolean;
}) {
  const allowed = useMotionAllowed();
  return (
    <svg viewBox="0 0 24 24" fill="none" className={className} aria-hidden="true">
      {ghost ? (
        <path
          d={CHECK_PATH}
          stroke={STROKE}
          strokeWidth={2.75}
          strokeLinecap="round"
          strokeLinejoin="round"
          opacity={0.45}
        />
      ) : null}
      <motion.path
        d={CHECK_PATH}
        stroke={STROKE}
        strokeWidth={2.75}
        strokeLinecap="round"
        strokeLinejoin="round"
        initial={false}
        animate={{ pathLength: checked ? 1 : 0, opacity: checked ? 1 : 0 }}
        transition={allowed ? { duration: DURATION.base, ease: EASE_OUT_EXPO, delay: delayMs / 1000 } : INSTANT}
      />
    </svg>
  );
}

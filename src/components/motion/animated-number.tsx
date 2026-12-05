import { useEffect, useRef, useState } from "react";
import { animate } from "framer-motion";
import { DURATION, EASE_OUT_EXPO } from "@/shared/motion/tokens";
import { useMotionAllowed } from "@/shared/motion/use-motion-allowed";

/**
 * A number that rolls to its value instead of jumping: a stat after a watch is
 * logged, a percentage as a series progresses. It always renders the real
 * value as text, so it reads and tests like a plain number, and lands on it
 * exactly. `countUpOnMount` also rolls it from zero when first shown (a stats
 * page opening); otherwise only a later change animates. With motion off it
 * never animates.
 */
export function AnimatedNumber({
  value,
  format = String,
  countUpOnMount = false,
  className,
}: {
  value: number;
  format?: (value: number) => string;
  countUpOnMount?: boolean;
  className?: string;
}) {
  const allowed = useMotionAllowed();
  const [shown, setShown] = useState(() => (countUpOnMount && allowed ? 0 : value));
  const shownRef = useRef(shown);
  useEffect(() => {
    shownRef.current = shown;
  });

  useEffect(() => {
    if (!allowed || shownRef.current === value) {
      setShown(value);
      return;
    }
    const controls = animate(shownRef.current, value, {
      duration: DURATION.slow,
      ease: EASE_OUT_EXPO,
      onUpdate: (latest) => setShown(Math.round(latest)),
      onComplete: () => setShown(value),
    });
    return () => controls.stop();
  }, [value, allowed]);

  return <span className={className}>{format(shown)}</span>;
}

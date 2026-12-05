import { useState, type MouseEvent } from "react";
import { useTranslation } from "react-i18next";
import { LoaderCircle } from "lucide-react";
import { motion } from "framer-motion";
import { AnimatedCheck } from "@/components/motion/animated-check";
import { IconTooltip } from "@/components/ui/tooltip";
import { haptics } from "@/shared/lib/haptics";
import { cn } from "@/shared/lib/cn";
import { SPRING, cascadeDelayMs } from "@/shared/motion/tokens";

interface SeenToggleButtonProps {
  /** Whether the toggle is currently saving. */
  isSaving: boolean;
  /** Callback when the button is clicked. */
  onToggle: () => void | Promise<void>;
  /** Current seen state — controls the check icon's visual state. */
  seen?: boolean;
  /** Button size variant. */
  size?: "sm" | "md" | "lg";
  /** Structural reason the toggle can't be used right now (e.g. the episode
   * hasn't aired yet) — distinct from `isSaving`'s transient in-flight
   * state, and paired with `disabledLabel` below for why. */
  disabled?: boolean;
  /** Overrides the seen/unseen label while `disabled` is true. */
  disabledLabel?: string;
  /**
   * Position in a list of toggles. When this one turns seen without being
   * clicked itself (a season marked in one go), its check draws after the
   * previous rows' — a quick cascade — instead of all at once.
   */
  cascadeIndex?: number;
}

const sizeClasses = {
  sm: "h-9 w-9",
  md: "h-11 w-11",
  lg: "h-11 w-11",
} as const;

const iconSizeClasses = {
  sm: "h-4 w-4",
  md: "h-5 w-5",
  lg: "h-5 w-5",
} as const;

/**
 * Circular "mark as seen" toggle button used across episode cards,
 * watch-next rows, and list rows. Consolidates the three near-identical
 * inline button implementations that previously lived in separate files.
 */
export function SeenToggleButton({
  isSaving,
  onToggle,
  seen = false,
  size = "md",
  disabled = false,
  disabledLabel,
  cascadeIndex,
}: SeenToggleButtonProps) {
  const { t } = useTranslation();
  const [justChecked, setJustChecked] = useState(false);
  // Whether the viewer clicked this very button for the change in progress: tells
  // a change made here (instant) from one that arrived from elsewhere (a whole
  // season ticked — cascaded). Adjusted during render, from the seen state.
  const [clickedHere, setClickedHere] = useState(false);
  const [previousSeen, setPreviousSeen] = useState(seen);
  const [checkDelayMs, setCheckDelayMs] = useState(0);
  if (previousSeen !== seen) {
    setPreviousSeen(seen);
    setClickedHere(false);
    setCheckDelayMs(seen && !clickedHere && cascadeIndex !== undefined ? cascadeDelayMs(cascadeIndex) : 0);
  }
  const label = disabled && disabledLabel ? disabledLabel : seen ? t("media.markUnseen") : t("media.markSeen");

  // Rendered inside link rows too (see TrackingEntryRow): without stopping
  // the click here it would also follow the enclosing link.
  const handleClick = async (event: MouseEvent<HTMLButtonElement>) => {
    event.preventDefault();
    event.stopPropagation();
    setClickedHere(true);
    // Ticking off feels like something; un-ticking is a quiet undo.
    if (!seen) haptics.tap();
    setJustChecked(true);
    try {
      await onToggle();
    } finally {
      setJustChecked(false);
    }
  };

  return (
    <IconTooltip label={label}>
      <button
        type="button"
        disabled={isSaving || disabled}
        onClick={(event) => void handleClick(event)}
        aria-label={label}
        aria-pressed={seen}
        className={cn(
          "flex shrink-0 items-center justify-center rounded-full border transition-[background-color,border-color,color,transform] duration-fast focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
          sizeClasses[size],
          seen
            ? "border-success bg-success text-success-foreground"
            : justChecked
              ? "border-success bg-success text-success-foreground"
              : "border-border bg-card text-muted-foreground hover:border-primary hover:text-primary"
        )}
      >
        {isSaving ? (
          <LoaderCircle className={cn("animate-spin", iconSizeClasses[size])} />
        ) : (
          // Pops as it turns seen (a small overshoot), and its check is drawn.
          <motion.span
            key={seen ? "seen" : "unseen"}
            className="flex"
            initial={seen ? { scale: 0.6 } : false}
            animate={{ scale: 1 }}
            transition={{ ...SPRING.pop, delay: checkDelayMs / 1000 }}
          >
            <AnimatedCheck
              ghost
              checked={seen || justChecked}
              className={iconSizeClasses[size]}
              delayMs={checkDelayMs}
            />
          </motion.span>
        )}
      </button>
    </IconTooltip>
  );
}

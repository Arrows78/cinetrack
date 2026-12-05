import { useState } from "react";
import { useTranslation } from "react-i18next";
import { AnimatedNumber } from "@/components/motion/animated-number";
import { cn } from "@/shared/lib/cn";
import { hslVar } from "@/shared/lib/hsl-var";
import type { ProgressBarTone } from "@/shared/utils/series-status";

// Only two hues (primary/success) — caughtUp is a lighter shade of the same
// green as finished, not a third color: "done for now" without a separate
// badge claiming the show itself has ended. See progressBarTone().
const TONE_FILL: Record<ProgressBarTone, string> = {
  inProgress: hslVar("primary"),
  caughtUp: hslVar("success", 0.6),
  finished: hslVar("success"),
};

export function ProgressBar({
  value,
  label,
  ariaLabel,
  showPercent = false,
  size = "default",
  className,
  tone,
}: {
  value: number;
  label?: string;
  /** Accessible name when `label` isn't rendered visibly at this call site (most aren't). Falls back to a generic "N% watched" if neither is given. */
  ariaLabel?: string;
  showPercent?: boolean;
  size?: "sm" | "default";
  className?: string;
  /** Solid semantic color instead of the default primary→accent-on-complete gradient — see progressBarTone(). Omit to keep the default look. */
  tone?: ProgressBarTone;
}) {
  const { t } = useTranslation();
  const clampedValue = Math.min(100, Math.max(0, value));
  const isComplete = clampedValue >= 100;
  // A halo plays once, at the moment the bar becomes full — not on a bar that
  // is already full when it first appears. Adjusted during render from the value.
  const [wasComplete, setWasComplete] = useState(isComplete);
  const [haloKey, setHaloKey] = useState(0);
  if (wasComplete !== isComplete) {
    setWasComplete(isComplete);
    if (isComplete) setHaloKey((key) => key + 1);
  }

  return (
    <div className={cn("space-y-1.5", className)}>
      {(label || showPercent) && (
        <div className="flex items-center justify-between">
          {label && <span className="text-caption text-muted-foreground">{label}</span>}
          {showPercent && (
            <span className={cn("text-caption font-semibold", isComplete ? "text-primary" : "text-muted-foreground")}>
              <AnimatedNumber value={clampedValue} format={(percent) => `${percent}%`} />
            </span>
          )}
        </div>
      )}
      <div
        role="progressbar"
        aria-valuenow={clampedValue}
        aria-valuemin={0}
        aria-valuemax={100}
        aria-label={ariaLabel ?? label ?? t("media.progressLabel", { percent: clampedValue })}
        className={cn(
          "relative w-full overflow-hidden rounded-full bg-foreground/[0.08]",
          size === "sm" ? "h-1" : "h-1.5",
          isComplete && haloKey > 0 && "[animation:progress-complete_var(--duration-slow)_ease-out_both]"
        )}
      >
        <div
          className="h-full rounded-full transition-all duration-slower ease-out"
          style={{
            width: `${clampedValue}%`,
            background: tone
              ? TONE_FILL[tone]
              : isComplete
                ? `linear-gradient(90deg, ${hslVar("primary")}, ${hslVar("accent")})`
                : `linear-gradient(90deg, ${hslVar("primary", 0.9)}, ${hslVar("primary")})`,
          }}
        />
      </div>
    </div>
  );
}

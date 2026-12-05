import { useId, type ReactNode } from "react";
import { LayoutGroup, motion } from "framer-motion";
import { cn } from "@/shared/lib/cn";
import { SPRING } from "@/shared/motion/tokens";

const SELECTION_FRAME_ID = "filter-bar-selection";

export function FilterBar<T extends string>({
  value,
  options,
  onChange,
  groupLabel,
  as = "filter",
  disabled = false,
}: {
  value: T;
  // ReactNode (not just string) so an option can carry an icon alongside
  // its text.
  options: Array<{ value: T; label: ReactNode }>;
  onChange: (value: T) => void;
  // Required, not optional: without it a screen reader falls back to the
  // same generic "Filter" label for every group on the page, so two filter
  // bars on one page (e.g. type + sort) become indistinguishable. Making
  // this required means a missing label is a compile error, not a silent
  // accessibility gap.
  groupLabel: string;
  // "tabs": same look, but this bar switches between whole content panels
  // rather than narrowing a list (e.g. TrackingList's list/calendar
  // toggle) — role="tablist"/"tab" + aria-selected is the correct
  // semantics there, not role="group"/aria-pressed, which describes a set
  // of independent toggles rather than one mutually-exclusive view.
  as?: "filter" | "tabs";
  // Ignores clicks while a write triggered by this bar is still in flight.
  disabled?: boolean;
}) {
  const isTabs = as === "tabs";
  // The selected option's frame is one element that slides to the newly chosen option.
  const groupId = useId();
  return (
    <LayoutGroup id={groupId}>
      <div
        role={isTabs ? "tablist" : "group"}
        aria-label={groupLabel}
        className="flex w-fit max-w-full gap-0.5 overflow-x-auto rounded-2xl bg-foreground/[0.06] p-1 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
      >
        {options.map((option) => {
          const selected = value === option.value;
          return (
            <button
              key={option.value}
              type="button"
              disabled={disabled}
              role={isTabs ? "tab" : undefined}
              aria-selected={isTabs ? selected : undefined}
              aria-pressed={isTabs ? undefined : selected}
              onClick={() => onChange(option.value)}
              className={cn(
                "relative isolate shrink-0 rounded-xl px-4 py-1.5 text-body-sm font-medium transition-colors duration-fast disabled:opacity-50",
                selected ? "text-foreground" : "text-muted-foreground hover:text-foreground/80"
              )}
            >
              {selected ? (
                <motion.span
                  layoutId={SELECTION_FRAME_ID}
                  transition={SPRING.snappy}
                  aria-hidden="true"
                  className="absolute inset-0 -z-10 rounded-xl bg-foreground/10 shadow-sm"
                />
              ) : null}
              {option.label}
            </button>
          );
        })}
      </div>
    </LayoutGroup>
  );
}

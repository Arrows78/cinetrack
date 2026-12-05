import { useId, useRef, type KeyboardEvent, type ReactNode } from "react";
import { LayoutGroup, motion } from "framer-motion";
import { haptics } from "@/shared/lib/haptics";
import { cn } from "@/shared/lib/cn";
import { SPRING } from "@/shared/motion/tokens";

const SELECTION_FRAME_ID = "radio-group-selection";

export interface RadioGroupOption<TValue extends string> {
  value: TValue;
  label: ReactNode;
  /** Supporting line under the label — what choosing this option means. */
  description?: ReactNode;
}

/**
 * A single choice among a few options that each deserve an explanation — a
 * scope, a mode — as a group of selectable cards. For an on/off preference use
 * `SettingToggle`; for a long list use `Select`.
 *
 * Follows the WAI-ARIA radio group pattern: one tab stop (the selected option,
 * or the first when none is), arrow keys move the choice, Home/End jump to the
 * ends. The group needs a name (`label`), like any form control.
 */
export function RadioGroup<TValue extends string>({
  label,
  value,
  onValueChange,
  options,
  disabled = false,
  className,
}: {
  label: string;
  value: TValue;
  onValueChange: (value: TValue) => void;
  options: ReadonlyArray<RadioGroupOption<TValue>>;
  disabled?: boolean;
  className?: string;
}) {
  const refs = useRef<Array<HTMLButtonElement | null>>([]);
  // One shared layout id per group, so the selection frame can glide from the old option to the new one.
  const groupId = useId();
  const selectedIndex = options.findIndex((option) => option.value === value);
  const tabStopIndex = selectedIndex >= 0 ? selectedIndex : 0;

  const move = (to: number) => {
    const target = options[(to + options.length) % options.length];
    if (!target) return;
    haptics.select();
    onValueChange(target.value);
    refs.current[(to + options.length) % options.length]?.focus();
  };

  const onKeyDown = (event: KeyboardEvent<HTMLButtonElement>, index: number) => {
    switch (event.key) {
      case "ArrowDown":
      case "ArrowRight":
        event.preventDefault();
        return move(index + 1);
      case "ArrowUp":
      case "ArrowLeft":
        event.preventDefault();
        return move(index - 1);
      case "Home":
        event.preventDefault();
        return move(0);
      case "End":
        event.preventDefault();
        return move(options.length - 1);
    }
  };

  return (
    <LayoutGroup id={groupId}>
      <div role="radiogroup" aria-label={label} className={cn("grid gap-2", className)}>
        {options.map((option, index) => {
          const selected = option.value === value;
          return (
            <button
              key={option.value}
              ref={(node) => {
                refs.current[index] = node;
              }}
              type="button"
              role="radio"
              aria-checked={selected}
              tabIndex={index === tabStopIndex ? 0 : -1}
              disabled={disabled}
              onClick={() => {
                if (!selected) haptics.select();
                onValueChange(option.value);
              }}
              onKeyDown={(event) => onKeyDown(event, index)}
              className={cn(
                "relative cursor-pointer rounded-2xl border border-border p-3 text-left transition-colors hover:bg-foreground/[0.04] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:cursor-default disabled:opacity-50"
              )}
            >
              {/* The selection frame: one element that moves between options. */}
              {selected ? (
                <motion.span
                  layoutId={SELECTION_FRAME_ID}
                  transition={SPRING.snappy}
                  aria-hidden="true"
                  className="pointer-events-none absolute -inset-px rounded-2xl border border-primary bg-primary/[0.06]"
                />
              ) : null}
              <span className="relative block text-body-sm font-semibold">{option.label}</span>
              {option.description ? (
                <span className="relative mt-0.5 block text-caption text-muted-foreground">{option.description}</span>
              ) : null}
            </button>
          );
        })}
      </div>
    </LayoutGroup>
  );
}

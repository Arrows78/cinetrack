import { useEffect, useRef, useState, type KeyboardEvent } from "react";
import { useTranslation } from "react-i18next";
import {
  addDays,
  addMonths,
  eachDayOfInterval,
  endOfMonth,
  endOfWeek,
  format,
  isSameDay,
  isSameMonth,
  parseISO,
  startOfMonth,
  startOfWeek,
} from "date-fns";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { Button } from "@/components/ui/button";
import { IconTooltip } from "@/components/ui/tooltip";
import { cn } from "@/shared/lib/cn";
import { formatMonthYear, getDateLocale } from "@/shared/utils/format";
import { toDateInputValue } from "@/shared/utils/watch-date";

/**
 * A month grid for picking one day. Days travel as `YYYY-MM-DD` strings (what
 * `<input type="date">` and the rest of the app already speak), read and
 * written in the local calendar. Names its weekdays and starts its week from
 * the interface language.
 *
 * Keyboard (WAI-ARIA date grid): arrows move a day/week, Home/End the start/end
 * of the week, PageUp/PageDown a month; Enter or Space picks. One tab stop —
 * the focused day.
 */
export function Calendar({
  value,
  onSelect,
  min,
  max,
  className,
}: {
  /** The selected day, or "" for none. */
  value: string;
  onSelect: (day: string) => void;
  /** Earliest / latest pickable day (inclusive). */
  min?: string;
  max?: string;
  className?: string;
}) {
  const { t } = useTranslation();
  const locale = getDateLocale();
  const weekStartsOn = locale.options?.weekStartsOn ?? 0;
  const today = new Date();
  const selected = value ? parseISO(value) : null;

  // The day the keyboard is on, and the month it lives in. Opens on the
  // selected day, else today (clamped into the allowed range).
  const [focused, setFocused] = useState<Date>(() => clamp(selected ?? today, min, max));
  const gridRef = useRef<HTMLDivElement>(null);
  // Which way the month last moved, so the grid can slide in from that side.
  const [lastMonth, setLastMonth] = useState(() => startOfMonth(focused).getTime());
  const [direction, setDirection] = useState<"next" | "previous" | null>(null);
  const shouldFocusDay = useRef(false);

  const month = startOfMonth(focused);
  if (month.getTime() !== lastMonth) {
    setDirection(month.getTime() > lastMonth ? "next" : "previous");
    setLastMonth(month.getTime());
  }
  const days = eachDayOfInterval({
    start: startOfWeek(month, { weekStartsOn }),
    end: endOfWeek(endOfMonth(month), { weekStartsOn }),
  });
  const weeks = Array.from({ length: days.length / 7 }, (_, row) => days.slice(row * 7, row * 7 + 7));
  const weekdays = days.slice(0, 7);

  const isDisabled = (day: Date) => {
    const key = toDateInputValue(day);
    return Boolean((min && key < min) || (max && key > max));
  };

  const moveFocus = (next: Date) => {
    shouldFocusDay.current = true;
    setFocused(clamp(next, min, max));
  };

  // Moves DOM focus to the focused day after a keyboard move (not on mount,
  // which would steal focus from the popover's own).
  useEffect(() => {
    if (!shouldFocusDay.current) return;
    shouldFocusDay.current = false;
    gridRef.current?.querySelector<HTMLButtonElement>('button[tabindex="0"]')?.focus();
  });

  const onKeyDown = (event: KeyboardEvent) => {
    const steps: Record<string, Date> = {
      ArrowLeft: addDays(focused, -1),
      ArrowRight: addDays(focused, 1),
      ArrowUp: addDays(focused, -7),
      ArrowDown: addDays(focused, 7),
      Home: startOfWeek(focused, { weekStartsOn }),
      End: endOfWeek(focused, { weekStartsOn }),
      PageUp: addMonths(focused, -1),
      PageDown: addMonths(focused, 1),
    };
    const next = steps[event.key];
    if (!next) return;
    event.preventDefault();
    moveFocus(next);
  };

  const canGoPrevious = !min || toDateInputValue(endOfMonth(addMonths(month, -1))) >= min;
  const canGoNext = !max || toDateInputValue(startOfMonth(addMonths(month, 1))) <= max;

  return (
    <div className={cn("w-72", className)}>
      <div className="mb-2 flex items-center justify-between gap-2">
        <IconTooltip label={t("common.datePicker.previousMonth")}>
          <Button
            type="button"
            size="icon"
            variant="ghost"
            aria-label={t("common.datePicker.previousMonth")}
            disabled={!canGoPrevious}
            onClick={() => setFocused(clamp(addMonths(focused, -1), min, max))}
          >
            <ChevronLeft className="size-4" />
          </Button>
        </IconTooltip>
        <p className="text-body-sm font-semibold capitalize" aria-live="polite">
          {formatMonthYear(month)}
        </p>
        <IconTooltip label={t("common.datePicker.nextMonth")}>
          <Button
            type="button"
            size="icon"
            variant="ghost"
            aria-label={t("common.datePicker.nextMonth")}
            disabled={!canGoNext}
            onClick={() => setFocused(clamp(addMonths(focused, 1), min, max))}
          >
            <ChevronRight className="size-4" />
          </Button>
        </IconTooltip>
      </div>
      <div
        key={month.getTime()}
        ref={gridRef}
        role="grid"
        aria-label={formatMonthYear(month)}
        className={cn(
          direction === "next" && "[animation:calendar-next_var(--duration-fast)_var(--ease-out-expo)_both]",
          direction === "previous" && "[animation:calendar-previous_var(--duration-fast)_var(--ease-out-expo)_both]"
        )}
      >
        <div role="row" className="grid grid-cols-7">
          {weekdays.map((day) => (
            <span
              key={day.getDay()}
              role="columnheader"
              aria-label={format(day, "EEEE", { locale })}
              className="py-1 text-center text-caption font-medium uppercase text-muted-foreground"
            >
              {format(day, "EEEEEE", { locale })}
            </span>
          ))}
        </div>
        {weeks.map((week) => (
          <div key={toDateInputValue(week[0] ?? month)} role="row" className="grid grid-cols-7">
            {week.map((day) => {
              const isSelected = selected !== null && isSameDay(day, selected);
              const inMonth = isSameMonth(day, month);
              const isToday = isSameDay(day, today);
              return (
                <div key={toDateInputValue(day)} role="gridcell" aria-selected={isSelected} className="p-0.5">
                  <button
                    type="button"
                    tabIndex={isSameDay(day, focused) ? 0 : -1}
                    disabled={isDisabled(day)}
                    aria-label={format(day, "PPPP", { locale })}
                    aria-current={isToday ? "date" : undefined}
                    onClick={() => onSelect(toDateInputValue(day))}
                    onKeyDown={onKeyDown}
                    className={cn(
                      "flex size-9 w-full cursor-pointer items-center justify-center rounded-xl text-body-sm transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:cursor-default disabled:opacity-30 pointer-coarse:min-h-11",
                      isSelected
                        ? "bg-primary font-semibold text-primary-foreground"
                        : cn(
                            "hover:bg-foreground/10",
                            inMonth ? "text-foreground" : "text-muted-foreground/60",
                            isToday && "border border-primary text-primary"
                          )
                    )}
                  >
                    {day.getDate()}
                  </button>
                </div>
              );
            })}
          </div>
        ))}
      </div>
    </div>
  );
}

function clamp(day: Date, min?: string, max?: string): Date {
  const key = toDateInputValue(day);
  if (min && key < min) return parseISO(min);
  if (max && key > max) return parseISO(max);
  return day;
}

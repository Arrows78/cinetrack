import { useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { Calendar as CalendarIcon } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Calendar } from "@/components/ui/calendar";
import { inputVariants } from "@/components/ui/input-variants";
import type { InputProps } from "@/components/ui/input";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { cn } from "@/shared/lib/cn";
import { formatDate } from "@/shared/utils/format";
import { toDateInputValue } from "@/shared/utils/watch-date";

// The calendar's one tab stop: the day the keyboard is on.
const FOCUSED_DAY_SELECTOR = '[role="grid"] button[tabindex="0"]';

/**
 * Picks one day: a field-looking trigger showing the formatted date, opening a
 * themed calendar. The native `<input type="date">` it replaces renders the
 * OS's own (unthemed, locale-segmented) control; this one reads the same in
 * every webview and follows the app's theme, accent and language.
 *
 * The value is a `YYYY-MM-DD` string, "" for none — the same shape the native
 * input used, so callers keep their string comparisons (`day <= today`).
 */
export function DatePicker({
  value,
  onChange,
  label,
  min,
  max,
  clearable = false,
  size = "sm",
  className,
}: {
  value: string;
  onChange: (value: string) => void;
  /** The field's accessible name — a date picker is never labelled by its placeholder alone. */
  label: string;
  min?: string;
  max?: string;
  /** Offers "Clear" while a date is set, for an optional filter. */
  clearable?: boolean;
  size?: InputProps["size"];
  className?: string;
}) {
  const { t } = useTranslation();
  const [open, setOpen] = useState(false);
  const contentRef = useRef<HTMLDivElement>(null);
  const formatted = value ? formatDate(value) : null;

  const pick = (day: string) => {
    onChange(day);
    setOpen(false);
  };
  const today = toDateInputValue(new Date());
  const todayAllowed = (!min || today >= min) && (!max || today <= max);

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <button
          type="button"
          aria-label={formatted ? `${label}: ${formatted}` : label}
          className={cn(
            inputVariants({ size }),
            "cursor-pointer items-center justify-between gap-2 text-left transition-colors hover:bg-foreground/[0.04]",
            className
          )}
        >
          <span className={cn("truncate", !formatted && "text-muted-foreground")}>
            {formatted ?? t("common.datePicker.placeholder")}
          </span>
          <CalendarIcon className="size-4 shrink-0 text-muted-foreground" aria-hidden="true" />
        </button>
      </PopoverTrigger>
      <PopoverContent
        ref={contentRef}
        aria-label={label}
        // Radix would focus the first button, the "previous month" arrow, which
        // opens its tooltip the moment the calendar appears. Focus lands on the
        // day the keyboard is on instead (the selected day, else today).
        onOpenAutoFocus={(event) => {
          event.preventDefault();
          contentRef.current?.querySelector<HTMLElement>(FOCUSED_DAY_SELECTOR)?.focus();
        }}
      >
        {/* Keyed on the value so the grid reopens on the selected day. */}
        <Calendar key={value || "none"} value={value} onSelect={pick} min={min} max={max} />
        <div className="mt-2 flex items-center justify-between border-t border-border pt-2">
          <Button type="button" size="sm" variant="ghost" disabled={!todayAllowed} onClick={() => pick(today)}>
            {t("common.datePicker.today")}
          </Button>
          {clearable && value ? (
            <Button type="button" size="sm" variant="ghost" onClick={() => pick("")}>
              {t("common.datePicker.clear")}
            </Button>
          ) : null}
        </div>
      </PopoverContent>
    </Popover>
  );
}

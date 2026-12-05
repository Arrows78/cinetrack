import { differenceInCalendarDays } from "date-fns";
import { parseCalendarDate } from "@/shared/utils/format";

const pad2 = (value: number) => value.toString().padStart(2, "0");

/** A `<input type="date">` value for `date`, in the local calendar. */
export function toDateInputValue(date: Date): string {
  return `${date.getFullYear()}-${pad2(date.getMonth() + 1)}-${pad2(date.getDate())}`;
}

/**
 * The `watchedAt` a picked day stands for: right now when it's today (the
 * usual "I just watched it"), otherwise midday local time — a day in the
 * past with no meaningful hour, kept clear of either midnight so no time
 * zone shifts it onto the neighbouring date.
 */
export function watchedAtForDay(day: string, now: Date = new Date()): string {
  if (day === toDateInputValue(now)) return now.toISOString();
  const [year, month, date] = day.split("-").map(Number);
  return new Date(year ?? 0, (month ?? 1) - 1, date ?? 1, 12).toISOString();
}

/**
 * Whole calendar days between an episode's air date and the day it was
 * watched — the "catch-up gap". Both ends are read in the local calendar
 * (an air date is a date-only TMDB value, a watch date an instant), so
 * watching at 23:50 or 00:10 the day it aired is "same day" either way.
 * `null` when either date is missing or unreadable; negative when the watch
 * predates the air date (a wrong TMDB date, or an import).
 */
export function episodeWatchGapDays(airDate?: string | null, watchedAt?: string | null): number | null {
  if (!airDate || !watchedAt) return null;
  const aired = parseCalendarDate(airDate);
  const watched = parseCalendarDate(watchedAt);
  const days = differenceInCalendarDays(watched, aired);
  return Number.isNaN(days) ? null : days;
}

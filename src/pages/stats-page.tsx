import { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import {
  BarChart3,
  CalendarCheck,
  ChevronLeft,
  ChevronRight,
  Clock,
  Download,
  Film,
  Flame,
  Gauge,
  Hourglass,
  Minus,
  Popcorn,
  Repeat,
  Star,
  ThumbsUp,
  TrendingDown,
  TrendingUp,
  Trophy,
  Tv,
} from "lucide-react";
import { monthOverMonthComparison, yearOverYearComparison } from "@/features/stats/stats-repository";
import { useStats, useWatchForecast, useWrapped, useYearlyActivity } from "@/features/stats/use-stats";
import { useTrackedSeries } from "@/features/progress/use-progress";
import { useCatchUpBacklog } from "@/features/progress/use-watch-next";
import { ShareCancelledError, downloadWrappedCard, renderWrappedCard } from "@/features/stats";
import { Button } from "@/components/ui/button";
import { Panel } from "@/components/ui/panel";
import { IconTooltip } from "@/components/ui/tooltip";
import { toast } from "@/components/ui/use-toast";
import { ActivityBarChart } from "@/components/media/activity/activity-bar-chart";
import { ViewingHeatmap } from "@/components/media/activity/viewing-heatmap";
import { YearActivityCalendar } from "@/components/media/activity/year-activity-calendar";
import { MonthlyRecapSection } from "@/components/stats/monthly-recap-section";
import { RewatchAnalyticsSection } from "@/components/stats/rewatch-analytics-section";
import { RatingDistributionSection } from "@/components/stats/rating-distribution-section";
import { PeopleStatsSection } from "@/components/stats/people-stats-section";
import { WatchMilestonesSection } from "@/components/stats/watch-milestones-section";
import { ExportPreviewDialog } from "@/components/stats/export-preview-dialog";
import { SectionHeader } from "@/components/media/primitives/section-header";
import { StatCard, type RollingValue } from "@/components/media/primitives/stat-card";
import { RemoteErrorState } from "@/components/states/remote-error-state";
import { StatsSkeleton } from "@/components/states/loading-skeletons";
import { logger } from "@/shared/lib/logger";
import { displayMessage } from "@/shared/lib/user-facing-error";
import { formatDate, formatMonthLabel, formatWatchDurationBreakdown } from "@/shared/utils/format";
import { staggerDelayMs } from "@/shared/utils/animation";
import { cn } from "@/shared/lib/cn";
import { FADE_IN_CLASSNAME } from "@/shared/motion/tokens";

function DeltaBadge({
  delta,
  formatValue,
  period = "month",
}: {
  delta: number;
  formatValue: (value: number) => string;
  /** Which "vs last ___" wording to use — defaults to the month-over-month comparison's own wording. */
  period?: "month" | "year";
}) {
  const { t } = useTranslation();
  if (delta === 0) {
    return (
      <span className="mt-1 inline-flex items-center gap-1 text-caption text-muted-foreground">
        <Minus className="size-3.5" />
        {t(period === "year" ? "stats.deltaFlatYear" : "stats.deltaFlat")}
      </span>
    );
  }
  const isUp = delta > 0;
  const key = isUp
    ? period === "year"
      ? "stats.deltaUpYear"
      : "stats.deltaUp"
    : period === "year"
      ? "stats.deltaDownYear"
      : "stats.deltaDown";
  return (
    <span className={`mt-1 inline-flex items-center gap-1 text-caption ${isUp ? "text-success" : "text-destructive"}`}>
      {isUp ? <TrendingUp className="size-3.5" /> : <TrendingDown className="size-3.5" />}
      {t(key, { value: formatValue(Math.abs(delta)) })}
    </span>
  );
}

// The Stats page's figures roll up from zero when it opens, then to each new value.
const roll = (value: number, format?: (value: number) => string): RollingValue => ({
  value,
  format,
  countUpOnMount: true,
});

// Stable across renders, so the backlog hook doesn't re-filter on every one while tracked series load.
const EMPTY_TRACKED_SERIES: never[] = [];

export function StatsPage() {
  const { t } = useTranslation();
  const monthLabel = formatMonthLabel;
  const hours = (minutes: number) =>
    t("stats.durationHoursMinutes", { hours: Math.floor(minutes / 60), minutes: minutes % 60 });
  const currentYear = new Date().getFullYear();
  const [selectedYear, setSelectedYear] = useState(currentYear);
  const [isExportingWrapped, setIsExportingWrapped] = useState(false);
  const [isSavingWrapped, setIsSavingWrapped] = useState(false);
  const [wrappedPreviewBlob, setWrappedPreviewBlob] = useState<Blob | null>(null);
  const [wrappedPreviewUrl, setWrappedPreviewUrl] = useState<string | null>(null);
  const stats = useStats();
  const trackedSeriesQuery = useTrackedSeries();
  const { backlog: catchUp, isLoading: catchUpLoading } = useCatchUpBacklog(
    trackedSeriesQuery.data ?? EMPTY_TRACKED_SERIES
  );
  const wrapped = useWrapped(selectedYear);
  const previousYearWrapped = useWrapped(selectedYear - 1);
  const forecast = useWatchForecast();
  const yearlyActivity = useYearlyActivity();

  // Both sections just disappear on failure (see the JSX below) rather than
  // blocking a page whose main content already loaded — same "below the
  // fold, best-effort" choice components/stats/* makes for their own
  // sections. That choice still needs a log, or a silent disappearance
  // reads identically to "nothing to show today".
  useEffect(() => {
    if (forecast.isError) logger.warn("Watch forecast failed to load — the forecast section will stay hidden.");
  }, [forecast.isError]);
  useEffect(() => {
    if (yearlyActivity.isError) logger.warn("Yearly activity failed to load — that section will stay hidden.");
  }, [yearlyActivity.isError]);
  // The Wrapped panel's own pending/error guard below only covers the
  // selected year — the prior year is purely additive (the year-over-year
  // comparison), so its failure just hides that comparison rather than the
  // whole panel.
  useEffect(() => {
    if (previousYearWrapped.isError) {
      logger.warn("Previous year's Wrapped summary failed to load — the year-over-year comparison will stay hidden.");
    }
  }, [previousYearWrapped.isError]);

  const closeWrappedPreview = () => {
    if (wrappedPreviewUrl) URL.revokeObjectURL(wrappedPreviewUrl);
    setWrappedPreviewUrl(null);
    setWrappedPreviewBlob(null);
  };

  const exportWrapped = async () => {
    if (!wrapped.data) return;
    setIsExportingWrapped(true);
    try {
      const blob = await renderWrappedCard(
        {
          year: wrapped.data.year,
          hoursWatchedLabel: hours(wrapped.data.minutes),
          moviesEpisodesLabel: `${t("stats.filmCount", { count: wrapped.data.movies })} · ${t("stats.episodeCount", { count: wrapped.data.episodes })}`,
          favouriteGenre: wrapped.data.favouriteGenre,
          activeDaysLabel: t("stats.activeDays", { count: wrapped.data.activeDays }),
          topTitles: wrapped.data.topTitles,
        },
        {
          brand: t("sidebar.brand.name"),
          tagline: t("sidebar.brand.tagline"),
          wrappedTitle: t("stats.wrapped", { year: wrapped.data.year }),
          favouriteGenreLabel: t("stats.favouriteGenre"),
        }
      );
      setWrappedPreviewBlob(blob);
      setWrappedPreviewUrl(URL.createObjectURL(blob));
    } catch (error) {
      logger.warn(`Wrapped export failed: ${error instanceof Error ? error.message : String(error)}`);
      toast({ description: displayMessage(error, t("stats.exportFailed")), variant: "error" });
    } finally {
      setIsExportingWrapped(false);
    }
  };

  const confirmExportWrapped = async () => {
    if (!wrappedPreviewBlob || !wrapped.data) return;
    setIsSavingWrapped(true);
    try {
      await downloadWrappedCard(wrappedPreviewBlob, wrapped.data.year);
      toast({ description: t("stats.exportSuccess"), variant: "success" });
      closeWrappedPreview();
    } catch (error) {
      if (error instanceof ShareCancelledError) return;
      logger.warn(`Wrapped export failed: ${error instanceof Error ? error.message : String(error)}`);
      toast({ description: displayMessage(error, t("stats.exportFailed")), variant: "error" });
    } finally {
      setIsSavingWrapped(false);
    }
  };

  // Pending before error, same order every other page's guard follows
  // (season-page.tsx, movie-detail-page.tsx, …) — an in-flight refetch after
  // a prior success should never flash the error branch.
  if (stats.isPending || wrapped.isPending) return <StatsSkeleton />;
  // Only the main stats query takes over the page: a failure of the chosen
  // year's Wrapped summary is shown inside the Wrapped card itself (below),
  // so the year switcher stays reachable to move to a year that does load.
  if (stats.isError) {
    return (
      <div className="space-y-8">
        <SectionHeader title={t("stats.title")} subtitle={t("stats.description")} icon={BarChart3} isPageTitle />
        <RemoteErrorState
          error={stats.error}
          onRetry={() => {
            void stats.refetch();
            void wrapped.refetch();
          }}
        />
      </div>
    );
  }

  const cards = [
    {
      label: t("stats.timeWatched"),
      value: formatWatchDurationBreakdown(stats.data.minutesWatched),
      icon: Clock,
      rolling: roll(stats.data.minutesWatched, formatWatchDurationBreakdown),
    },
    {
      label: t("stats.currentStreak"),
      value: t("stats.streakDays", { count: stats.data.currentStreakDays }),
      icon: Flame,
      rolling: roll(stats.data.currentStreakDays, (days) => t("stats.streakDays", { count: days })),
    },
    { label: t("stats.averageRating"), value: stats.data.averageUserRating?.toFixed(1) ?? "—", icon: Star },
    {
      label: t("stats.libraryCompleted"),
      value: `${stats.data.libraryCompletionPercent}%`,
      icon: BarChart3,
      rolling: roll(stats.data.libraryCompletionPercent, (percent) => `${percent}%`),
    },
  ];
  const comparison = monthOverMonthComparison(stats.data.monthlyActivity);
  // keepPreviousData keeps the prior year's summary on screen while a newly
  // selected year loads: comparing placeholder data would put the delta
  // against the wrong years, so it is shown only once both queries are real.
  const yearComparison =
    wrapped.data && !wrapped.isPlaceholderData && !previousYearWrapped.isPlaceholderData
      ? yearOverYearComparison(wrapped.data, previousYearWrapped.data)
      : null;

  const availableYears = yearlyActivity.data?.map((bucket) => bucket.year) ?? [];
  const minYear = availableYears.length ? Math.min(...availableYears, currentYear) : currentYear;
  const canGoToPreviousYear = selectedYear > minYear;
  const canGoToNextYear = selectedYear < currentYear;

  return (
    <div className={cn("space-y-8", FADE_IN_CLASSNAME)}>
      <SectionHeader title={t("stats.title")} subtitle={t("stats.description")} icon={BarChart3} isPageTitle />
      <section
        className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4 animate-in"
        style={{ animationDelay: `${staggerDelayMs(1)}ms` }}
      >
        {cards.map(({ label, value, icon, rolling }) => (
          <StatCard key={label} boxed icon={icon} label={label} value={String(value)} rolling={rolling} />
        ))}
      </section>

      {/* Films and Series get their own grouped cards instead of being
          interleaved with type-agnostic stats above — the count and watch
          time for each type were already computed separately by the backend
          (StatsTotals.movie/episodeMinutesWatched), just never presented
          that way. Replaces the old single "Movies vs. series" ratio bar. */}
      <section className="grid gap-4 sm:grid-cols-2 animate-in" style={{ animationDelay: `${staggerDelayMs(2)}ms` }}>
        <div>
          <SectionHeader title={t("stats.filmsSection")} size="sub" headingLevel={2} />
          <div className="mt-3 grid gap-3 sm:grid-cols-2">
            <StatCard
              boxed
              icon={Film}
              label={t("stats.moviesWatched")}
              value={String(stats.data.moviesWatched)}
              rolling={roll(stats.data.moviesWatched)}
            />
            <StatCard
              boxed
              icon={Clock}
              label={t("stats.timeWatchedMovies")}
              value={formatWatchDurationBreakdown(stats.data.movieMinutesWatched)}
              rolling={roll(stats.data.movieMinutesWatched, formatWatchDurationBreakdown)}
            />
          </div>
        </div>
        <div>
          <SectionHeader title={t("stats.seriesSection")} size="sub" headingLevel={2} />
          <div className="mt-3 grid gap-3 sm:grid-cols-2">
            <StatCard
              boxed
              icon={Tv}
              label={t("stats.episodesWatched")}
              value={String(stats.data.episodesWatched)}
              rolling={roll(stats.data.episodesWatched)}
            />
            <StatCard
              boxed
              icon={Clock}
              label={t("stats.timeWatchedEpisodes")}
              value={formatWatchDurationBreakdown(stats.data.episodeMinutesWatched)}
              rolling={roll(stats.data.episodeMinutesWatched, formatWatchDurationBreakdown)}
            />
            <div className="sm:col-span-2">
              <StatCard
                boxed
                icon={Hourglass}
                label={t("stats.catchUpBacklog")}
                value={catchUp ? formatWatchDurationBreakdown(catchUp.minutes) : "—"}
                helper={
                  catchUp
                    ? t(
                        catchUp.approximate || catchUp.partial
                          ? "stats.catchUpBacklogApproximate"
                          : "stats.catchUpBacklogSeries",
                        { count: catchUp.series }
                      )
                    : catchUpLoading || trackedSeriesQuery.isPending
                      ? t("common.loading")
                      : t("stats.catchUpBacklogNone")
                }
              />
            </div>
          </div>
        </div>
      </section>

      <section className="animate-in" style={{ animationDelay: `${staggerDelayMs(3)}ms` }}>
        <SectionHeader title={t("stats.records")} size="sub" headingLevel={2} />
        <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
          <StatCard
            boxed
            icon={Trophy}
            label={t("stats.longestStreak")}
            value={t("stats.streakDays", { count: stats.data.longestStreakDays })}
          />
          <StatCard
            boxed
            icon={Popcorn}
            label={t("stats.biggestBinge")}
            value={
              stats.data.biggestBingeDay ? t("stats.watchCount", { count: stats.data.biggestBingeDay.count }) : "—"
            }
            helper={stats.data.biggestBingeDay ? formatDate(stats.data.biggestBingeDay.day) : undefined}
          />
          <Panel asChild className="min-w-0">
            <article>
              <Repeat className="size-5 text-primary" />
              <p className="mt-4 text-body-sm text-muted-foreground">{t("stats.mostRewatched")}</p>
              {stats.data.mostRewatchedTitle ? (
                <>
                  <p
                    className="mt-1 truncate font-display text-heading-md font-bold"
                    title={stats.data.mostRewatchedTitle.title}
                  >
                    {stats.data.mostRewatchedTitle.title}
                  </p>
                  <p className="mt-1 text-caption text-muted-foreground">
                    {t("stats.rewatchCount", { count: stats.data.mostRewatchedTitle.count })}
                  </p>
                </>
              ) : (
                <p className="mt-1 font-display text-page-title font-bold">—</p>
              )}
            </article>
          </Panel>
          <StatCard
            boxed
            icon={ThumbsUp}
            label={t("stats.favouriteGenreByRating")}
            value={stats.data.favouriteGenreByRating ?? "—"}
          />
        </div>
      </section>

      <div className="grid gap-4 lg:grid-cols-2 animate-in" style={{ animationDelay: `${staggerDelayMs(4)}ms` }}>
        <MonthlyRecapSection />
        <RewatchAnalyticsSection />
      </div>

      {comparison ? (
        <section className="animate-in" style={{ animationDelay: `${staggerDelayMs(5)}ms` }}>
          <SectionHeader title={t("stats.thisMonth")} size="sub" headingLevel={2} />
          <div className="grid gap-3 sm:grid-cols-2">
            <StatCard
              boxed
              label={t("stats.watchesThisMonth")}
              value={String(comparison.current.count)}
              helper={<DeltaBadge delta={comparison.countDelta} formatValue={(value) => String(value)} />}
            />
            <StatCard
              boxed
              label={t("stats.timeThisMonth")}
              value={hours(comparison.current.minutes)}
              helper={<DeltaBadge delta={comparison.minutesDelta} formatValue={hours} />}
            />
          </div>
        </section>
      ) : null}

      {forecast.data && forecast.data.backlogEpisodes > 0 ? (
        <section className="animate-in" style={{ animationDelay: `${staggerDelayMs(6)}ms` }}>
          <SectionHeader title={t("stats.forecast")} size="sub" headingLevel={2} />
          <div className="grid gap-3 sm:grid-cols-3">
            <StatCard
              boxed
              icon={Hourglass}
              label={t("stats.timeToWatch")}
              value={hours(forecast.data.backlogMinutes)}
              helper={t("stats.backlogEpisodes", { count: forecast.data.backlogEpisodes })}
            />
            <StatCard
              boxed
              icon={Gauge}
              label={t("stats.pacePerWeek")}
              value={String(forecast.data.episodesPerWeek)}
              helper={t("stats.paceBasis")}
            />
            <Panel asChild tone="highlight">
              <article>
                <CalendarCheck className="size-5 text-primary" />
                <p className="mt-4 text-body-sm text-muted-foreground">{t("stats.catchUpBy")}</p>
                <p className="mt-1 font-display text-page-title font-bold">
                  {forecast.data.catchUpDate ? formatDate(forecast.data.catchUpDate) : "—"}
                </p>
                <p className="mt-1 text-caption text-muted-foreground">{t("stats.paceBasis")}</p>
              </article>
            </Panel>
          </div>
        </section>
      ) : null}

      <Panel className="animate-in" style={{ animationDelay: `${staggerDelayMs(7)}ms` }}>
        <SectionHeader title={t("stats.activity12Months")} size="sub" headingLevel={2} />
        <ActivityBarChart
          data={stats.data.monthlyActivity.map((month) => ({ label: month.month.slice(5), value: month.count }))}
          tooltipLabel={t("stats.watches")}
          highlightLast
        />
        {/* div carries sr-only, not the table — a table's default auto
            layout ignores width:1px/height:1px and sizes to its content
            regardless, so the "invisible" table's full rendered height was
            still counted in the page's scrollable area. */}
        <div className="sr-only">
          <table>
            <caption>{t("stats.activity12Months")}</caption>
            <thead>
              <tr>
                <th scope="col">{t("stats.month")}</th>
                <th scope="col">{t("stats.watches")}</th>
              </tr>
            </thead>
            <tbody>
              {stats.data.monthlyActivity.map((month) => (
                <tr key={month.month}>
                  <td>{monthLabel(month.month)}</td>
                  <td>{month.count}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Panel>

      {yearlyActivity.data && yearlyActivity.data.length ? (
        <Panel className="animate-in" style={{ animationDelay: `${staggerDelayMs(8)}ms` }}>
          <SectionHeader title={t("stats.activityByYear")} size="sub" headingLevel={2} />
          <ActivityBarChart
            data={yearlyActivity.data.map((bucket) => ({
              label: String(bucket.year),
              value: bucket.moviesWatched + bucket.episodesWatched,
            }))}
            tooltipLabel={t("stats.watches")}
            highlightLast
          />
          <div className="sr-only">
            <table>
              <caption>{t("stats.activityByYear")}</caption>
              <thead>
                <tr>
                  <th scope="col">{t("stats.year")}</th>
                  <th scope="col">{t("stats.watches")}</th>
                </tr>
              </thead>
              <tbody>
                {yearlyActivity.data.map((bucket) => (
                  <tr key={bucket.year}>
                    <td>{bucket.year}</td>
                    <td>{bucket.moviesWatched + bucket.episodesWatched}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Panel>
      ) : null}

      <Panel className="animate-in" style={{ animationDelay: `${staggerDelayMs(9)}ms` }}>
        <SectionHeader
          title={t("stats.heatmap.title")}
          subtitle={t("stats.heatmap.description")}
          size="sub"
          headingLevel={2}
        />
        <ViewingHeatmap data={stats.data.heatmap} />
      </Panel>

      {wrapped.data ? (
        <Panel className="animate-in" style={{ animationDelay: `${staggerDelayMs(10)}ms` }}>
          <SectionHeader
            title={t("stats.yearCalendar.title", { year: wrapped.data.year })}
            subtitle={t("stats.yearCalendar.description")}
            size="sub"
            headingLevel={2}
          />
          <div className="mt-4">
            <YearActivityCalendar year={wrapped.data.year} dailyCounts={wrapped.data.dailyCounts} />
          </div>
        </Panel>
      ) : null}

      <div className="animate-in" style={{ animationDelay: `${staggerDelayMs(11)}ms` }}>
        <RatingDistributionSection />
      </div>

      <div className="animate-in" style={{ animationDelay: `${staggerDelayMs(11)}ms` }}>
        <PeopleStatsSection />
      </div>

      <div className="animate-in" style={{ animationDelay: `${staggerDelayMs(12)}ms` }}>
        <WatchMilestonesSection />
      </div>

      <section className="grid gap-4 lg:grid-cols-2 animate-in" style={{ animationDelay: `${staggerDelayMs(13)}ms` }}>
        <Panel asChild className="min-w-0">
          <article>
            <SectionHeader title={t("stats.favouriteGenres")} size="sub" headingLevel={2} />
            <ActivityBarChart
              data={stats.data.favouriteGenres.map((genre) => ({ label: genre.name, value: genre.count }))}
              tooltipLabel={t("stats.titles")}
            />
            <div className="sr-only">
              <table>
                <caption>{t("stats.favouriteGenres")}</caption>
                <thead>
                  <tr>
                    <th scope="col">{t("media.genres")}</th>
                    <th scope="col">{t("stats.titles")}</th>
                  </tr>
                </thead>
                <tbody>
                  {stats.data.favouriteGenres.map((genre) => (
                    <tr key={genre.name}>
                      <td>{genre.name}</td>
                      <td>{genre.count}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </article>
        </Panel>
        <Panel asChild tone="highlight" className="min-w-0">
          <article>
            <div className="flex items-center justify-between gap-2">
              <p className="text-caption font-semibold uppercase tracking-widest text-primary">
                {t("stats.wrapped", { year: wrapped.data?.year ?? selectedYear })}
              </p>
              <div className="flex items-center gap-1">
                <IconTooltip label={t("stats.exportWrapped")}>
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon"
                    aria-label={t("stats.exportWrapped")}
                    disabled={isExportingWrapped || !wrapped.data}
                    onClick={() => void exportWrapped()}
                  >
                    <Download className="size-4" />
                  </Button>
                </IconTooltip>
                <IconTooltip label={t("stats.previousYear")}>
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon"
                    aria-label={t("stats.previousYear")}
                    disabled={!canGoToPreviousYear}
                    onClick={() => setSelectedYear((year) => year - 1)}
                  >
                    <ChevronLeft className="size-4" />
                  </Button>
                </IconTooltip>
                {/* The year itself, not just the chevrons either side of it —
                    a bare "‹ ›" pair read as barely a control at all. */}
                <span className="min-w-[3ch] text-center font-display text-body-sm font-bold tabular-nums">
                  {selectedYear}
                </span>
                <IconTooltip label={t("stats.nextYear")}>
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon"
                    aria-label={t("stats.nextYear")}
                    disabled={!canGoToNextYear}
                    onClick={() => setSelectedYear((year) => year + 1)}
                  >
                    <ChevronRight className="size-4" />
                  </Button>
                </IconTooltip>
              </div>
            </div>
            {wrapped.data ? (
              <>
                <div className="mt-3 flex flex-wrap items-baseline gap-x-2 gap-y-1">
                  <p className="font-display text-display-title font-bold">
                    {formatWatchDurationBreakdown(wrapped.data.minutes)}
                  </p>
                  {yearComparison ? (
                    <DeltaBadge delta={yearComparison.minutesDelta} formatValue={hours} period="year" />
                  ) : null}
                </div>
                <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
                  <p className="text-body-sm text-muted-foreground">
                    {t("stats.activeDays", { count: wrapped.data.activeDays })}
                  </p>
                  {yearComparison ? (
                    <DeltaBadge
                      delta={yearComparison.activeDaysDelta}
                      formatValue={(value) => String(value)}
                      period="year"
                    />
                  ) : null}
                </div>
                <div className="mt-4 grid gap-2 text-body-sm">
                  <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
                    <p>
                      {t("stats.filmCount", { count: wrapped.data.movies })} ·{" "}
                      {t("stats.episodeCount", { count: wrapped.data.episodes })}
                    </p>
                    {yearComparison ? (
                      <DeltaBadge
                        delta={yearComparison.countDelta}
                        formatValue={(value) => String(value)}
                        period="year"
                      />
                    ) : null}
                  </div>
                  <p>
                    {t("stats.favouriteGenre")} <strong>{wrapped.data.favouriteGenre ?? "—"}</strong>
                  </p>
                  {wrapped.data.topTitles.map((item, index) => (
                    <p key={item.title} className="min-w-0 truncate" title={item.title}>
                      {index + 1}. {item.title} · {t("stats.watchCount", { count: item.count })}
                    </p>
                  ))}
                </div>
              </>
            ) : (
              <RemoteErrorState error={wrapped.error} onRetry={() => void wrapped.refetch()} />
            )}
          </article>
        </Panel>
      </section>

      <ExportPreviewDialog
        open={isExportingWrapped || wrappedPreviewUrl !== null}
        onOpenChange={(open) => !open && closeWrappedPreview()}
        title={t("stats.exportPreviewTitle")}
        imageUrl={wrappedPreviewUrl}
        isConfirming={isSavingWrapped}
        onConfirm={() => void confirmExportWrapped()}
      />
    </div>
  );
}

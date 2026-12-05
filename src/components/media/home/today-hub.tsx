import { defaultPreferences } from "@/shared/constants/preferences-schema";
import { useEffect, useMemo, type ComponentProps } from "react";
import { useTranslation } from "react-i18next";
import { Link } from "@tanstack/react-router";
import { Clock, Compass } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Panel } from "@/components/ui/panel";
import { toast } from "@/components/ui/use-toast";
import { EmptyState } from "@/components/states/empty-state";
import { PartialErrorState } from "@/components/states/partial-error-state";
import { SectionHeader } from "@/components/media/primitives/section-header";
import { WatchNextSection } from "@/components/media/tracking/watch-next-section";
import { UpNextSection } from "@/components/media/home/up-next-section";
import { NewEpisodesSection } from "@/components/media/home/new-episodes-section";
import { AvailableNowSection } from "@/components/media/home/available-now-section";
import { AlertsSection } from "@/components/media/home/alerts-section";
import { WatchTonightTeaserSection } from "@/components/media/home/watch-tonight-teaser-section";
import { PersonalizedRecommendationSection } from "@/components/media/home/personalized-recommendation-section";
import { NeedsAttentionSection } from "@/components/media/home/needs-attention-section";
import { selectBacklogSeries } from "@/components/media/home/select-backlog-series";
import { selectStalledSeries } from "@/components/media/home/select-stalled-series";
import { useTrackedSeries } from "@/features/progress/use-progress";
import { summarizeCatchUpBacklog, useTodayHubEpisodes } from "@/features/progress/use-watch-next";
import { formatWatchDurationBreakdown } from "@/shared/utils/format";
import { useAvailabilityStatus } from "@/features/availability/use-availability-alerts";
import { useWatchTonightPicks } from "@/features/watch-tonight/use-watch-tonight";
import { useLibraryStatusCounts, useSetLibraryStatus } from "@/features/library/use-library";
import { useStalePlannedItems } from "@/features/library/use-stale-planned-items";
import { useStalledSeries } from "@/features/progress/use-stalled-series";
import { usePreferences } from "@/features/preferences/use-preferences";
import { useBecauseYouLiked } from "@/features/media/use-because-you-liked";
import { useFavouriteGenreRail } from "@/components/media/detail/use-favourite-genre-rail";
import { usePeopleYouWatch } from "@/features/media/use-people-you-watch";
import { logger } from "@/shared/lib/logger";
import { errorMessage } from "@/shared/lib/errors";
import type { Movie, Series } from "@/types/media";

// Dashboard cards stay compact — a handful of rows each, with the full
// underlying page (Library, Tracking, Watch Tonight) one click away for
// anything past this cap. Mirrors PICKS_PER_TYPE's reasoning in
// watch-tonight-service.ts.
const CARD_ROW_LIMIT = 4;
const WATCH_TONIGHT_TEASER_LIMIT = 3;

/**
 * The Today Hub — "what does CineTrack want to show me today?" Generalizes
 * the page's former "For You" panel (see home-page.tsx's git history) from
 * 4 personalized rails to the full set of daily-relevant capabilities,
 * each already backed by an existing feature; this component is the one
 * place that composes all of their hooks so every card below stays a plain,
 * prop-driven presentational component (same split WatchNextSection/
 * PeopleYouWatchRails already used).
 */
export function TodayHub({ index, id }: { index: number; id?: string }) {
  const { t } = useTranslation();
  const trackedSeriesQuery = useTrackedSeries();
  const trackedSeries = useMemo(() => trackedSeriesQuery.data ?? [], [trackedSeriesQuery.data]);
  const episodes = useTodayHubEpisodes(trackedSeries);
  const catchUp = useMemo(() => summarizeCatchUpBacklog(episodes.results), [episodes.results]);
  const availability = useAvailabilityStatus();
  const preferences = usePreferences();
  const hideWatched = preferences.data?.hideWatchedInDiscovery ?? defaultPreferences.hideWatchedInDiscovery;
  const watchTonight = useWatchTonightPicks({ hideWatched });
  // Two targeted reads instead of the whole library: the per-status totals
  // (is the library empty?) and the first few planned titles untouched for a
  // month, both computed in SQL.
  const libraryCounts = useLibraryStatusCounts();
  const stalePlanned = useStalePlannedItems(CARD_ROW_LIMIT);
  const stalledSeries = useStalledSeries();
  const libraryStatus = useSetLibraryStatus();
  const becauseYouLiked = useBecauseYouLiked();
  const favouriteGenreRail = useFavouriteGenreRail();
  const peopleYouWatch = usePeopleYouWatch();

  const backlog = useMemo(
    () => selectBacklogSeries(trackedSeries, episodes.results),
    [trackedSeries, episodes.results]
  );
  const stale = useMemo(() => stalePlanned.data ?? [], [stalePlanned.data]);
  // A stalled series already has its own row, with the actions: it must not
  // also show up as a plain backlog row.
  const stalled = useMemo(
    () => selectStalledSeries(stalledSeries.data ?? [], episodes.results),
    [stalledSeries.data, episodes.results]
  );
  const backlogNotStalled = useMemo(() => {
    const stalledIds = new Set(stalled.map(({ entry }) => entry.item.mediaId));
    return backlog.filter(({ series }) => !stalledIds.has(series.seriesId));
  }, [backlog, stalled]);

  const teaserItems = useMemo<Array<Movie | Series>>(
    () =>
      [...(watchTonight.data?.movies ?? []), ...(watchTonight.data?.series ?? [])].slice(0, WATCH_TONIGHT_TEASER_LIMIT),
    [watchTonight.data]
  );

  // Best-effort dashboard cards, same convention as WeeklyAgendaSection:
  // a failed secondary fetch hides that one card rather than the whole
  // page, but the failure is still logged, never swallowed outright.
  useEffect(() => {
    if (episodes.isError) logger.warn("[today-hub] Episode resolution failed for one or more tracked series");
  }, [episodes.isError]);
  useEffect(() => {
    if (availability.isError) logger.warn("[today-hub] Availability status failed to load");
  }, [availability.isError]);
  useEffect(() => {
    if (watchTonight.isError)
      logger.warn(`[today-hub] Watch Tonight teaser failed: ${errorMessage(watchTonight.error)}`);
  }, [watchTonight.isError, watchTonight.error]);

  // ...and the user gets told too, not just the log. Hiding a card on
  // failure is fine; hiding it *silently* is what makes a partial outage
  // read as "you have nothing today". One combined note rather than three:
  // neither useTodayHubEpisodes nor useAvailabilityStatus exposes a
  // refetch, so this is the plain inline variant with no retry action —
  // the underlying queries retry on their own next invalidation.
  useEffect(() => {
    if (stalePlanned.isError)
      logger.warn(`[today-hub] Stale planned titles failed: ${errorMessage(stalePlanned.error)}`);
  }, [stalePlanned.isError, stalePlanned.error]);
  useEffect(() => {
    if (stalledSeries.isError) logger.warn(`[today-hub] Stalled series failed: ${errorMessage(stalledSeries.error)}`);
  }, [stalledSeries.isError, stalledSeries.error]);
  const hasPartialFailure =
    episodes.isError || availability.isError || watchTonight.isError || stalePlanned.isError || stalledSeries.isError;

  // The failure toast comes from the app-wide MutationCache handler; this only
  // logs and keeps the rejection from escaping the click handler.
  const moveStalledSeries: ComponentProps<typeof NeedsAttentionSection>["onSetStalledStatus"] = (item, status) => {
    libraryStatus
      .setStatus({ item, status })
      .then(() =>
        toast({
          description: t(status === "paused" ? "home.needsAttentionPaused" : "home.needsAttentionDropped", {
            title: item.title,
          }),
        })
      )
      .catch((error: unknown) => {
        logger.error(`[today-hub] Moving ${item.title} to ${status} failed: ${errorMessage(error)}`);
      });
  };

  const hasRecommendationContent =
    (Boolean(becauseYouLiked.seedTitle) && becauseYouLiked.items.length > 0) ||
    (Boolean(favouriteGenreRail.genre) && favouriteGenreRail.items.length > 0) ||
    (Boolean(peopleYouWatch.topDirector) && peopleYouWatch.directorItems.length > 0) ||
    (Boolean(peopleYouWatch.topActor) && peopleYouWatch.actorItems.length > 0);

  const hasHubContent =
    episodes.continueWatching.length > 0 ||
    episodes.upNext.length > 0 ||
    episodes.newEpisodes.length > 0 ||
    availability.availableNow.length > 0 ||
    availability.pending.length > 0 ||
    teaserItems.length > 0 ||
    hasRecommendationContent ||
    backlog.length > 0 ||
    stalled.length > 0 ||
    stale.length > 0;

  // Distinguishes "brand new install, nothing tracked yet" from "caught up
  // with everything" — an experienced user with an empty backlog shouldn't
  // get told to go add a first show, so this only fires once the library
  // and tracked-series reads have actually settled, not while still loading.
  const libraryIsEmpty = libraryCounts.data
    ? libraryCounts.data.planned +
        libraryCounts.data.watching +
        libraryCounts.data.paused +
        libraryCounts.data.completed +
        libraryCounts.data.dropped ===
      0
    : false;
  const isNewUser =
    libraryCounts.isSuccess && !trackedSeriesQuery.isPending && libraryIsEmpty && trackedSeries.length === 0;

  // A total secondary-fetch outage would otherwise empty every card and
  // take the whole hub down with it, wordlessly — keep it mounted so the
  // note below is actually reachable.
  if (!hasHubContent && !hasPartialFailure) {
    if (!isNewUser) return null;
    return (
      <section id={id} className="scroll-mt-28">
        <SectionHeader title={t("home.todayHubTitle")} subtitle={t("home.todayHubSubtitle")} index={index} />
        <Panel tone="highlight">
          <EmptyState
            icon={Compass}
            title={t("home.todayHubEmptyTitle")}
            description={t("home.todayHubEmptyDesc")}
            action={
              <Button asChild>
                <Link to="/search">{t("home.todayHubEmptyCta")}</Link>
              </Button>
            }
          />
        </Panel>
      </section>
    );
  }

  return (
    <section id={id} className="scroll-mt-28">
      <SectionHeader title={t("home.todayHubTitle")} subtitle={t("home.todayHubSubtitle")} index={index} />
      <Panel tone="highlight" className="space-y-8">
        {catchUp ? (
          <p className="flex items-center gap-2 text-body-sm text-muted-foreground">
            <Clock className="size-4 shrink-0 text-primary" aria-hidden="true" />
            {t(catchUp.approximate || catchUp.partial ? "home.catchUpBacklogApproximate" : "home.catchUpBacklog", {
              duration: formatWatchDurationBreakdown(catchUp.minutes),
              count: catchUp.series,
            })}
          </p>
        ) : null}
        <NewEpisodesSection entries={episodes.newEpisodes.slice(0, CARD_ROW_LIMIT)} />
        {episodes.continueWatching.length > 0 ? (
          <WatchNextSection entries={episodes.continueWatching.slice(0, CARD_ROW_LIMIT)} index={0} size="sub" />
        ) : null}
        <UpNextSection entries={episodes.upNext.slice(0, CARD_ROW_LIMIT)} />
        <AvailableNowSection statuses={availability.availableNow.slice(0, CARD_ROW_LIMIT)} />
        <AlertsSection statuses={availability.pending.slice(0, CARD_ROW_LIMIT)} />
        <WatchTonightTeaserSection items={teaserItems} />
        <PersonalizedRecommendationSection
          becauseYouLiked={becauseYouLiked}
          favouriteGenreRail={favouriteGenreRail}
          peopleYouWatch={peopleYouWatch}
        />
        <NeedsAttentionSection
          stalled={stalled.slice(0, CARD_ROW_LIMIT)}
          backlog={backlogNotStalled.slice(0, CARD_ROW_LIMIT)}
          stale={stale.slice(0, CARD_ROW_LIMIT)}
          isUpdatingStalled={libraryStatus.isSaving}
          onSetStalledStatus={moveStalledSeries}
        />
        {hasPartialFailure ? <PartialErrorState message={t("home.todayHubPartialError")} /> : null}
      </Panel>
    </section>
  );
}

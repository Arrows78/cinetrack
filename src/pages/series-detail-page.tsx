import { useEffect, useMemo, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { useParams, useSearch } from "@tanstack/react-router";
import { TriangleAlert } from "lucide-react";
import { ConfirmUnmarkDialog } from "@/components/media/tracking/confirm-unmark-dialog";
import type { Season } from "@/types/media";
import { AvailabilityAlertButton } from "@/components/media/detail/availability-alert-button";
import { ProviderAvailability } from "@/components/media/detail/provider-availability";
import { RecommendationsPanel } from "@/components/media/detail/recommendations-panel";
import { TrailerPanel } from "@/components/media/detail/trailer-panel";
import { LibraryEditor } from "@/components/library/library-editor";
import { CastList } from "@/components/media/detail/cast-list";
import { CatalogMetadataSync } from "@/components/media/detail/catalog-metadata-sync";
import { ImdbLink } from "@/components/media/detail/imdb-link";
import { KeywordChips } from "@/components/media/detail/keyword-chips";
import { MediaGallery } from "@/components/media/detail/media-gallery";
import { ReviewsPanel } from "@/components/media/detail/reviews-panel";
import { MediaDetailsHero } from "@/components/media/detail/media-details-hero";
import { NextEpisodeCard } from "@/components/media/tracking/next-episode-card";
import { ShareButton } from "@/components/media/detail/share-button";
import { ExportSeriesButton } from "@/components/media/detail/export-series-button";
import { ProgressBar } from "@/components/media/primitives/progress-bar";
import { Badge } from "@/components/ui/badge";
import { Panel } from "@/components/ui/panel";
import { Skeleton } from "@/components/ui/skeleton";
import { SectionNav } from "@/components/ui/section-nav";
import { SeasonAccordion } from "@/components/media/detail/season-accordion";
import { SectionHeader } from "@/components/media/primitives/section-header";
import { SeenToggle } from "@/components/media/tracking/seen-toggle";
import { WatchHistoryPanel } from "@/components/media/activity/watch-history-panel";
import { AddToLibraryButton } from "@/components/media/tracking/add-to-library-button";
import { FavouriteButton } from "@/components/media/tracking/favourite-button";
import { HeroSkeleton } from "@/components/states/loading-skeletons";
import { PartialErrorState } from "@/components/states/partial-error-state";
import { DegradedModeBadge } from "@/components/states/degraded-mode-badge";
import { RemoteErrorState } from "@/components/states/remote-error-state";
import { isDegradedRemoteError } from "@/shared/lib/errors";
import { EmptyState } from "@/components/states/empty-state";
import { usePresentSectionIds } from "@/hooks/use-present-section-ids";
import { useImageCache } from "@/features/media/use-image-cache";
import { tmdbStatusLabel } from "@/shared/utils/tmdb-status";
import { formatRelativeCountdown, formatRuntime } from "@/shared/utils/format";
import {
  calculateSeriesProgress,
  getNextEpisode,
  remainingWatchTime,
  useEpisodeProgress,
  useRefreshTrackedSeriesStatus,
  useTrackedSeries,
} from "@/features/progress/use-progress";
import { useSeriesDetails, useSeriesSeasons } from "@/features/media/use-media";
import { cn } from "@/shared/lib/cn";
import { FADE_IN_CLASSNAME } from "@/shared/motion/tokens";

const SERIES_INFO_ID = "series-info";
const SERIES_CAST_ID = "series-cast";
const SERIES_GALLERY_ID = "series-gallery";
const SERIES_TRAILER_ID = "series-trailer";
const SERIES_PROVIDERS_ID = "series-providers";
const SERIES_SEASONS_ID = "series-seasons";
const SERIES_HISTORY_ID = "series-history";
const SERIES_REVIEWS_ID = "series-reviews";
const SERIES_RECOMMENDATIONS_ID = "series-recommendations";

export function SeriesDetailPage() {
  const { t } = useTranslation();
  const { seriesId } = useParams({ from: "/series/$seriesId" });
  const { season: initialOpenSeason } = useSearch({ from: "/series/$seriesId" });
  const id = Number(seriesId);
  const seriesQuery = useSeriesDetails(id);
  const progressQuery = useEpisodeProgress(id);
  const progressUnavailable = progressQuery.isPending || progressQuery.isError;
  useImageCache([seriesQuery.data?.posterPath, seriesQuery.data?.backdropPath], ["w500", "original"]);
  const seasonNumbers = useMemo(
    () => (seriesQuery.data?.seasons ?? []).map((season) => season.seasonNumber).filter((number) => number > 0),
    [seriesQuery.data?.seasons]
  );
  const seasonQueries = useSeriesSeasons(id, seasonNumbers);
  const seasons = seasonQueries.map((query) => query.data).filter((season): season is Season => Boolean(season));
  const allSeasonsLoaded =
    seasonNumbers.length > 0 &&
    seasons.length === seasonNumbers.length &&
    seasonQueries.every((query) => !query.isPending && !query.isError);
  // Seasons arrive one request each: until they have, the aired/watched
  // counts below only cover some of the series, so nothing that says "caught
  // up" can be trusted yet.
  const seasonsPending = seasonNumbers.length > 0 && seasonQueries.some((query) => query.isPending);
  const [confirmingUnmark, setConfirmingUnmark] = useState(false);
  const progress = calculateSeriesProgress(id, seasons, progressQuery.data ?? []);
  // "Seen" once everything aired is watched — `completed` alone also needs
  // announced, unaired episodes, so a caught-up ongoing series showed
  // "mark as seen" and the click did nothing (only aired episodes get marked).
  const seriesSeen = progress.completed || (progress.isUpToDate && progress.watchedEpisodes > 0);
  const timeLeft = remainingWatchTime(seasons, progressQuery.data ?? [], seriesQuery.data?.runtime);
  // The card/row progress-bar color and episode count both read
  // tracked_series.status/total_episodes, a local cache that's only ever
  // written as a side effect of toggling an episode — a show nobody
  // re-toggles after it airs its finale (status) or after TMDB announces
  // more episodes (total_episodes, which a toggle only ever ratchets up)
  // keeps stale values forever otherwise. This page always has TMDB's
  // current status and announced episode total in hand, as does the Today
  // Hub. Persist that same total here: the aired-only progress denominator
  // below is for display and must never prematurely complete the library entry.
  const trackedSeriesQuery = useTrackedSeries();
  const refreshTrackedSeriesStatus = useRefreshTrackedSeriesStatus();
  useEffect(() => {
    const freshStatus = seriesQuery.data?.status;
    const tracked = trackedSeriesQuery.data?.find((item) => item.seriesId === id);
    if (!freshStatus || !tracked) return;
    const catalogueTotal = seriesQuery.data?.numberOfEpisodes;
    const freshTotalEpisodes = catalogueTotal && catalogueTotal > 0 ? catalogueTotal : null;
    if (tracked.status === freshStatus && (freshTotalEpisodes === null || tracked.totalEpisodes === freshTotalEpisodes))
      return;
    void refreshTrackedSeriesStatus({ seriesId: id, status: freshStatus, totalEpisodes: freshTotalEpisodes });
  }, [
    seriesQuery.data?.status,
    trackedSeriesQuery.data,
    id,
    refreshTrackedSeriesStatus,
    seriesQuery.data?.numberOfEpisodes,
  ]);
  // In-page jump nav for the sections below the hero (see SectionNav) — each
  // candidate can render nothing of its own accord (no trailer, no reviews,
  // …), so the nav only lists whichever of them actually mounted, same
  // pattern as home-page.tsx's own candidateNavSections.
  const contentRef = useRef<HTMLDivElement>(null);
  const candidateNavSections = [
    { id: SERIES_INFO_ID, label: t("series.seriesInfo") },
    { id: SERIES_CAST_ID, label: t("media.cast") },
    { id: SERIES_GALLERY_ID, label: t("media.gallery") },
    { id: SERIES_TRAILER_ID, label: t("media.trailer") },
    { id: SERIES_PROVIDERS_ID, label: t("media.whereToWatch") },
    { id: SERIES_SEASONS_ID, label: t("series.seasonsAndEpisodes") },
    { id: SERIES_HISTORY_ID, label: t("media.watchHistoryTitle") },
    { id: SERIES_REVIEWS_ID, label: t("media.reviews") },
    { id: SERIES_RECOMMENDATIONS_ID, label: t("media.similarSuggestions") },
  ];
  const presentSectionIds = usePresentSectionIds(
    candidateNavSections.map((section) => section.id),
    contentRef
  );
  const navItems = candidateNavSections.filter((section) => presentSectionIds.includes(section.id));
  // A malformed/non-numeric :seriesId never becomes a valid query (see
  // useSeriesDetails' `enabled: Number.isFinite(seriesId)`) — that used to
  // fall through every check below to a bare `return null`, a permanently
  // blank page with no loading indicator and no error message. Catching it
  // explicitly, before ever touching the query's pending state, means this
  // page is never blank: it's the skeleton, a real error, or the content.
  if (!Number.isFinite(id)) {
    return (
      <EmptyState isPageTitle icon={TriangleAlert} title={t("pages.notFound")} description={t("pages.notFoundDesc")} />
    );
  }
  // isPending (not isLoading): in TanStack Query v5, isLoading is
  // `isPending && isFetching`, which is false for a query that's pending
  // but not actively fetching — briefly true while routing settles on a
  // fast series-to-series navigation. isPending alone covers "no data yet"
  // unconditionally, so this never falls through to the same blank-page gap.
  if (seriesQuery.isPending) return <HeroSkeleton />;
  // See movie-detail-page.tsx's equivalent guard for why this is two
  // separate checks rather than one combined condition (TS narrowing).
  if (seriesQuery.isError && !seriesQuery.isRefetchError) {
    return <RemoteErrorState isPageTitle error={seriesQuery.error} onRetry={() => void seriesQuery.refetch()} />;
  }
  if (seriesQuery.isRefetchError && !isDegradedRemoteError(seriesQuery.error)) {
    return <RemoteErrorState isPageTitle error={seriesQuery.error} onRetry={() => void seriesQuery.refetch()} />;
  }
  const series = seriesQuery.data;
  const failedSeasonQueries = seasonQueries.filter((query) => query.isError);
  const nextEpisode = getNextEpisode(seasons, progressQuery.data ?? []);

  return (
    <div ref={contentRef} className={cn("space-y-8", FADE_IN_CLASSNAME)}>
      {seriesQuery.isRefetchError ? <DegradedModeBadge /> : null}
      <SectionNav items={navItems} ariaLabel={t("series.navSectionsLabel")} />
      <MediaDetailsHero
        media={series}
        actions={
          <>
            <AddToLibraryButton media={series} />
            <FavouriteButton media={series} />
            <AvailabilityAlertButton media={series} />
            <ShareButton media={series} />
            <ExportSeriesButton media={series} episodeProgress={progressQuery.data ?? []} />
          </>
        }
        extra={
          <div className="flex flex-col gap-2">
            <SeenToggle
              seen={seriesSeen}
              disabled={progressQuery.isSaving || progressUnavailable || !allSeasonsLoaded}
              onToggle={() => {
                // Unwatching deletes each episode's own rating and watch date,
                // so it asks first (see ConfirmUnmarkDialog).
                if (seriesSeen) setConfirmingUnmark(true);
                else void progressQuery.markSeriesSeen({ series, seasons, watched: true });
              }}
              celebrateOnSeen
            />
            {/* progressQuery failing falls back to an empty watched list (see
                `progress` above), which would otherwise show every episode as
                unwatched — disabling the bulk "mark whole series seen" toggle
                keeps that wrong read from being written back as if it were
                real, same guard movie-detail-page.tsx applies to its own
                single seen toggle. */}
            {progressQuery.isError ? (
              <PartialErrorState
                message={t("media.seenStatusUnavailable")}
                onRetry={() => void progressQuery.refetch()}
              />
            ) : null}
          </div>
        }
      />
      {seasonsPending ? (
        <Skeleton role="status" aria-label={t("media.seasonsLoading")} className="h-28" />
      ) : !progressUnavailable && allSeasonsLoaded ? (
        // A season that failed to load can hide the very episode that is next:
        // "all up to date" would then be a guess, so the card stays away and
        // the seasons section below says what went wrong.
        <NextEpisodeCard
          episode={nextEpisode}
          emptyReason={progress.totalEpisodes === 0 ? "nothingAired" : undefined}
          isSaving={progressQuery.isSaving}
          onWatched={(episode, note) => void progressQuery.toggleEpisodeSeen({ series, episode, watched: true, note })}
        />
      ) : null}
      {/* Right after the hero, not after gallery/trailer/availability below —
          this is the most frequent action on the page (status, personal
          rating, tags), it shouldn't need a long scroll to reach. */}
      <LibraryEditor media={series} />
      <section id={SERIES_INFO_ID} className="scroll-mt-28 grid gap-4 lg:grid-cols-[1.2fr_0.8fr]">
        <Panel tone="subtle" className="p-6">
          <SectionHeader title={t("media.overview")} />
          <p className="text-body-lg text-muted-foreground">{series.overview || t("media.noOverview")}</p>
          <KeywordChips keywords={series.keywords} />
        </Panel>
        <div className="space-y-4">
          <Panel tone="subtle" className="p-6">
            <div className="flex items-center justify-between gap-2">
              <p className="text-overline font-bold uppercase text-muted-foreground">{t("series.currentProgress")}</p>
              {progress.isUpToDate && allSeasonsLoaded && !progressUnavailable ? (
                <Badge variant="success">{t("media.upToDate")}</Badge>
              ) : null}
            </div>
            <div className="mt-3 flex items-end justify-between gap-3">
              <p className="font-display text-display-md font-bold leading-none">
                {progress.progressPercent}
                <span className="text-heading-md font-normal text-muted-foreground">%</span>
              </p>
              <p className="text-body-sm text-muted-foreground">
                {t("series.episodesFraction", { watched: progress.watchedEpisodes, total: progress.totalEpisodes })}
              </p>
            </div>
            <div className="mt-4">
              <ProgressBar value={progress.progressPercent} />
            </div>
            {/* Same guard as the "up to date" badge: with a season missing,
                the total would silently leave its episodes out. */}
            {timeLeft && allSeasonsLoaded && !progressUnavailable ? (
              <p className="mt-3 text-body-sm text-muted-foreground">
                {t(timeLeft.approximate ? "series.timeLeftApproximate" : "series.timeLeft", {
                  duration: formatRuntime(timeLeft.minutes),
                })}
              </p>
            ) : null}
          </Panel>
          <Panel tone="subtle" className="p-6">
            <SectionHeader
              title={t("series.seriesInfo")}
              action={
                series.nextEpisodeToAir?.airDate ? (
                  <div className="flex items-center gap-1.5 text-caption text-muted-foreground">
                    <span>{t("media.nextEpisode")}</span>
                    <Badge variant="secondary">{formatRelativeCountdown(series.nextEpisodeToAir.airDate)}</Badge>
                  </div>
                ) : null
              }
            />
            <div className="grid gap-2 text-body-sm">
              {[
                { label: t("media.seasons"), value: series.numberOfSeasons },
                { label: t("media.episodes"), value: series.numberOfEpisodes ?? "—" },
                { label: t("media.status"), value: series.status ? tmdbStatusLabel(series.status, t) : "—" },
                { label: t("media.genres"), value: series.genres.join(", ") || "—" },
                ...(series.directors?.length
                  ? [{ label: t("media.director"), value: series.directors.map((person) => person.name).join(", ") }]
                  : []),
                ...(series.writers?.length
                  ? [{ label: t("media.writers"), value: series.writers.map((person) => person.name).join(", ") }]
                  : []),
              ].map(({ label, value }) => (
                <div key={label} className="flex items-center justify-between gap-2">
                  <span className="text-muted-foreground">{label}</span>
                  <span className="font-medium">{value}</span>
                </div>
              ))}
            </div>
            <div className="mt-4">
              <ImdbLink imdbId={series.imdbId} />
            </div>
          </Panel>
        </div>
      </section>
      <section id={SERIES_CAST_ID} className="scroll-mt-28">
        <SectionHeader title={t("media.cast")} />
        <CastList cast={series.cast} />
      </section>
      <MediaGallery id={SERIES_GALLERY_ID} backdropPaths={series.backdropPaths} />
      <TrailerPanel id={SERIES_TRAILER_ID} mediaType="series" mediaId={series.id} />
      <ProviderAvailability id={SERIES_PROVIDERS_ID} media={series} />
      <CatalogMetadataSync media={series} />
      <section id={SERIES_SEASONS_ID} className="scroll-mt-28">
        <SectionHeader title={t("series.seasonsAndEpisodes")} subtitle={t("series.seasonsAndEpisodesDesc")} />
        {failedSeasonQueries.length > 0 ? (
          <PartialErrorState
            message={t("series.someSeasonsUnavailable")}
            onRetry={() => failedSeasonQueries.forEach((query) => void query.refetch())}
          />
        ) : null}
        {seasonNumbers.length === 0 ? (
          <p className="text-body-sm text-muted-foreground">{t("series.noSeasons")}</p>
        ) : null}
        {seasonsPending ? (
          <Skeleton role="status" aria-label={t("media.seasonsLoading")} className="mb-3 h-24" />
        ) : null}
        {seasonNumbers.length > 0 ? (
          <SeasonAccordion
            series={{ ...series, numberOfEpisodes: series.numberOfEpisodes }}
            seasons={seasons}
            watchedEpisodes={progressQuery.data ?? []}
            isSaving={progressQuery.isSaving || progressUnavailable}
            onToggleEpisode={(episode, watched, note) =>
              progressQuery.toggleEpisodeSeen({ series, episode, watched, note })
            }
            onToggleEpisodes={(episodes, target) => progressQuery.markEpisodesSeen({ series, episodes, target })}
            onToggleSeason={(season, watched) => progressQuery.markSeasonSeen({ series, season, watched })}
            initialOpenSeason={initialOpenSeason}
          />
        ) : null}
      </section>
      <ConfirmUnmarkDialog
        scope="series"
        open={confirmingUnmark}
        onOpenChange={setConfirmingUnmark}
        onConfirm={() => {
          setConfirmingUnmark(false);
          void progressQuery.markSeriesSeen({ series, seasons, watched: false });
        }}
      />
      <WatchHistoryPanel id={SERIES_HISTORY_ID} mediaId={series.id} mediaType="series" />
      <ReviewsPanel id={SERIES_REVIEWS_ID} reviews={series.reviews} />
      <RecommendationsPanel id={SERIES_RECOMMENDATIONS_ID} media={series} />
    </div>
  );
}

import { defaultPreferences } from "@/shared/constants/preferences-schema";
import { useMemo, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import {
  ArrowRight,
  BarChart3,
  CalendarDays,
  ChevronLeft,
  ChevronRight,
  CircleCheck,
  History,
  LibraryBig,
  Sparkles,
} from "lucide-react";
import { Link } from "@tanstack/react-router";
import { Button } from "@/components/ui/button";
import { IconTooltip } from "@/components/ui/tooltip";
import { Panel } from "@/components/ui/panel";
import { SectionNav } from "@/components/ui/section-nav";
import { Tile } from "@/components/ui/tile";
import { EmptyState } from "@/components/states/empty-state";
import { DegradedModeBadge } from "@/components/states/degraded-mode-badge";
import { RemoteErrorState } from "@/components/states/remote-error-state";
import { isDegradedRemoteError } from "@/shared/lib/errors";
import { GridSkeleton, HeroSkeleton } from "@/components/states/loading-skeletons";
import { SectionHeader } from "@/components/media/primitives/section-header";
import { StatCard } from "@/components/media/primitives/stat-card";
import { CatalogueSections } from "@/components/media/discover/catalogue-sections";
import { CATALOGUE_SECTIONS } from "@/components/media/discover/catalogue-sections-data";
import { BrowseByGenre, BrowseByPlatform, BrowseByStudio } from "@/components/media/discover/catalogue-browse";
import { HideWatchedToggle } from "@/components/media/library/hide-watched-toggle";
import { buildTmdbImageUrl } from "@/shared/utils/format";
import { useTokenVault } from "@/features/desktop/use-token-vault";
import { useHistory } from "@/features/history/use-history";
import { usePreferences } from "@/features/preferences/use-preferences";
import { useTrackedSeries } from "@/features/progress/use-progress";
import { useLibraryIdsMatchingFilters, useLibraryStatusCounts } from "@/features/library/use-library";
import { buildKeySetFromMediaKeys } from "@/shared/utils/library-set";
import { useHomeFeed } from "@/features/media/use-media";
import { usePresentSectionIds } from "@/hooks/use-present-section-ids";
import { TodayHub } from "@/components/media/home/today-hub";
import { WeeklyAgendaSection } from "@/components/media/tracking/weekly-agenda-section";
import { OnThisDayInviteBanner, OnThisDaySection } from "@/components/media/activity/on-this-day-section";

const HOME_ON_THIS_DAY_ID = "home-on-this-day";
const HOME_TODAY_HUB_ID = "home-today-hub";
const HOME_AGENDA_ID = "home-agenda";
const HOME_DISCOVER_ID = "home-discover";

// Shared by the hero (main feed loaded) and the offline-summary branch
// below — both showed the exact same three cards as two independent,
// hand-typed copies. A failed read now shows "—" rather than a bare "0",
// which used to be indistinguishable from a genuinely empty library/history.
function TrackingStatsTrio({
  trackedSeriesQuery,
  libraryCountsQuery,
  historyQuery,
}: {
  trackedSeriesQuery: ReturnType<typeof useTrackedSeries>;
  libraryCountsQuery: ReturnType<typeof useLibraryStatusCounts>;
  historyQuery: ReturnType<typeof useHistory>;
}) {
  const { t } = useTranslation();
  return (
    <>
      <StatCard
        label={t("home.followedSeries")}
        value={trackedSeriesQuery.isError ? "—" : String(trackedSeriesQuery.data?.length ?? 0)}
        rolling={trackedSeriesQuery.isError ? undefined : { value: trackedSeriesQuery.data?.length ?? 0 }}
        helper={t("home.trackedHelper")}
      />
      <StatCard
        label={t("library.statuses.planned")}
        value={libraryCountsQuery.isError ? "—" : String(libraryCountsQuery.data?.planned ?? 0)}
        rolling={libraryCountsQuery.isError ? undefined : { value: libraryCountsQuery.data?.planned ?? 0 }}
        helper={t("home.plannedHelper")}
      />
      <StatCard
        label={t("nav.history")}
        value={historyQuery.isError ? "—" : String(historyQuery.data?.pages[0]?.length ?? 0)}
        helper={t("home.activityHelper")}
      />
    </>
  );
}

// Home has no single static title to promote (its own visible "hero" title
// is a specific trending movie's name, not the page's identity) — a
// sr-only <h1> is the page's real heading instead, same text as the nav
// label so a screen reader user hears exactly what a sighted user reads on
// the (currently active) sidebar/tab-bar entry. Wrapping rather than
// inlining into every one of HomePageContent's five early returns below.
export function HomePage() {
  const { t } = useTranslation();
  return (
    <>
      <h1 className="sr-only">{t("nav.home")}</h1>
      <HomePageContent />
    </>
  );
}

function HomePageContent() {
  const { t } = useTranslation();
  const [dismissedTokenPrompt, setDismissedTokenPrompt] = useState(false);
  const [heroIndex, setHeroIndex] = useState(0);
  // The vault's own live "configured" flag, not a build-time env check —
  // folding isTauriApp() into this check previously made it permanently
  // true in the real desktop app regardless of whether a token was
  // actually saved, silently turning this whole no-token flow into dead
  // code there.
  const hasTmdbToken = useTokenVault().configured;
  const homeQuery = useHomeFeed();
  // The "planned" card only needs a count, aggregated in SQL.
  const libraryCountsQuery = useLibraryStatusCounts();
  const trackedSeriesQuery = useTrackedSeries();
  const historyQuery = useHistory();
  const preferences = usePreferences();
  const hideWatched = preferences.data?.hideWatchedInDiscovery ?? defaultPreferences.hideWatchedInDiscovery;
  // The "Hide watched" toggle only needs the set of completed titles' keys,
  // and only while it is on — not every library row.
  const completedKeys = useLibraryIdsMatchingFilters({ status: "completed" }, { enabled: hideWatched });
  const completedKeySet = useMemo(() => buildKeySetFromMediaKeys(completedKeys.data ?? []), [completedKeys.data]);

  // In-page jump nav for the zones below the hero (see SectionNav) — each
  // candidate can render nothing of its own accord (an empty Today Hub, an
  // agenda with nothing due this week, …), so the nav only lists whichever
  // of them actually mounted, rather than always showing all four.
  const contentRef = useRef<HTMLDivElement>(null);
  const candidateNavSections = [
    { id: HOME_ON_THIS_DAY_ID, label: t("home.onThisDayTitle") },
    { id: HOME_TODAY_HUB_ID, label: t("home.todayHubTitle") },
    { id: HOME_AGENDA_ID, label: t("home.thisWeekTitle") },
    { id: HOME_DISCOVER_ID, label: t("home.navDiscover") },
  ];
  const presentSectionIds = usePresentSectionIds(
    candidateNavSections.map((section) => section.id),
    contentRef
  );
  const navItems = candidateNavSections.filter((section) => presentSectionIds.includes(section.id));

  if (!hasTmdbToken && !dismissedTokenPrompt) {
    return (
      <EmptyState
        className="mx-auto max-w-2xl"
        icon={Sparkles}
        title={t("home.noTokenTitle")}
        description={t("home.noTokenDesc")}
        action={
          <div className="flex flex-col items-center gap-8">
            <div className="grid gap-4 text-left sm:grid-cols-2">
              <Panel tone="subtle" className="space-y-3">
                <p className="text-body-sm font-semibold">{t("home.noTokenWorksTitle")}</p>
                <ul className="space-y-2">
                  {[t("home.noTokenWorksItem1"), t("home.noTokenWorksItem2"), t("home.noTokenWorksItem3")].map(
                    (item) => (
                      <li key={item} className="flex items-start gap-2 text-body-sm text-muted-foreground">
                        <CircleCheck className="mt-0.5 h-4 w-4 shrink-0 text-success" />
                        {item}
                      </li>
                    )
                  )}
                </ul>
              </Panel>
              <Panel tone="highlight" className="space-y-3">
                <p className="text-body-sm font-semibold">{t("home.noTokenUnlocksTitle")}</p>
                <ul className="space-y-2">
                  {[t("home.noTokenUnlocksItem1"), t("home.noTokenUnlocksItem2"), t("home.noTokenUnlocksItem3")].map(
                    (item) => (
                      <li key={item} className="flex items-start gap-2 text-body-sm text-muted-foreground">
                        <Sparkles className="mt-0.5 h-4 w-4 shrink-0 text-primary" />
                        {item}
                      </li>
                    )
                  )}
                </ul>
              </Panel>
            </div>
            <div className="flex flex-wrap justify-center gap-3">
              <Button asChild>
                <Link to="/settings">{t("home.noTokenAddCta")}</Link>
              </Button>
              <Button type="button" variant="outline" onClick={() => setDismissedTokenPrompt(true)}>
                {t("home.noTokenContinueCta")}
              </Button>
            </div>
          </div>
        }
      />
    );
  }

  if (!hasTmdbToken && dismissedTokenPrompt) {
    return (
      <div className="space-y-8">
        <Panel tone="highlight" className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <p className="font-semibold">{t("home.noTokenBannerTitle")}</p>
            <p className="mt-1 text-body-sm text-muted-foreground">{t("home.noTokenBannerDesc")}</p>
          </div>
          <Button asChild variant="outline" size="sm">
            <Link to="/settings">{t("home.noTokenAddCta")}</Link>
          </Button>
        </Panel>

        <section>
          <SectionHeader title={t("home.offlineSummaryTitle")} subtitle={t("home.offlineSummarySubtitle")} index={1} />
          <div className="flex flex-wrap items-center gap-6">
            <TrackingStatsTrio
              trackedSeriesQuery={trackedSeriesQuery}
              libraryCountsQuery={libraryCountsQuery}
              historyQuery={historyQuery}
            />
          </div>
        </section>

        <section className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          {(
            [
              { to: "/library", icon: LibraryBig, label: t("nav.library"), desc: t("home.offlineLinksLibraryDesc") },
              {
                to: "/tracking",
                icon: CalendarDays,
                label: t("nav.tracking"),
                desc: t("home.offlineLinksTrackingDesc"),
              },
              { to: "/history", icon: History, label: t("nav.history"), desc: t("home.offlineLinksHistoryDesc") },
              { to: "/stats", icon: BarChart3, label: t("nav.stats"), desc: t("home.offlineLinksStatsDesc") },
            ] as const
          ).map(({ to, icon: Icon, label, desc }) => (
            <Tile asChild key={to} className="bg-foreground/[0.03] p-4 transition-colors hover:bg-foreground/[0.04]">
              <Link to={to}>
                <Icon className="h-5 w-5 text-primary" />
                <p className="mt-3 font-semibold">{label}</p>
                <p className="mt-1 text-body-sm text-muted-foreground">{desc}</p>
              </Link>
            </Tile>
          ))}
        </section>
      </div>
    );
  }

  if (homeQuery.isPending) {
    return (
      <div className="space-y-8">
        <HeroSkeleton />
        <GridSkeleton />
      </div>
    );
  }

  if (homeQuery.isError && (!homeQuery.isRefetchError || !isDegradedRemoteError(homeQuery.error))) {
    return <RemoteErrorState error={homeQuery.error} onRetry={() => void homeQuery.refetch()} />;
  }

  // Only the first handful of trending movies get a hero slot — this is a
  // quick rotating spotlight, not a full browse of the trending list (that's
  // what /search and the catalogue rails below are for).
  const heroMovies = homeQuery.data?.trendingMovies.slice(0, 5) ?? [];
  const hero = heroMovies[heroIndex] ?? heroMovies[0];

  let sectionIndex = 0;

  return (
    <div ref={contentRef} className="space-y-8">
      {homeQuery.isRefetchError ? <DegradedModeBadge /> : null}
      {homeQuery.data?.failedSections?.length ? (
        <Panel className="flex flex-wrap items-center justify-between gap-3" role="status">
          <p className="text-body-sm text-muted-foreground">
            {t("home.partialFeedNotice", { count: homeQuery.data.failedSections.length })}
          </p>
          <Button variant="outline" size="sm" onClick={() => void homeQuery.refetch()} disabled={homeQuery.isFetching}>
            {t("home.partialFeedRetry")}
          </Button>
        </Panel>
      ) : null}
      {hero ? (
        <section className="relative overflow-hidden rounded-hero border border-border animate-in-up">
          <img
            src={buildTmdbImageUrl(hero.backdropPath, "original")}
            alt={hero.title}
            className="absolute inset-0 h-full w-full object-cover scale-105"
          />
          <div
            className="absolute inset-0"
            style={{
              background:
                "linear-gradient(108deg, hsl(var(--background)) 0%, hsl(var(--background)/0.93) 38%, hsl(var(--background)/0.55) 68%, hsl(var(--background)/0.15) 100%)",
            }}
          />
          <div className="absolute inset-x-0 bottom-0 h-24 bg-gradient-to-t from-background/60 to-transparent" />

          <div className="relative px-6 py-8 lg:px-8 lg:py-10">
            <div className="inline-flex items-center gap-2 rounded-full border border-primary/25 bg-primary/10 px-3 py-1 text-overline font-semibold text-primary uppercase animate-in delay-200">
              <Sparkles className="h-3 w-3" />
              {t("home.premiumSelection")}
            </div>

            <h2 className="mt-5 max-w-2xl font-display text-display-title text-balance text-card-foreground md:text-display-hero delay-300 hero-title-reveal">
              {hero.title}
            </h2>

            <p className="mt-3 max-w-lg text-body-sm leading-6 text-muted-foreground animate-in delay-500">
              {hero.overview}
            </p>

            <div className="mt-6 flex flex-wrap items-center gap-6 pt-5 animate-in delay-600">
              <TrackingStatsTrio
                trackedSeriesQuery={trackedSeriesQuery}
                libraryCountsQuery={libraryCountsQuery}
                historyQuery={historyQuery}
              />
            </div>

            <div className="mt-7 flex flex-wrap gap-3 animate-in delay-700">
              <Button
                asChild
                size="lg"
                className="group gap-2 transition-all duration-base hover:shadow-glow-lg hover:scale-[1.02]"
              >
                <Link to="/movies/$movieId" params={{ movieId: String(hero.id) }}>
                  {t("home.viewDetails")}
                  <ArrowRight className="h-4 w-4 transition-transform duration-base group-hover:translate-x-1" />
                </Link>
              </Button>
              <Button
                asChild
                variant="outline"
                size="lg"
                className="transition-all duration-base hover:bg-primary/10 hover:border-primary/40"
              >
                <Link to="/search">{t("home.exploreCatalog")}</Link>
              </Button>
            </div>

            {heroMovies.length > 1 ? (
              <div className="mt-6 flex items-center gap-3 animate-in delay-700">
                <IconTooltip label={t("home.heroPrevious")}>
                  <Button
                    type="button"
                    variant="outline"
                    size="icon"
                    aria-label={t("home.heroPrevious")}
                    onClick={() => setHeroIndex((index) => (index - 1 + heroMovies.length) % heroMovies.length)}
                  >
                    <ChevronLeft className="h-4 w-4" />
                  </Button>
                </IconTooltip>
                <div className="flex items-center gap-1.5" role="group" aria-label={t("home.heroPicker")}>
                  {heroMovies.map((movie, index) => (
                    <button
                      key={movie.id}
                      type="button"
                      aria-label={t("home.heroGoTo", { index: index + 1, count: heroMovies.length })}
                      aria-current={index === heroIndex ? "true" : undefined}
                      onClick={() => setHeroIndex(index)}
                      className={`h-2 rounded-full transition-all duration-base ${
                        index === heroIndex ? "w-6 bg-primary" : "w-2 bg-foreground/20 hover:bg-foreground/35"
                      }`}
                    />
                  ))}
                </div>
                <IconTooltip label={t("home.heroNext")}>
                  <Button
                    type="button"
                    variant="outline"
                    size="icon"
                    aria-label={t("home.heroNext")}
                    onClick={() => setHeroIndex((index) => (index + 1) % heroMovies.length)}
                  >
                    <ChevronRight className="h-4 w-4" />
                  </Button>
                </IconTooltip>
              </div>
            ) : null}
          </div>
        </section>
      ) : null}

      <SectionNav items={navItems} ariaLabel={t("home.navSectionsLabel")} />

      {/* Opt-in "On this day" delight card (see UserPreferences.onThisDayEnabled,
          toggled in Settings) — not a numbered rail like the sections below,
          same treatment as the hero above it. Self-contained: renders
          nothing at all when disabled or when there's no match for today.
          OnThisDayInviteBanner is its mutually-exclusive counterpart while
          the preference is off — the two never render at once, so sharing
          an id between them is safe. */}
      <OnThisDaySection id={HOME_ON_THIS_DAY_ID} />
      <OnThisDayInviteBanner id={HOME_ON_THIS_DAY_ID} />

      {/* Today Hub — the daily cockpit: continue watching, up next, new
          episodes, availability, alerts, a Watch Tonight teaser, a
          personalized recommendation, and items needing action.
          Self-contained: renders nothing when every card is empty. */}
      <TodayHub index={++sectionIndex} id={HOME_TODAY_HUB_ID} />

      {/* Compact "this week" personal agenda — releases, new episodes, and
          availability changes for the active profile (see
          src/features/tracking/use-weekly-agenda.ts). Renders nothing when
          there's nothing to show, same as the rails above. */}
      <WeeklyAgendaSection index={++sectionIndex} id={HOME_AGENDA_ID} />

      <div id={HOME_DISCOVER_ID} className="scroll-mt-28 space-y-8">
        <div className="flex justify-end">
          <HideWatchedToggle />
        </div>
        <CatalogueSections
          feed={homeQuery.data}
          startIndex={sectionIndex + 1}
          hideWatched={hideWatched}
          completedKeySet={completedKeySet}
        />

        <BrowseByGenre startIndex={sectionIndex + 1 + CATALOGUE_SECTIONS.length} />
        <BrowseByPlatform startIndex={sectionIndex + 2 + CATALOGUE_SECTIONS.length} />
        <BrowseByStudio startIndex={sectionIndex + 3 + CATALOGUE_SECTIONS.length} />
      </div>
    </div>
  );
}

import { useCallback, useMemo, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { Link } from "@tanstack/react-router";
import { motion } from "framer-motion";
import { CheckCheck, Maximize2 } from "lucide-react";
import { Accordion, AccordionContent, AccordionItem, AccordionTrigger } from "@/components/ui/accordion";
import { Button } from "@/components/ui/button";
import { ProgressBar } from "@/components/media/primitives/progress-bar";
import { EpisodeCard } from "@/components/media/tracking/episode-card";
import { ConfirmUnmarkDialog } from "@/components/media/tracking/confirm-unmark-dialog";
import { MarkPreviousEpisodesDialog } from "@/components/media/tracking/mark-previous-episodes-dialog";
import { useConfetti } from "@/hooks/use-confetti";
import { CONFETTI_DELAY_MS, CONFETTI_SEASON_COMPLETE_DELAY_MS } from "@/shared/constants/query";
import { cn } from "@/shared/lib/cn";
import { logger } from "@/shared/lib/logger";
import type { Episode, EpisodeProgress, MediaSummary, Season } from "@/types/media";
import {
  airedEpisodes as airedEpisodesOf,
  calculateSeriesProgress,
  episodeProgressHasUserData,
  hasAired,
} from "@/features/progress/use-progress";
import { useEpisodeSeenBacklogPrompt } from "@/features/progress/use-episode-seen-backlog-prompt";

/* Episode filmstrip — each episode is a sprocket-hole perforation; watched
   ones are "lit up" in the accent color, like exposed frames. Shows watch
   progress at a glance, the way a strip of actual film would give. Exported
   for the design-system catalog's Signature section. */
export function EpisodeDots({ episodes, watchedSet }: { episodes: Season["episodes"]; watchedSet: Set<number> }) {
  const max = 40;
  const shown = episodes.slice(0, max);
  return (
    // Purely decorative: the adjacent ProgressBar already states the same
    // watched/total count accessibly, so this doesn't need its own
    // announcement. Watched vs. unwatched isn't color alone either — a
    // "lit up" dot is also taller, not just a different hue, so the
    // distinction survives a color-vision deficiency.
    <div
      aria-hidden="true"
      className="inline-flex flex-wrap items-end gap-[0.1875rem] rounded-full bg-foreground/[0.06] px-2.5 py-1.5"
    >
      {shown.map((ep) => (
        <motion.div
          key={ep.id}
          layout
          className={cn(
            "w-1 rounded-[0.0625rem] transition-all duration-base",
            watchedSet.has(ep.id) ? "h-2.5 bg-primary" : "h-1.5 bg-foreground/20"
          )}
        />
      ))}
      {episodes.length > max && (
        <span className="ml-1 text-caption text-muted-foreground">+{episodes.length - max}</span>
      )}
    </div>
  );
}

export function SeasonAccordion({
  series,
  seasons,
  watchedEpisodes,
  onToggleEpisode,
  onToggleEpisodes,
  onToggleSeason,
  isSaving,
  initialOpenSeason,
}: {
  series: MediaSummary & { numberOfEpisodes?: number };
  seasons: Season[];
  watchedEpisodes: EpisodeProgress[];
  onToggleEpisode: (episode: Season["episodes"][number], watched: boolean, note?: string) => Promise<void>;
  // Promise<unknown>, not Promise<void>: markEpisodesSeen (the only real
  // caller) resolves to the changed-episode count from toggleEpisodesWatched
  // — a value this component has no use for, but shouldn't have to discard
  // just to satisfy the prop type.
  onToggleEpisodes: (episodes: Episode[], target: Episode) => Promise<unknown>;
  onToggleSeason: (season: Season, watched: boolean) => Promise<void>;
  isSaving?: boolean;
  // Pre-expands this season and scrolls it into view — a deep link from a
  // "This week"/"Needs attention" home rail arrives here already knowing
  // which season is relevant and shouldn't dump the user on the collapsed
  // top of the full season list to go find it themselves.
  initialOpenSeason?: number;
}) {
  const { t } = useTranslation();
  const { celebrate } = useConfetti();
  const watchedSet = useMemo(() => new Set(watchedEpisodes.map((item) => item.episodeId)), [watchedEpisodes]);
  const progressByEpisodeId = useMemo(
    () => new Map(watchedEpisodes.map((item) => [item.episodeId, item])),
    [watchedEpisodes]
  );
  const progress = calculateSeriesProgress(series.id, seasons, watchedEpisodes);
  // Every season's episodes, not just the one being toggled — lets the
  // backlog prompt below offer to catch up an unfinished earlier season too,
  // not only earlier episodes of the same season.
  const allSeriesEpisodes = useMemo(() => seasons.flatMap((season) => season.episodes), [seasons]);

  // A deep link ("This week" rail) lands on one season. Its item can mount
  // after this component does — seasons come in one request each — so the
  // scroll happens when that item first appears, once, and never again on the
  // later re-renders that watching an episode causes.
  const hasScrolledToInitialSeason = useRef(false);
  const scrollToInitialSeason = useCallback((node: HTMLDivElement | null) => {
    if (!node || hasScrolledToInitialSeason.current) return;
    hasScrolledToInitialSeason.current = true;
    node.scrollIntoView({ block: "start" });
  }, []);

  // Counts only the episodes that belong to `season` and aren't watched yet:
  // a catch-up can also carry episodes of earlier seasons (see the backlog
  // prompt below), which say nothing about whether this one just completed.
  const seasonCompletes = (season: Season, newlyWatched: Episode[]): boolean => {
    const airedEpisodes = airedEpisodesOf(season);
    const alreadyWatched = airedEpisodes.filter((ep) => watchedSet.has(ep.id)).length;
    const newlyWatchedHere = newlyWatched.filter(
      (ep) => ep.seasonNumber === season.seasonNumber && hasAired(ep, season) && !watchedSet.has(ep.id)
    ).length;
    return airedEpisodes.length > 0 && alreadyWatched + newlyWatchedHere === airedEpisodes.length;
  };
  // Confetti is for a write that went through: it waits for the write's
  // result and stays silent on a rejection (the failure toast comes from the
  // app-wide MutationCache handler, so this only logs).
  const writeThenCelebrate = (write: Promise<unknown>, celebrateDelayMs: number | null) => {
    write.then(
      () => {
        if (celebrateDelayMs !== null) setTimeout(celebrate, celebrateDelayMs);
      },
      (error: unknown) => logger.warn(`Marking episodes failed: ${String(error)}`)
    );
  };
  const [seasonToUnmark, setSeasonToUnmark] = useState<Season | null>(null);

  // Marking an episode watched can, via useEpisodeSeenBacklogPrompt, ask the
  // user whether to also catch up still-unwatched earlier episodes of the
  // same season — the season is threaded through as context so the
  // season-complete celebration above still has it once the user answers
  // that prompt, rather than reading it from a stale closure.
  const backlog = useEpisodeSeenBacklogPrompt<Season>({
    onMarkOne: (episode, watched, note, season) => {
      const completes = watched && seasonCompletes(season, [episode]);
      writeThenCelebrate(onToggleEpisode(episode, watched, note), completes ? CONFETTI_SEASON_COMPLETE_DELAY_MS : null);
    },
    onMarkMany: (episodes, target, season) => {
      const completes = seasonCompletes(season, episodes);
      writeThenCelebrate(onToggleEpisodes(episodes, target), completes ? CONFETTI_SEASON_COMPLETE_DELAY_MS : null);
    },
  });

  return (
    <div className="space-y-4">
      <Accordion
        type="multiple"
        className="space-y-3"
        defaultValue={initialOpenSeason != null ? [`season-${initialOpenSeason}`] : undefined}
      >
        {seasons.map((season) => {
          const seasonProgress = progress.seasons.find((item) => item.seasonNumber === season.seasonNumber);
          const pct = seasonProgress?.progressPercent ?? 0;
          // From the counts, not the rounded percent: 199/200 rounds to 100%,
          // which offered "mark season unseen" and wiped 199 episodes.
          const isComplete =
            !!seasonProgress &&
            seasonProgress.totalEpisodes > 0 &&
            seasonProgress.watchedEpisodes >= seasonProgress.totalEpisodes;

          return (
            <AccordionItem
              key={season.seasonNumber}
              value={`season-${season.seasonNumber}`}
              ref={season.seasonNumber === initialOpenSeason ? scrollToInitialSeason : undefined}
            >
              <AccordionTrigger className="group rounded-2xl border border-border bg-foreground/[0.03] px-5 py-4 hover:bg-foreground/[0.04] data-[state=open]:rounded-b-none data-[state=open]:border-b-0">
                <div className="w-full space-y-3 text-left">
                  <div className="flex items-center justify-between gap-3">
                    <div className="flex items-center gap-2.5">
                      {isComplete && (
                        <motion.div
                          initial={{ scale: 0 }}
                          animate={{ scale: 1 }}
                          className="flex h-5 w-5 items-center justify-center rounded-full bg-primary"
                        >
                          <CheckCheck className="h-3 w-3 text-primary-foreground" />
                        </motion.div>
                      )}
                      <p className={cn("font-semibold", isComplete && "text-primary")}>
                        {season.name || t("media.fallbackTitle", { number: season.seasonNumber })}
                      </p>
                    </div>
                    <span className="text-caption text-muted-foreground">
                      {seasonProgress?.watchedEpisodes ?? 0}/{seasonProgress?.totalEpisodes ?? season.episodes.length}
                    </span>
                  </div>

                  <EpisodeDots episodes={season.episodes} watchedSet={watchedSet} />

                  <ProgressBar value={pct} size="sm" />
                </div>
              </AccordionTrigger>

              <AccordionContent className="rounded-b-2xl border border-t-0 border-border bg-foreground/[0.02] px-4 pb-4">
                <div className="flex flex-wrap items-center gap-2 py-3">
                  <Button
                    variant={isComplete ? "outline" : "secondary"}
                    size="sm"
                    onClick={() => {
                      if (isComplete) {
                        setSeasonToUnmark(season);
                        return;
                      }
                      writeThenCelebrate(onToggleSeason(season, true), CONFETTI_DELAY_MS);
                    }}
                    // Nothing aired yet (an announced season, or one TMDB lists
                    // with no episodes): marking it would write nothing.
                    disabled={isSaving || (!isComplete && !seasonProgress?.totalEpisodes)}
                  >
                    <CheckCheck className="h-4 w-4" />
                    {isComplete ? t("series.markSeasonUnseen") : t("series.markSeasonSeen")}
                  </Button>
                  <Button variant="ghost" size="sm" asChild>
                    <Link
                      to="/series/$seriesId/season/$seasonNumber"
                      params={{ seriesId: String(series.id), seasonNumber: String(season.seasonNumber) }}
                    >
                      <Maximize2 className="h-4 w-4" />
                      {t("series.openSeasonPage")}
                    </Link>
                  </Button>
                </div>

                <div className="space-y-0.5">
                  {season.episodes.length === 0 ? (
                    <p className="px-1 py-2 text-body-sm text-muted-foreground">{t("media.noEpisodesInSeason")}</p>
                  ) : null}
                  {season.episodes.map((episode, index) => {
                    const isWatched = watchedSet.has(episode.id);
                    // Aired only — otherwise an ongoing season with an
                    // announced-but-unaired episode ahead could never reach
                    // an unwatched count of 1 from aired progress alone, and
                    // "Last one!" would never show.
                    const unwatchedCount = season.episodes.filter(
                      (ep) => hasAired(ep, season) && !watchedSet.has(ep.id)
                    ).length;
                    const isLastUnwatched = !isWatched && unwatchedCount === 1;

                    return (
                      <EpisodeCard
                        key={episode.id}
                        cascadeIndex={index}
                        episode={{
                          ...episode,
                          watched: isWatched,
                          watchedAt: progressByEpisodeId.get(episode.id)?.watchedAt,
                        }}
                        season={season}
                        disabled={isSaving}
                        isLastUnwatched={isLastUnwatched}
                        hasUserData={episodeProgressHasUserData(progressByEpisodeId.get(episode.id))}
                        seriesId={series.id}
                        seasonNumber={season.seasonNumber}
                        onToggleSeen={(note) =>
                          backlog.requestToggle(episode, !isWatched, allSeriesEpisodes, watchedSet, note, season)
                        }
                      />
                    );
                  })}
                </div>
              </AccordionContent>
            </AccordionItem>
          );
        })}
      </Accordion>

      <ConfirmUnmarkDialog
        scope="season"
        open={seasonToUnmark !== null}
        onOpenChange={(open) => !open && setSeasonToUnmark(null)}
        onConfirm={() => {
          const season = seasonToUnmark;
          setSeasonToUnmark(null);
          if (season) writeThenCelebrate(onToggleSeason(season, false), null);
        }}
      />
      <MarkPreviousEpisodesDialog
        open={backlog.prompt !== null}
        onOpenChange={(open) => !open && backlog.dismiss()}
        previousCount={backlog.prompt?.previousUnwatched.length ?? 0}
        onOnlyThis={backlog.confirmOnlyThis}
        onIncludePrevious={backlog.confirmIncludePrevious}
        isApplying={isSaving}
      />
    </div>
  );
}

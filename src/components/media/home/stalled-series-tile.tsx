import { useTranslation } from "react-i18next";
import { Link } from "@tanstack/react-router";
import { Pause, PauseCircle, Play, XCircle } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Tile } from "@/components/ui/tile";
import type { StalledNudge } from "@/components/media/home/select-stalled-series";
import type { LibraryStatus } from "@/types/media";

/**
 * A series in progress that has gone quiet, with its three ways out in one
 * click each: resume (open the next aired episode), pause or drop (move it to
 * that library status — reversible from its page, so no confirmation).
 */
export function StalledSeriesTile({
  nudge,
  onSetStatus,
  disabled,
}: {
  nudge: StalledNudge;
  onSetStatus: (status: Extract<LibraryStatus, "paused" | "dropped">) => void;
  disabled: boolean;
}) {
  const { t } = useTranslation();
  const { entry, nextEpisode, remaining } = nudge;
  const { item, daysIdle, everWatched } = entry;
  return (
    <Tile className="flex flex-col gap-2 px-3 py-2.5">
      <Link
        to="/series/$seriesId"
        params={{ seriesId: String(item.mediaId) }}
        className="flex items-center gap-3 rounded-xl focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
      >
        <PauseCircle className="size-4 shrink-0 text-muted-foreground" aria-hidden="true" />
        <div className="min-w-0 flex-1">
          <p className="truncate text-body-sm font-medium">{item.title}</p>
          <p className="text-caption text-muted-foreground">
            {t("home.needsAttentionStalledWaiting", { count: remaining })}
          </p>
        </div>
        <Badge variant="outline">
          {t(everWatched ? "home.needsAttentionStalledBadge" : "home.needsAttentionStalledNeverBadge", {
            days: daysIdle,
          })}
        </Badge>
      </Link>
      <div className="flex flex-wrap gap-2">
        <Button asChild size="sm">
          <Link
            to="/series/$seriesId/season/$seasonNumber/episode/$episodeNumber"
            params={{
              seriesId: String(item.mediaId),
              seasonNumber: String(nextEpisode.seasonNumber),
              episodeNumber: String(nextEpisode.episodeNumber),
            }}
          >
            <Play className="size-4" aria-hidden="true" />
            {t("home.needsAttentionResume", {
              episode: t("common.episodeCode", {
                season: nextEpisode.seasonNumber,
                episode: nextEpisode.episodeNumber,
              }),
            })}
          </Link>
        </Button>
        <Button
          type="button"
          size="sm"
          variant="outline"
          disabled={disabled}
          aria-label={t("home.needsAttentionPauseAria", { title: item.title })}
          onClick={() => onSetStatus("paused")}
        >
          <Pause className="size-4" aria-hidden="true" />
          {t("home.needsAttentionPause")}
        </Button>
        <Button
          type="button"
          size="sm"
          variant="ghost"
          disabled={disabled}
          aria-label={t("home.needsAttentionDropAria", { title: item.title })}
          onClick={() => onSetStatus("dropped")}
        >
          <XCircle className="size-4" aria-hidden="true" />
          {t("home.needsAttentionDrop")}
        </Button>
      </div>
    </Tile>
  );
}

import { useTranslation } from "react-i18next";
import { formatDate } from "@/shared/utils/format";
import { episodeWatchGapDays } from "@/shared/utils/watch-date";
import type { Episode } from "@/types/media";

/**
 * An episode's date line: the air date alone while it's unwatched, and for a
 * watched episode the whole story — "Aired 12 Mar 2026 · Watched 26 Mar 2026 ·
 * 14 days later" — so a catch-up gap is visible at a glance. The gap is left
 * out when it can't be computed or is negative (a watch dated before the
 * air date is a data quirk, not a gap worth announcing).
 */
export function EpisodeAirAndWatchDates({ episode }: { episode: Pick<Episode, "airDate" | "watched" | "watchedAt"> }) {
  const { t } = useTranslation();
  if (!episode.watched || !episode.watchedAt) return <span>{formatDate(episode.airDate)}</span>;

  const gap = episodeWatchGapDays(episode.airDate, episode.watchedAt);
  const parts = [
    episode.airDate ? t("media.airedOn", { date: formatDate(episode.airDate) }) : null,
    t("media.watchedOn", { date: formatDate(episode.watchedAt) }),
    gap === null || gap < 0
      ? null
      : gap === 0
        ? t("media.watchedSameDay")
        : t("media.watchedDaysLater", { count: gap }),
  ].filter((part): part is string => part !== null);

  return <span>{parts.join(" · ")}</span>;
}

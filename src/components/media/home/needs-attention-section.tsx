import { useTranslation } from "react-i18next";
import { AnimatePresence } from "framer-motion";
import { CollapsingItem } from "@/components/motion/collapsing-item";
import { Link } from "@tanstack/react-router";
import { AlertCircle, ListTodo } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Tile } from "@/components/ui/tile";
import { SectionHeader } from "@/components/media/primitives/section-header";
import type { BacklogSeries } from "@/components/media/home/select-backlog-series";
import { StalledSeriesTile } from "@/components/media/home/stalled-series-tile";
import type { StalledNudge } from "@/components/media/home/select-stalled-series";
import type { StaleLibraryItem } from "@/features/library/use-stale-planned-items";
import type { LibraryItem, LibraryStatus } from "@/types/media";

/** Today Hub's "Éléments nécessitant une action" card — stalled series, episode backlogs and forgotten planned items. */
export function NeedsAttentionSection({
  stalled,
  backlog,
  stale,
  onSetStalledStatus,
  isUpdatingStalled,
}: {
  stalled: StalledNudge[];
  backlog: BacklogSeries[];
  stale: StaleLibraryItem[];
  onSetStalledStatus: (item: LibraryItem, status: Extract<LibraryStatus, "paused" | "dropped">) => void;
  isUpdatingStalled: boolean;
}) {
  const { t } = useTranslation();
  if (!stalled.length && !backlog.length && !stale.length) return null;

  return (
    <div>
      <SectionHeader title={t("home.needsAttentionTitle")} subtitle={t("home.needsAttentionSubtitle")} size="sub" />
      <div className="grid gap-2 lg:grid-cols-2">
        <AnimatePresence initial={false}>
          {stalled.map((nudge) => (
            <CollapsingItem key={`stalled-${nudge.entry.item.mediaId}`}>
              <StalledSeriesTile
                nudge={nudge}
                disabled={isUpdatingStalled}
                onSetStatus={(status) => onSetStalledStatus(nudge.entry.item, status)}
              />
            </CollapsingItem>
          ))}
          {backlog.map(({ series, remaining }) => (
            <CollapsingItem key={`backlog-${series.seriesId}`}>
              <Tile
                asChild
                className="flex items-center gap-3 px-3 py-2.5 transition-colors hover:bg-foreground/[0.04]"
              >
                <Link to="/series/$seriesId" params={{ seriesId: String(series.seriesId) }}>
                  <ListTodo className="size-4 shrink-0 text-primary" />
                  <p className="min-w-0 flex-1 truncate text-body-sm font-medium">{series.title}</p>
                  <Badge variant="secondary">{t("home.needsAttentionBacklogBadge", { count: remaining })}</Badge>
                </Link>
              </Tile>
            </CollapsingItem>
          ))}
          {stale.map(({ item, daysSinceUpdate }) => (
            <CollapsingItem key={`stale-${item.mediaType}-${item.mediaId}`}>
              <Tile
                asChild
                className="flex items-center gap-3 px-3 py-2.5 transition-colors hover:bg-foreground/[0.04]"
              >
                <Link
                  to={item.mediaType === "movie" ? "/movies/$movieId" : "/series/$seriesId"}
                  params={
                    item.mediaType === "movie" ? { movieId: String(item.mediaId) } : { seriesId: String(item.mediaId) }
                  }
                >
                  <AlertCircle className="size-4 shrink-0 text-muted-foreground" />
                  <p className="min-w-0 flex-1 truncate text-body-sm font-medium">{item.title}</p>
                  <Badge variant="outline">{t("home.needsAttentionStaleBadge", { days: daysSinceUpdate })}</Badge>
                </Link>
              </Tile>
            </CollapsingItem>
          ))}
        </AnimatePresence>
      </div>
    </div>
  );
}

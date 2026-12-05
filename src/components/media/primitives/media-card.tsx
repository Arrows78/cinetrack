import { useTranslation } from "react-i18next";
import { Link } from "@tanstack/react-router";
import { motion } from "framer-motion";
import { Bookmark, BookmarkCheck, Check } from "lucide-react";
import { haptics } from "@/shared/lib/haptics";
import { PopSwap } from "@/components/motion/pop-swap";
import { Badge } from "@/components/ui/badge";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { Progress } from "@/components/ui/progress";
import { RatingStar } from "@/components/media/primitives/rating-star";
import { IconTooltip } from "@/components/ui/tooltip";
import { useIsTouchDevice } from "@/hooks/use-is-touch-device";
import { useMovieSeen } from "@/features/progress/use-progress";
import { useAddToLibraryToggle } from "@/features/library/use-add-to-library-toggle";
import { cn } from "@/shared/lib/cn";
import { logger } from "@/shared/lib/logger";
import { MEDIA_POSTER_OVERLAY_CLASSNAME, MEDIA_POSTER_SCRIM } from "@/shared/constants/decorative-gradients";
import { buildTmdbImageUrl, buildTmdbPosterSrcSet, formatRating } from "@/shared/utils/format";
import { progressBarTone } from "@/shared/utils/series-status";
import type { MediaSummary } from "@/types/media";
import fallbackPoster from "@/assets/poster-placeholder.svg";

export interface MediaCardProgress {
  watched: number;
  total: number;
  /** The series' own TMDB production status — see progressBarTone(). Movies never set this. */
  seriesStatus?: string | null;
}

const quickActionButtonClassName = cn(
  "flex size-8 cursor-pointer items-center justify-center rounded-full backdrop-blur-md transition-transform duration-base hover:scale-110 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:pointer-events-none disabled:cursor-default disabled:opacity-50",
  MEDIA_POSTER_OVERLAY_CLASSNAME.chip
);

function AddToLibraryQuickAction({ media }: { media: MediaSummary }) {
  const { t } = useTranslation();
  const { isInLibrary, toggle, isSaving, confirmingForceRemove, setConfirmingForceRemove, confirmForceRemove } =
    useAddToLibraryToggle(media);
  const label = isInLibrary ? t("media.inLibrary") : t("media.addToLibrary");

  return (
    <>
      <IconTooltip label={label}>
        <button
          type="button"
          aria-label={label}
          aria-pressed={isInLibrary}
          disabled={isSaving}
          onClick={() => {
            haptics.tap();
            void toggle();
          }}
          className={quickActionButtonClassName}
        >
          <PopSwap stateKey={isInLibrary}>
            {isInLibrary ? <BookmarkCheck className="size-4" /> : <Bookmark className="size-4" />}
          </PopSwap>
        </button>
      </IconTooltip>
      <ConfirmDialog
        open={confirmingForceRemove}
        onOpenChange={(open) => !open && !isSaving && setConfirmingForceRemove(open)}
        title={t("library.removeConfirmTitle")}
        description={t("library.removeConfirmDescription")}
        confirmLabel={t("library.remove")}
        cancelLabel={t("common.cancel")}
        isConfirming={isSaving}
        onConfirm={() => void confirmForceRemove()}
      />
    </>
  );
}

function SeenQuickAction({ media }: { media: MediaSummary }) {
  const { t } = useTranslation();
  const seenQuery = useMovieSeen(media.id);
  const label = seenQuery.data ? t("media.markUnseen") : t("media.markSeen");

  return (
    <IconTooltip label={label}>
      <button
        type="button"
        aria-label={label}
        aria-pressed={Boolean(seenQuery.data)}
        // A failed read leaves `data` undefined, which would pass for "not
        // seen": the write below would then be a guess, as on the movie page.
        disabled={seenQuery.isSaving || seenQuery.isError}
        onClick={() => {
          // The failure toast comes from the app-wide MutationCache handler;
          // this only keeps the rejection from escaping the click handler.
          seenQuery.toggleMovieSeen({ movie: media, watched: !seenQuery.data }).catch((error: unknown) => {
            logger.error(`Quick mark-seen failed for movie ${media.id}: ${error}`);
          });
        }}
        className={cn(quickActionButtonClassName, seenQuery.data && "bg-success text-success-foreground")}
      >
        <Check className="size-4" />
      </button>
    </IconTooltip>
  );
}

// Movies only: marking a series "seen" means toggling every episode across
// every season (see SeenToggle's use on series-detail-page.tsx), which needs
// that series' full season/episode list loaded — too heavy to fetch just for
// a grid-card hover action. Movies are a single cheap toggle either way.
function MediaCardQuickActions({ media }: { media: MediaSummary }) {
  // Revealed on hover/focus for a pointer; always visible on touch, where
  // there is no hover and an invisible-but-clickable button would take taps.
  const isTouch = useIsTouchDevice();

  return (
    <div
      className={cn(
        "absolute right-3 top-14 flex flex-col gap-2",
        !isTouch && "opacity-0 transition-opacity duration-base group-hover:opacity-100 group-focus-within:opacity-100"
      )}
    >
      <AddToLibraryQuickAction media={media} />
      {media.mediaType === "movie" ? <SeenQuickAction media={media} /> : null}
    </div>
  );
}

function MediaCardInner({
  media,
  progress,
  alreadySeen,
}: {
  media: MediaSummary;
  progress?: MediaCardProgress;
  alreadySeen?: boolean;
}) {
  const { t } = useTranslation();
  const image = buildTmdbImageUrl(media.posterPath, "w500") ?? fallbackPoster;
  const srcSet = buildTmdbPosterSrcSet(media.posterPath);
  const showProgress = progress !== undefined && progress.total > 0;
  const tone = showProgress ? progressBarTone(progress.watched, progress.total, progress.seriesStatus) : null;
  // A movie has no fractional progress to show (see MediaCardQuickActions'
  // comment: watched/unwatched is its whole state) — alreadySeen alone
  // gets it the same finished bar a fully-ended series would.
  const showFinishedBar = !showProgress && alreadySeen;

  return (
    <div className="relative overflow-hidden rounded-card">
      {/* Poster image */}
      <div className="relative aspect-[2/3] overflow-hidden">
        <img
          src={image}
          srcSet={srcSet}
          sizes="(min-width: 1536px) 20vw, (min-width: 1280px) 25vw, (min-width: 768px) 33vw, 50vw"
          alt=""
          loading="lazy"
          decoding="async"
          className="h-full w-full object-cover transition-transform duration-slower ease-out group-hover:scale-[1.07]"
        />

        {/* Cinematic gradient overlay */}
        <div className="absolute inset-0" style={{ background: MEDIA_POSTER_SCRIM }} />

        {/* Shine effect on hover */}
        <div className="absolute inset-0 overflow-hidden opacity-0 transition-opacity duration-medium group-hover:opacity-100">
          <div className="absolute inset-0 -translate-x-full animate-shimmer bg-gradient-to-r from-transparent via-white/10 to-transparent" />
        </div>

        {/* Top: rating badge */}
        <div
          aria-label={t("media.ratingLabel", { rating: formatRating(media.rating) })}
          className={cn(
            "absolute right-3 top-3 flex items-center gap-1 rounded-full px-2.5 py-1 text-caption font-medium backdrop-blur-md transition-transform duration-base group-hover:scale-110",
            MEDIA_POSTER_OVERLAY_CLASSNAME.chip
          )}
        >
          <RatingStar rating={media.rating} />
        </div>

        {/* Type chip — no separate "Seen" badge: the finished bottom bar
            (bg-success, full width) already says that, and showing both
            was a redundant, duplicated signal for the exact same state. */}
        <div className="absolute left-3 top-3 flex flex-col items-start gap-1.5">
          <Badge
            variant={media.mediaType === "movie" ? "movie" : "series"}
            className="px-2.5 py-1 text-caption font-semibold uppercase backdrop-blur-sm transition-all duration-base"
          >
            {media.mediaType === "movie" ? t("media.movie") : t("media.series")}
          </Badge>
          {/* Explicit text alongside the lighter-green progress bar shade
              below — a color-only cue is easy to miss across a whole grid
              of cards. */}
          {tone === "caughtUp" ? (
            <Badge variant="success" className="px-2.5 py-1 text-caption font-semibold backdrop-blur-sm">
              {t("media.upToDate")}
            </Badge>
          ) : null}
        </div>

        {/* Bottom: title + year + genre */}
        <div className="absolute inset-x-0 bottom-0 p-4">
          <p
            className={cn(
              "font-display line-clamp-2 text-heading-xs font-bold leading-tight md:text-heading-sm",
              MEDIA_POSTER_OVERLAY_CLASSNAME.titleText
            )}
          >
            {media.title}
          </p>
          <div className="mt-1.5 flex items-center gap-2">
            <p className={cn("text-caption font-medium", MEDIA_POSTER_OVERLAY_CLASSNAME.captionText)}>
              {media.year ?? t("media.unknownYear")}
            </p>
            {media.genres[0] && (
              <>
                <span className={cn("h-1 w-1 rounded-full", MEDIA_POSTER_OVERLAY_CLASSNAME.separatorDot)} />
                <p className={cn("truncate text-caption font-medium", MEDIA_POSTER_OVERLAY_CLASSNAME.captionText)}>
                  {media.genres[0]}
                </p>
              </>
            )}
            {showProgress ? (
              <>
                <span className={cn("h-1 w-1 rounded-full", MEDIA_POSTER_OVERLAY_CLASSNAME.separatorDot)} />
                <p className={cn("text-caption font-medium tabular-nums", MEDIA_POSTER_OVERLAY_CLASSNAME.captionText)}>
                  {progress.watched}/{progress.total}
                </p>
              </>
            ) : null}
          </div>
        </div>

        {/* TV Time-style progress bar — primary while still catching up;
            green once every released episode is watched. caughtUp (a
            renewed/returning show) gets a lighter shade of that same green
            instead of a separate color/badge — "done for now" without
            claiming the show itself is over. */}
        {showProgress ? (
          <Progress
            value={progress.watched}
            max={progress.total}
            aria-label={t("media.episodes")}
            className={cn("absolute inset-x-0 bottom-0 h-2 rounded-none", MEDIA_POSTER_OVERLAY_CLASSNAME.progressTrack)}
            indicatorClassName={cn(
              "shadow-sm duration-medium",
              tone === "finished" ? "bg-success" : tone === "caughtUp" ? "bg-success/60" : "bg-primary"
            )}
          />
        ) : showFinishedBar ? (
          <Progress
            value={100}
            aria-label={t("media.alreadySeen")}
            className="absolute inset-x-0 bottom-0 h-2 rounded-none bg-success shadow-sm"
            indicatorClassName="bg-success"
          />
        ) : null}
      </div>
    </div>
  );
}

export function MediaCard({
  media,
  progress,
  alreadySeen,
}: {
  media: MediaSummary;
  progress?: MediaCardProgress;
  alreadySeen?: boolean;
}) {
  return (
    <motion.div
      className="group"
      whileHover={{ y: -5, scale: 1.01 }}
      whileTap={{ scale: 0.97 }}
      transition={{ type: "spring", stiffness: 260, damping: 20 }}
    >
      <div className="relative">
        {media.mediaType === "movie" ? (
          <Link
            to="/movies/$movieId"
            params={{ movieId: String(media.id) }}
            className="block rounded-card focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
          >
            <MediaCardInner media={media} progress={progress} alreadySeen={alreadySeen} />
          </Link>
        ) : (
          <Link
            to="/series/$seriesId"
            params={{ seriesId: String(media.id) }}
            className="block rounded-card focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
          >
            <MediaCardInner media={media} progress={progress} alreadySeen={alreadySeen} />
          </Link>
        )}
        <MediaCardQuickActions media={media} />
      </div>
    </motion.div>
  );
}

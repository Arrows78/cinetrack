import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { MouseEvent as ReactMouseEvent } from "react";
import { useTranslation } from "react-i18next";
import { useQueryClient } from "@tanstack/react-query";
import { useRouter, useRouterState } from "@tanstack/react-router";
import {
  Bell,
  BellOff,
  Bookmark,
  BookmarkCheck,
  CalendarPlus,
  CheckCircle2,
  CirclePlay,
  Eye,
  EyeOff,
  Film,
  Moon,
  Search,
  Sun,
  Tv,
} from "lucide-react";
import type { LucideIcon } from "lucide-react";
import { useNavigationItems } from "@/shared/constants/navigation";
import { usePreferences } from "@/features/preferences/use-preferences";
import { defaultPreferences } from "@/shared/constants/preferences-schema";
import { shortcutMatchesEvent } from "@/shared/lib/keyboard-shortcut";
import { useSearch } from "@/features/media/use-search";
import { useMovieSeen } from "@/features/progress/use-progress";
import { useMarkWatchNext, useNextEpisodes } from "@/features/progress/use-watch-next";
import { LogWatchDialog } from "@/components/media/tracking/log-watch-dialog";
import { formatEpisodeCode } from "@/shared/utils/format";
import { useAvailabilityAlert } from "@/features/availability/use-availability-alerts";
import { useAddToLibraryToggle } from "@/features/library/use-add-to-library-toggle";
import { notificationService } from "@/features/desktop";
import { logger } from "@/shared/lib/logger";
import { useDebouncedValue } from "@/hooks/use-debounced-value";
import { Input } from "@/components/ui/input";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { IconTooltip } from "@/components/ui/tooltip";
import { toast } from "@/components/ui/use-toast";
import { queryKeys } from "@/shared/constants/query-keys";
import { DEBOUNCE_MS, MIN_SEARCH_QUERY_LENGTH } from "@/shared/constants/query";
import { DEFAULT_PREFERRED_REGION } from "@/shared/constants/discover";
import { cn } from "@/shared/lib/cn";
import { COMMAND_PALETTE_BACKDROP_CLASSNAME } from "@/shared/constants/decorative-gradients";
import type { MediaSummary, Movie, Series, TrackedSeriesItem } from "@/types/media";
import { useResolvedTheme } from "@/hooks/use-resolved-theme";

interface PaletteItem {
  key: string;
  label: string;
  sublabel?: string;
  icon: LucideIcon;
  section: "contextual" | "command" | "title";
  run: () => void;
  // Only ever set on a movie title result — lets that row render an extra
  // "Quick Log" affordance (mark watched without leaving the palette). Series
  // results deliberately don't get one: "watched" isn't a single well-defined
  // action for a series (which episode?), and guessing at one from a bare
  // search result risks logging progress the user didn't intend.
  quickLogMovie?: MediaSummary;
}

type CurrentDetailMedia =
  { mediaType: "movie"; id: number; media: Movie } | { mediaType: "series"; id: number; media: Series };

const MOVIE_DETAIL_PATH = /^\/movies\/(\d+)$/;
const SERIES_DETAIL_PATH = /^\/series\/(\d+)$/;

// The palette is mounted once, globally — it has no natural access to
// "which title is this page showing". Rather than refetch it (the detail
// page already did, seconds ago), this reads straight out of the same
// react-query cache that page populated, keyed exactly like
// useMovieDetails/useSeriesDetails already do. Returns null off a detail
// page, or if that page's own fetch hasn't resolved yet.
function useCurrentDetailMedia(): CurrentDetailMedia | null {
  const pathname = useRouterState({ select: (state) => state.location.pathname });
  const queryClient = useQueryClient();

  const movieMatch = MOVIE_DETAIL_PATH.exec(pathname);
  if (movieMatch) {
    const id = Number(movieMatch[1]);
    const media = queryClient.getQueryData<Movie>(queryKeys.remote.movieDetails(id));
    return media ? { mediaType: "movie", id, media } : null;
  }

  const seriesMatch = SERIES_DETAIL_PATH.exec(pathname);
  if (seriesMatch) {
    const id = Number(seriesMatch[1]);
    const media = queryClient.getQueryData<Series>(queryKeys.remote.seriesDetails(id));
    return media ? { mediaType: "series", id, media } : null;
  }

  return null;
}

const EMPTY_PLACEHOLDER_MEDIA: MediaSummary = {
  id: Number.NaN,
  mediaType: "movie",
  title: "",
  overview: "",
  genres: [],
  cast: [],
};

// The series page's next-episode actions resolve through the same watch-next
// lookup as the home page (keyed by series id only, so they share its cache).
// It only needs the identity fields; the counts are recomputed from progress.
function seriesStandIn(media: MediaSummary & { numberOfEpisodes?: number }): TrackedSeriesItem {
  return {
    id: `palette-${media.id}`,
    profileId: null,
    seriesId: media.id,
    title: media.title,
    posterPath: media.posterPath ?? null,
    backdropPath: media.backdropPath ?? null,
    totalEpisodes: media.numberOfEpisodes ?? 0,
    watchedEpisodes: 0,
    status: null,
    createdAt: "",
    updatedAt: "",
  };
}
const NO_SERIES: TrackedSeriesItem[] = [];

const TITLE_RESULTS_CAP = 5;

const foldForSearch = (value: string): string =>
  value
    .normalize("NFD")
    .replace(/\p{Diacritic}/gu, "")
    .toLowerCase();
const COMMAND_PALETTE_ROW_ID_PREFIX = "command-palette-row";

export function CommandPalette() {
  const { t } = useTranslation();
  const router = useRouter();
  const navigationItems = useNavigationItems();
  const preferences = usePreferences();
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [selectedIndex, setSelectedIndex] = useState(0);
  const itemRefs = useRef<Array<HTMLDivElement | null>>([]);
  const dialogRef = useRef<HTMLDivElement | null>(null);
  const previouslyFocusedRef = useRef<HTMLElement | null>(null);

  // Only actually searches once the palette is open and the query has real
  // content — an empty/short query short-circuits inside useSearch itself
  // (its own `enabled` gate), so this never fires a network request while
  // the palette is closed or the box is still empty.
  const debouncedQuery = useDebouncedValue(query, DEBOUNCE_MS);
  const titleSearch = useSearch(open ? debouncedQuery : "", "all");

  const navigate = useCallback(
    (to: string) => {
      setOpen(false);
      // Cast mirrors desktop-service.ts's own navigate() helper — the palette
      // (and title search results) build paths as plain strings rather than
      // picking from TanStack Router's literal route union.
      void router.navigate({ to: to as never });
    },
    [router]
  );

  // Toggles away from what's on screen: under "system", that's the OS's
  // current appearance, and picking one pins it explicitly.
  const nextTheme = useResolvedTheme() === "dark" ? "light" : "dark";
  const setPreference = preferences.setPreference;

  // Contextual actions — only meaningful on a movie/series detail page, so
  // the hooks below stay disabled (no IPC call at all) everywhere else:
  // useMovieSeen's own `enabled` gate gets NaN off a movie page,
  // useAvailabilityAlert and useAddToLibraryToggle take an explicit `enabled`
  // for the same reason, and useNextEpisodes gets an empty series list.
  const currentDetail = useCurrentDetailMedia();
  const region = preferences.data?.region ?? DEFAULT_PREFERRED_REGION;
  const providerIds = preferences.data?.preferredProviderIds ?? [];
  const alertMedia = currentDetail?.media ?? EMPTY_PLACEHOLDER_MEDIA;
  const alertQuery = useAvailabilityAlert(alertMedia, region, providerIds, { enabled: Boolean(currentDetail) });
  const movieSeenQuery = useMovieSeen(currentDetail?.mediaType === "movie" ? currentDetail.id : Number.NaN);
  const libraryToggle = useAddToLibraryToggle(alertMedia, { enabled: Boolean(currentDetail) });
  const [loggingWatch, setLoggingWatch] = useState(false);
  const seriesOnPage = currentDetail?.mediaType === "series" ? currentDetail.media : null;
  const seriesForNextEpisode = useMemo(
    () => (seriesOnPage ? [seriesStandIn(seriesOnPage)] : NO_SERIES),
    [seriesOnPage]
  );
  const nextEpisodeResult = useNextEpisodes(seriesForNextEpisode).results[0];
  const nextEpisode = nextEpisodeResult?.nextEpisode ?? null;
  const markWatchNext = useMarkWatchNext();

  const logWatch = async ({ watchedAt, note }: { watchedAt: string; note: string }) => {
    if (currentDetail?.mediaType !== "movie") return;
    const movie = currentDetail.media;
    setLoggingWatch(false);
    try {
      // Already seen: this watch is a rewatch, the movie stays one watch.
      if (movieSeenQuery.data) await movieSeenQuery.rewatchMovie({ movie, watchedAt, note: note || undefined });
      else await movieSeenQuery.toggleMovieSeen({ movie, watched: true, watchedAt, note: note || undefined });
      toast({ description: t("commandPalette.quickLogSuccess", { title: movie.title }), variant: "success" });
    } catch (error) {
      logger.error(`CommandPalette: logging a watch failed for movie ${movie.id}: ${String(error)}`);
      toast({ description: t("commandPalette.quickLogError"), variant: "error" });
    }
  };

  const contextualItems = useMemo<PaletteItem[]>(() => {
    if (!currentDetail) return [];
    const items: PaletteItem[] = [];

    items.push({
      key: "context-toggle-library",
      label: t(libraryToggle.isInLibrary ? "commandPalette.removeFromLibrary" : "media.addToLibrary"),
      icon: libraryToggle.isInLibrary ? BookmarkCheck : Bookmark,
      section: "contextual",
      run: () => {
        setOpen(false);
        void libraryToggle.toggle();
      },
    });

    if (currentDetail.mediaType === "movie") {
      const seen = Boolean(movieSeenQuery.data);
      const movie = currentDetail.media;
      items.push({
        key: "context-toggle-seen",
        label: t(seen ? "media.markUnseen" : "media.markSeen"),
        icon: seen ? EyeOff : Eye,
        section: "contextual",
        run: () => {
          setOpen(false);
          void movieSeenQuery.toggleMovieSeen({ movie, watched: !seen });
        },
      });
      items.push({
        key: "context-log-watch",
        label: t("commandPalette.logWatch"),
        icon: CalendarPlus,
        section: "contextual",
        run: () => {
          setOpen(false);
          setLoggingWatch(true);
        },
      });
    }

    if (currentDetail.mediaType === "series" && nextEpisode) {
      const code = formatEpisodeCode(nextEpisode.seasonNumber, nextEpisode.episodeNumber);
      const series = seriesStandIn(currentDetail.media);
      items.push({
        key: "context-log-next-episode",
        label: t("commandPalette.quickLogEpisode", { code }),
        icon: CheckCircle2,
        section: "contextual",
        run: () => {
          setOpen(false);
          void markWatchNext
            .markWatched({ series, episode: nextEpisode })
            .then(() =>
              toast({
                description: t("commandPalette.quickLogEpisodeSuccess", { code, title: series.title }),
                variant: "success",
              })
            )
            .catch((error: unknown) => {
              logger.error(`CommandPalette: quick log failed for series ${series.seriesId}: ${String(error)}`);
              toast({ description: t("commandPalette.quickLogError"), variant: "error" });
            });
        },
      });
      items.push({
        key: "context-open-next-episode",
        label: t("commandPalette.openNextEpisode", { code }),
        icon: CirclePlay,
        section: "contextual",
        run: () =>
          navigate(
            `/series/${currentDetail.id}/season/${nextEpisode.seasonNumber}/episode/${nextEpisode.episodeNumber}`
          ),
      });
    }

    const hasAlert = Boolean(alertQuery.data);
    items.push({
      key: "context-toggle-alert",
      label: t(hasAlert ? "availability.disableAlert" : "availability.alert"),
      icon: hasAlert ? BellOff : Bell,
      section: "contextual",
      run: () => {
        setOpen(false);
        void (async () => {
          if (!hasAlert && !(await notificationService.requestPermission())) return;
          await alertQuery.toggle();
        })();
      },
    });

    return items;
    // eslint-disable-next-line react-hooks/exhaustive-deps -- movieSeenQuery/alertQuery/libraryToggle carry their own reactive .data already listed
  }, [currentDetail, movieSeenQuery.data, alertQuery.data, libraryToggle.isInLibrary, nextEpisode, navigate, t]);

  const commands = useMemo<PaletteItem[]>(() => {
    const pages: PaletteItem[] = navigationItems.map((item) => ({
      key: `page-${item.to}`,
      label: item.label,
      icon: item.icon,
      section: "command",
      run: () => navigate(item.to),
    }));
    const actions: PaletteItem[] = [
      {
        key: "action-theme",
        label: t(nextTheme === "light" ? "commandPalette.switchToLight" : "commandPalette.switchToDark"),
        icon: nextTheme === "light" ? Sun : Moon,
        section: "command",
        run: () => {
          setOpen(false);
          setPreference({ key: "theme", value: nextTheme });
        },
      },
    ];
    return [...actions, ...contextualItems, ...pages];
  }, [navigationItems, nextTheme, t, setPreference, contextualItems, navigate]);

  // Accent- and case-insensitive, so "parametres" finds "Paramètres".
  const filteredCommands = useMemo(() => {
    const needle = foldForSearch(query.trim());
    return commands.filter((item) => foldForSearch(item.label).includes(needle));
  }, [commands, query]);

  const titleResults = useMemo<PaletteItem[]>(() => {
    if (debouncedQuery.trim().length < MIN_SEARCH_QUERY_LENGTH) return [];
    return titleSearch.items.slice(0, TITLE_RESULTS_CAP).map((media) => ({
      key: `title-${media.mediaType}-${media.id}`,
      label: media.title,
      sublabel: media.year ? String(media.year) : undefined,
      icon: media.mediaType === "movie" ? Film : Tv,
      section: "title",
      run: () => navigate(media.mediaType === "movie" ? `/movies/${media.id}` : `/series/${media.id}`),
      quickLogMovie: media.mediaType === "movie" ? media : undefined,
    }));
  }, [titleSearch.items, debouncedQuery, navigate]);

  const results = useMemo(() => [...filteredCommands, ...titleResults], [filteredCommands, titleResults]);
  const isSearchingTitles =
    debouncedQuery.trim().length >= MIN_SEARCH_QUERY_LENGTH && query === debouncedQuery && titleSearch.isLoading;

  // Reset the selection to the top result whenever the query changes or the
  // palette re-opens. Adjusted during render (React's documented pattern for
  // this) rather than in a useEffect, which would call setState after an
  // extra commit and trigger a cascading re-render for no benefit here.
  const [resetKey, setResetKey] = useState({ query, open });
  if (resetKey.query !== query || resetKey.open !== open) {
    setResetKey({ query, open });
    setSelectedIndex(0);
  }

  // Keyboard handling reads from this ref rather than closing over
  // `results`/`selectedIndex`/`open` directly, so the global listener only
  // needs to be attached once (see load-more-button.tsx for the same
  // pattern) instead of re-subscribing on every keystroke.
  const stateRef = useRef({ open, results, selectedIndex });
  useEffect(() => {
    stateRef.current = { open, results, selectedIndex };
  }, [open, results, selectedIndex]);

  // Read via a ref (not a dependency on the keydown effect below, which
  // intentionally only subscribes once) so a remapped shortcut in Settings
  // takes effect immediately without tearing down and re-adding the
  // window listener.
  const shortcutRef = useRef(preferences.data?.commandPaletteShortcut ?? defaultPreferences.commandPaletteShortcut);
  useEffect(() => {
    shortcutRef.current = preferences.data?.commandPaletteShortcut ?? defaultPreferences.commandPaletteShortcut;
  }, [preferences.data?.commandPaletteShortcut]);

  useEffect(() => {
    itemRefs.current[selectedIndex]?.scrollIntoView({ block: "nearest" });
  }, [selectedIndex]);

  // Focus-return half of the focus trap (see the Tab handling below for the
  // other half): every other dialog in the app (Sheet, ConfirmDialog, ...)
  // gets this for free from Radix; this palette is a hand-rolled overlay, so
  // it has to be done explicitly. The *capture* has to happen synchronously
  // before setOpen(true) is even called, not in a useEffect keyed on `open`
  // — the search input's `autoFocus` steals focus during the same commit
  // that mounts it, which runs before any passive effect fires, so an
  // effect reading document.activeElement here would already see the input.
  useEffect(() => {
    if (open) return;
    previouslyFocusedRef.current?.focus();
    previouslyFocusedRef.current = null;
  }, [open]);

  useEffect(() => {
    const keyboard = (event: KeyboardEvent) => {
      if (shortcutMatchesEvent(shortcutRef.current, event)) {
        event.preventDefault();
        if (!stateRef.current.open) previouslyFocusedRef.current = document.activeElement as HTMLElement | null;
        setOpen((value) => !value);
        return;
      }
      if (!stateRef.current.open) return;
      if (event.key === "Escape") {
        setOpen(false);
        return;
      }
      if (event.key === "Tab") {
        const focusable = dialogRef.current?.querySelectorAll<HTMLElement>(
          'input, button:not([disabled]), [href], [tabindex]:not([tabindex="-1"])'
        );
        if (!focusable || focusable.length === 0) return;
        event.preventDefault();
        const list = Array.from(focusable);
        const currentIndex = list.indexOf(document.activeElement as HTMLElement);
        const nextIndex = event.shiftKey
          ? (currentIndex - 1 + list.length) % list.length
          : (currentIndex + 1) % list.length;
        list[nextIndex]?.focus();
        return;
      }
      if (event.key === "ArrowDown") {
        event.preventDefault();
        setSelectedIndex((index) => Math.min(index + 1, stateRef.current.results.length - 1));
        return;
      }
      if (event.key === "ArrowUp") {
        event.preventDefault();
        setSelectedIndex((index) => Math.max(index - 1, 0));
        return;
      }
      if (event.key === "Enter") {
        // The Enter that accepts an IME candidate (CJK input, dead-key
        // accents on some layouts) is part of typing the query, not a request
        // to run the selected row.
        if (event.isComposing) return;
        const item = stateRef.current.results[stateRef.current.selectedIndex];
        if (item) item.run();
      }
    };
    const external = () => {
      if (!stateRef.current.open) previouslyFocusedRef.current = document.activeElement as HTMLElement | null;
      setOpen(true);
    };
    window.addEventListener("keydown", keyboard);
    window.addEventListener("cinetrack:command-palette", external);
    return () => {
      window.removeEventListener("keydown", keyboard);
      window.removeEventListener("cinetrack:command-palette", external);
    };
  }, []);

  const contextualResults = results.filter((item) => item.section === "contextual");
  const commandResults = results.filter((item) => item.section === "command");
  const titleResultsOnly = results.filter((item) => item.section === "title");
  const registerItemRef = (index: number, node: HTMLDivElement | null) => {
    itemRefs.current[index] = node;
  };

  return (
    <>
      {open ? (
        // Backdrop click-to-dismiss is a mouse-only convenience; Escape (handled
        // above) is already the keyboard equivalent, so this is intentionally
        // exempt from needing its own keyboard handler.
        // eslint-disable-next-line jsx-a11y/no-static-element-interactions
        <div
          className={cn(
            "fixed inset-0 z-command-palette grid place-items-start p-4 pt-[12vh] backdrop-blur-sm",
            COMMAND_PALETTE_BACKDROP_CLASSNAME
          )}
          onMouseDown={() => setOpen(false)}
        >
          {/* eslint-disable-next-line jsx-a11y/no-noninteractive-element-interactions --
              onMouseDown here only stops the backdrop's close-on-click from firing when
              clicking inside the dialog; it has no keyboard/screen-reader-relevant effect. */}
          <div
            ref={dialogRef}
            role="dialog"
            aria-modal="true"
            aria-label={t("commandPalette.dialogLabel")}
            className="mx-auto w-full max-w-xl overflow-hidden rounded-shell border border-border bg-card shadow-2xl"
            onMouseDown={(event) => event.stopPropagation()}
          >
            <div className="relative flex items-center border-b border-border">
              <Search className="pointer-events-none absolute left-4 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
              <Input
                // Autofocusing the search field is this palette's sole purpose the
                // moment it opens (Cmd/Ctrl+K); focus-return (above) already restores
                // the caller's focus once it closes.
                // eslint-disable-next-line jsx-a11y/no-autofocus
                autoFocus
                value={query}
                onChange={(event) => setQuery(event.target.value)}
                placeholder={t("commandPalette.searchPlaceholder")}
                aria-label={t("commandPalette.searchPlaceholder")}
                aria-activedescendant={results.length ? `${COMMAND_PALETTE_ROW_ID_PREFIX}-${selectedIndex}` : undefined}
                className="h-14 rounded-none border-none bg-transparent pl-11 pr-16 ring-offset-0 focus-visible:ring-0"
              />
              <kbd className="absolute right-4 top-1/2 -translate-y-1/2 rounded border px-2 py-1 text-caption text-muted-foreground">
                Esc
              </kbd>
            </div>
            <div
              role="listbox"
              aria-label={t("commandPalette.resultsLabel")}
              className="max-h-96 overflow-y-auto p-2 pb-3"
            >
              {contextualResults.length ? (
                <p className="px-3 pb-1 pt-2 text-caption font-medium uppercase tracking-wide text-muted-foreground">
                  {t("commandPalette.onThisPage")}
                </p>
              ) : null}
              {contextualResults.map((item) => {
                const index = results.indexOf(item);
                return (
                  <PaletteRow
                    key={item.key}
                    item={item}
                    index={index}
                    selectedIndex={selectedIndex}
                    onRegisterRef={registerItemRef}
                    onHover={setSelectedIndex}
                  />
                );
              })}

              {commandResults.map((item) => {
                const index = results.indexOf(item);
                return (
                  <PaletteRow
                    key={item.key}
                    item={item}
                    index={index}
                    selectedIndex={selectedIndex}
                    onRegisterRef={registerItemRef}
                    onHover={setSelectedIndex}
                  />
                );
              })}

              {titleResultsOnly.length || isSearchingTitles ? (
                <p className="px-3 pb-1 pt-3 text-caption font-medium uppercase tracking-wide text-muted-foreground">
                  {isSearchingTitles ? t("commandPalette.searchingTitles") : t("commandPalette.titles")}
                </p>
              ) : null}
              {titleResultsOnly.map((item) => {
                const index = results.indexOf(item);
                return (
                  <PaletteRow
                    key={item.key}
                    item={item}
                    index={index}
                    selectedIndex={selectedIndex}
                    onRegisterRef={registerItemRef}
                    onHover={setSelectedIndex}
                  />
                );
              })}

              {!results.length && !isSearchingTitles ? (
                <p className="px-3 py-6 text-center text-body-sm text-muted-foreground">{t("pages.noResults")}</p>
              ) : null}
            </div>
          </div>
        </div>
      ) : null}
      {/* Rendered even while the palette itself is closed: clicking the
          contextual library action closes the palette immediately, and if
          that click turns out to be blocked (real progress on the title),
          this is what surfaces the confirmation to finish the removal. */}
      <ConfirmDialog
        open={libraryToggle.confirmingForceRemove}
        onOpenChange={(open) => !open && !libraryToggle.isSaving && libraryToggle.setConfirmingForceRemove(open)}
        title={t("library.removeConfirmTitle")}
        description={t("library.removeConfirmDescription")}
        confirmLabel={t("library.remove")}
        cancelLabel={t("common.cancel")}
        isConfirming={libraryToggle.isSaving}
        onConfirm={() => void libraryToggle.confirmForceRemove()}
      />
      <LogWatchDialog
        open={loggingWatch}
        onOpenChange={setLoggingWatch}
        title={currentDetail?.media.title ?? ""}
        onConfirm={(watch) => void logWatch(watch)}
      />
    </>
  );
}

function PaletteRow({
  item,
  index,
  selectedIndex,
  onRegisterRef,
  onHover,
}: {
  item: PaletteItem;
  index: number;
  selectedIndex: number;
  onRegisterRef: (index: number, node: HTMLDivElement | null) => void;
  onHover: (index: number) => void;
}) {
  const Icon = item.icon;
  const isSelected = index === selectedIndex;
  return (
    <div
      className={cn(
        "flex w-full items-center gap-1 rounded-xl transition-colors",
        isSelected ? "bg-muted" : "hover:bg-muted/60"
      )}
    >
      {/* role="option", not a <button>: this row's selection is driven by the
          input's aria-activedescendant + the global arrow-key/Enter handler
          (virtual focus), not by giving the row itself real DOM focus — a
          focusable button here would fight that model and widen the Tab
          trap for no benefit. tabIndex={-1} keeps it out of the tab order
          while still clickable for mouse users; the keyboard equivalent of
          this onClick is the global Enter handler above, which the linter
          can't see from here. */}
      {/* eslint-disable-next-line jsx-a11y/click-events-have-key-events */}
      <div
        ref={(node) => onRegisterRef(index, node)}
        id={`${COMMAND_PALETTE_ROW_ID_PREFIX}-${index}`}
        role="option"
        tabIndex={-1}
        className="flex min-w-0 flex-1 items-center gap-3 px-3 py-3 text-left"
        aria-selected={isSelected}
        onMouseEnter={() => onHover(index)}
        onClick={item.run}
      >
        <Icon className="size-4 text-primary" />
        <span className="min-w-0 flex-1 truncate">{item.label}</span>
        {item.sublabel ? (
          <>
            {" "}
            <span className="shrink-0 text-caption text-muted-foreground">{item.sublabel}</span>
          </>
        ) : null}
      </div>
      {item.quickLogMovie ? <QuickLogButton media={item.quickLogMovie} /> : null}
    </div>
  );
}

// Sits as a sibling of the row's own role="option" element (never nested
// inside it — nested interactive elements are invalid HTML and would make
// the row's click target ambiguous) so a click here can mark the movie watched
// without triggering the row's own navigate-away action.
function QuickLogButton({ media }: { media: MediaSummary }) {
  const { t } = useTranslation();
  const movieSeen = useMovieSeen(media.id);
  const alreadyWatched = Boolean(movieSeen.data);
  const label = t(alreadyWatched ? "commandPalette.quickLogDone" : "commandPalette.quickLog");

  const handleClick = (event: ReactMouseEvent<HTMLButtonElement>) => {
    event.stopPropagation();
    if (alreadyWatched || movieSeen.isSaving) return;
    void (async () => {
      try {
        await movieSeen.toggleMovieSeen({ movie: media, watched: true });
        toast({ description: t("commandPalette.quickLogSuccess", { title: media.title }), variant: "success" });
      } catch (error) {
        logger.error(`CommandPalette: quick log failed for movie ${media.id}: ${String(error)}`);
        toast({ description: t("commandPalette.quickLogError"), variant: "error" });
      }
    })();
  };

  return (
    <IconTooltip label={label}>
      <button
        type="button"
        aria-label={label}
        disabled={alreadyWatched || movieSeen.isSaving}
        onClick={handleClick}
        className={cn(
          "mr-2 flex size-8 shrink-0 items-center justify-center rounded-2xl transition-colors",
          alreadyWatched ? "text-success" : "text-muted-foreground hover:bg-muted hover:text-foreground"
        )}
      >
        <CheckCircle2 className="size-4" aria-hidden="true" />
      </button>
    </IconTooltip>
  );
}

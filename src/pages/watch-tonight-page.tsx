import { defaultPreferences } from "@/shared/constants/preferences-schema";
import { useEffect, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { Link, useNavigate, useSearch as useRouteSearch } from "@tanstack/react-router";
import { Dices, Popcorn } from "lucide-react";
import { AnimatePresence, motion } from "framer-motion";
import { ActiveFilterChips, type ActiveFilterChip } from "@/components/media/library/active-filter-chips";
import { AddToLibraryButton } from "@/components/media/tracking/add-to-library-button";
import { NotInterestedButton } from "@/components/media/discover/not-interested-button";
import { HideWatchedToggle } from "@/components/media/library/hide-watched-toggle";
import { MediaDetailsHero } from "@/components/media/detail/media-details-hero";
import { SectionHeader } from "@/components/media/primitives/section-header";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { FormField } from "@/components/ui/form-field";
import { Input } from "@/components/ui/input";
import { Panel } from "@/components/ui/panel";
import { Select } from "@/components/ui/select";
import { SettingToggle } from "@/components/ui/setting-toggle";
import { Sheet, SheetContent, SheetDescription, SheetTitle, SheetTrigger } from "@/components/ui/sheet";
import { MediaGrid } from "@/components/media/primitives/media-grid";
import { EmptyState } from "@/components/states/empty-state";
import { GridSkeleton } from "@/components/states/loading-skeletons";
import { DegradedModeBadge } from "@/components/states/degraded-mode-badge";
import { RemoteErrorState } from "@/components/states/remote-error-state";
import { isDegradedRemoteError } from "@/shared/lib/errors";
import { ORIGIN_COUNTRIES, PLATFORMS } from "@/shared/constants/discover";
import { usePreferences } from "@/features/preferences/use-preferences";
import { useDebouncedValue } from "@/hooks/use-debounced-value";
import { useMergedGenres } from "@/features/media/use-merged-genres";
import { useWatchTonightPicks } from "@/features/watch-tonight/use-watch-tonight";
import type { WatchTonightReason } from "@/features/watch-tonight";
import { DEBOUNCE_MS } from "@/shared/constants/query";
import { SPRING, TWEEN_BASE, TWEEN_FAST } from "@/shared/motion/tokens";
import { formatRuntime } from "@/shared/utils/format";
import type { Movie, Series } from "@/types/media";

type WatchTonightMedia = (Movie | Series) & { watchTonightReason: WatchTonightReason | null };

const DEFAULT_RUNTIME = "120";

const MY_SERVICES_VALUE = "mine";

// Quick presets for the duration field — the raw number input stays for
// precise values, these just save the common cases a click instead of typing.
const DURATION_PRESETS = [
  { minutes: 30, labelKey: "watchTonight.durationPreset30" },
  { minutes: 60, labelKey: "watchTonight.durationPreset60" },
  { minutes: 120, labelKey: "watchTonight.durationPreset120" },
] as const;

// Two separate <Link> branches (rather than one with a conditional `to`) so
// each Link's `to`/`params` pair stays a matched literal — same pattern
// MediaCard uses for its own movie/series routing.
function ViewDetailsButton({ media }: { media: Movie | Series }) {
  const { t } = useTranslation();
  return media.mediaType === "movie" ? (
    <Button asChild variant="outline">
      <Link to="/movies/$movieId" params={{ movieId: String(media.id) }}>
        {t("watchTonight.viewDetails")}
      </Link>
    </Button>
  ) : (
    <Button asChild variant="outline">
      <Link to="/series/$seriesId" params={{ seriesId: String(media.id) }}>
        {t("watchTonight.viewDetails")}
      </Link>
    </Button>
  );
}

function WatchTonightReasonBadge({ reason }: { reason: WatchTonightReason | null }) {
  const { t } = useTranslation();
  if (!reason) return null;
  const label = (() => {
    switch (reason.kind) {
      case "genre":
        return t("watchTonight.reasonGenre", { genre: t(reason.genreLabelKey) });
      case "becauseYouLiked":
        return t("watchTonight.reasonBecauseYouLiked", { title: reason.title });
      case "availableOn":
        return t("watchTonight.reasonAvailableOn", { provider: reason.providerName });
      case "underTwoHours":
        return t("watchTonight.reasonUnderTwoHours");
      case "highlyRated":
        return t("watchTonight.reasonHighlyRated");
    }
  })();
  return (
    <Badge variant="outline" className="w-fit">
      {label}
    </Badge>
  );
}

// Featuring one large pick (instead of an equal-weight grid) is the point of
// a "decide for me" feature — MediaDetailsHero renders everything else a
// hero pick needs (backdrop, title, genres), with the pick's buttons in its
// `actions` slot. Overview isn't one of them (movie/series detail pages have
// their own separate Overview panel instead): this is the
// one surface with no such panel to fall back on, so it renders its own
// copy directly, in the same style detail pages use for theirs.
function WatchTonightHeroPick({ media, onDismissed }: { media: WatchTonightMedia; onDismissed: () => void }) {
  const { t } = useTranslation();
  return (
    <div className="space-y-4">
      <MediaDetailsHero
        media={media}
        actions={
          <>
            <AddToLibraryButton media={media} />
            <ViewDetailsButton media={media} />
            <NotInterestedButton media={media} onDismissed={onDismissed} />
          </>
        }
      />
      <WatchTonightReasonBadge reason={media.watchTonightReason} />
      <Panel tone="subtle" className="p-6">
        <p className="text-body-lg text-muted-foreground">{media.overview || t("media.noOverview")}</p>
      </Panel>
    </div>
  );
}

export function WatchTonightPage() {
  const { t } = useTranslation();
  const genres = useMergedGenres();
  const preferences = usePreferences();
  const navigate = useNavigate({ from: "/watch-tonight" });
  // Typed against watchTonightRoute's own validateSearch (router-config.tsx).
  // `seed` (the reroll driver) deliberately stays out of the URL — see that
  // schema's own comment — since a shared/reopened link should re-roll, not
  // pin the exact same pick forever.
  const routeSearch = useRouteSearch({ from: "/watch-tonight" });
  const genreId = routeSearch.genreId ?? "";
  // Comma-separated provider ids (plus the "mine" pseudo-value) rather than a
  // schema array — keeps the route's validateSearch untouched (still a plain
  // string) while letting several platforms be selected at once.
  const selectedProviderKeys = routeSearch.provider ? routeSearch.provider.split(",").filter(Boolean) : [];
  const originCountry = routeSearch.originCountry ?? "";
  const libraryOnly = routeSearch.libraryOnly === true;
  // runtime=0 in the URL is the explicit "no cap" the duration chip's
  // remove action writes; an absent param is the untouched 120 default.
  // Compared numerically rather than against the literal 0 so a raw "0"
  // (anything that hands this through without zod's coercion) can't slip
  // past as a real 0-minute cap, which would filter every result away.
  const runtimeParam = routeSearch.runtime === undefined ? undefined : Number(routeSearch.runtime);
  const urlRuntime =
    runtimeParam === undefined || Number.isNaN(runtimeParam)
      ? DEFAULT_RUNTIME
      : runtimeParam <= 0
        ? ""
        : String(runtimeParam);

  const setGenreId = (value: string) =>
    void navigate({ search: (prev) => ({ ...prev, genreId: value || undefined }), replace: true });
  const setProviderKeys = (keys: string[]) =>
    void navigate({
      search: (prev) => ({ ...prev, provider: keys.length ? keys.join(",") : undefined }),
      replace: true,
    });
  const toggleProviderKey = (key: string) =>
    setProviderKeys(
      selectedProviderKeys.includes(key)
        ? selectedProviderKeys.filter((existing) => existing !== key)
        : [...selectedProviderKeys, key]
    );
  const setOriginCountry = (value: string) =>
    void navigate({ search: (prev) => ({ ...prev, originCountry: value || undefined }), replace: true });
  const setLibraryOnly = (value: boolean) =>
    void navigate({ search: (prev) => ({ ...prev, libraryOnly: value || undefined }), replace: true });

  // Runtime is a free-text number input, not an atomic select change, so it
  // needs the same "buffer locally, debounce to the URL, don't let our own
  // round-trip clobber in-progress typing" guard as SearchPage's query field
  // (search-page.tsx). The local state is the raw field text ("" = no cap);
  // toUrlRuntime maps it to the schema's three states.
  const toUrlRuntime = (value: string) => (value === DEFAULT_RUNTIME ? undefined : value === "" ? 0 : Number(value));
  const lastPushedRuntimeRef = useRef<number | undefined>(toUrlRuntime(urlRuntime));
  const [runtime, setRuntime] = useState(urlRuntime);
  const [prevUrlRuntime, setPrevUrlRuntime] = useState(urlRuntime);
  if (urlRuntime !== prevUrlRuntime) {
    setPrevUrlRuntime(urlRuntime);
    if (toUrlRuntime(urlRuntime) !== lastPushedRuntimeRef.current) setRuntime(urlRuntime);
  }
  const debouncedRuntime = useDebouncedValue(runtime, DEBOUNCE_MS);
  useEffect(() => {
    const nextRuntime = toUrlRuntime(debouncedRuntime);
    if (nextRuntime === lastPushedRuntimeRef.current) return;
    lastPushedRuntimeRef.current = nextRuntime;
    void navigate({ search: (prev) => ({ ...prev, runtime: nextRuntime }), replace: true });
  }, [debouncedRuntime, navigate]);

  const [seed, setSeed] = useState(0);
  const [platformSheetOpen, setPlatformSheetOpen] = useState(false);
  const selectedGenre = genres.find((genre) => String(genre.id) === genreId);
  const preferredProviderIds = preferences.data?.preferredProviderIds ?? [];
  const resolvedProvider: number | number[] | undefined = (() => {
    if (!selectedProviderKeys.length) return undefined;
    const ids = new Set<number>();
    for (const key of selectedProviderKeys) {
      if (key === MY_SERVICES_VALUE) preferredProviderIds.forEach((id) => ids.add(id));
      else ids.add(Number(key));
    }
    if (!ids.size) return undefined;
    return ids.size === 1 ? [...ids][0] : [...ids];
  })();
  // "My services" with none saved would otherwise search every platform while
  // still reading "My services": say so instead of suggesting titles the user
  // cannot stream.
  const noServicesConfigured =
    selectedProviderKeys.length > 0 &&
    selectedProviderKeys.every((key) => key === MY_SERVICES_VALUE) &&
    preferences.data !== undefined &&
    preferredProviderIds.length === 0;
  const hideWatched = preferences.data?.hideWatchedInDiscovery ?? defaultPreferences.hideWatchedInDiscovery;

  const query = useWatchTonightPicks(
    {
      genreMovie: selectedGenre?.movieId || undefined,
      genreSeries: selectedGenre?.seriesId || undefined,
      provider: resolvedProvider,
      // A non-positive value means "no cap", never a real 0-minute filter.
      maxRuntime: Number(debouncedRuntime) > 0 ? Number(debouncedRuntime) : undefined,
      hideWatched,
      originCountry: originCountry || undefined,
      libraryOnly: libraryOnly || undefined,
    },
    seed,
    { enabled: !noServicesConfigured }
  );

  const combined: WatchTonightMedia[] = [...(query.data?.movies ?? []), ...(query.data?.series ?? [])];
  const isEmpty = combined.length === 0;
  // Deterministic on the current batch + seed (rather than a fresh random
  // draw on every render) so the featured pick doesn't jump around on
  // unrelated re-renders — it only changes when the batch itself changes or
  // the dice button bumps the seed.
  const heroIndex = combined.length ? seed % combined.length : 0;
  const hero = combined[heroIndex];
  const alternates = combined.filter((_item, index) => index !== heroIndex);

  const selectedCountry = ORIGIN_COUNTRIES.find((country) => country.code === originCountry);
  const selectedProviderLabels = selectedProviderKeys
    .map((key) =>
      key === MY_SERVICES_VALUE
        ? t("watchTonight.myServices")
        : PLATFORMS.find((item) => String(item.id) === key)?.label
    )
    .filter((label): label is string => Boolean(label));
  const platformButtonLabel =
    selectedProviderLabels.length === 0
      ? t("watchTonight.allPlatforms")
      : selectedProviderLabels.length === 1
        ? selectedProviderLabels[0]
        : t("watchTonight.platformsSelectedCount", { count: selectedProviderLabels.length });

  // Genre, provider and country each read as unset when empty, so their
  // chips only appear once one is picked; duration is the odd one out, since
  // its 120 default is itself a real, active filter (see its chip below).
  const chips: ActiveFilterChip[] = [
    selectedGenre
      ? {
          key: "genre",
          label: t("filters.chips.genre", { value: t(selectedGenre.labelKey) }),
          onRemove: () => setGenreId(""),
        }
      : null,
    selectedProviderLabels.length
      ? {
          key: "provider",
          label: t("filters.chips.provider", { value: selectedProviderLabels.join(", ") }),
          onRemove: () => setProviderKeys([]),
        }
      : null,
    // Shown for the 120-minute default too, not just an edited value: the
    // default is a real, results-shrinking cap (it quietly excludes every
    // long film), so leaving it off the chips row told the user they had no
    // filters applied when they did. Removing it clears the cap outright
    // rather than snapping back to 120 — otherwise the chip would be
    // un-removable.
    runtime
      ? {
          key: "duration",
          label: t("filters.chips.duration", { value: formatRuntime(Number(runtime)) }),
          onRemove: () => setRuntime(""),
        }
      : null,
    selectedCountry
      ? {
          key: "origin",
          label: t("filters.chips.origin", { value: t(selectedCountry.labelKey) }),
          onRemove: () => setOriginCountry(""),
        }
      : null,
    libraryOnly
      ? { key: "libraryOnly", label: t("filters.chips.libraryOnly"), onRemove: () => setLibraryOnly(false) }
      : null,
  ].filter((chip): chip is ActiveFilterChip => chip !== null);
  const clearAllFilters = () => {
    setGenreId("");
    setProviderKeys([]);
    // Clears the cap rather than restoring 120 — "clear all" has to agree
    // with what removing the duration chip on its own does.
    setRuntime("");
    setOriginCountry("");
    setLibraryOnly(false);
  };

  return (
    <div className="space-y-8">
      <SectionHeader
        title={t("watchTonight.title")}
        subtitle={t("watchTonight.description")}
        icon={Dices}
        isPageTitle
      />
      {/* items-start (not items-end): Max duration is taller than its
          siblings once its presets render below the input, and items-end
          would align every field's *bottom* edge — pushing Max duration's
          own input row up out of line with the others. items-start aligns
          every field's top (its label) instead, so every input/control row
          lines up regardless of what extra content trails after one of them. */}
      <div className="flex flex-col gap-3 animate-in sm:flex-row sm:flex-wrap sm:items-start">
        <FormField label={t("watchTonight.genre")}>
          {() => (
            <Select value={genreId} onChange={(e) => setGenreId(e.target.value)}>
              <option value="">{t("watchTonight.allGenres")}</option>
              {genres.map((genre) => (
                <option key={genre.id} value={genre.id}>
                  {t(genre.labelKey)}
                </option>
              ))}
            </Select>
          )}
        </FormField>
        <FormField label={t("watchTonight.platform")}>
          {() => (
            <Sheet open={platformSheetOpen} onOpenChange={setPlatformSheetOpen}>
              <SheetTrigger asChild>
                <Button type="button" variant="outline" size="sm" className="justify-between">
                  {platformButtonLabel}
                </Button>
              </SheetTrigger>
              <SheetContent side="bottom" size="sm" closeLabel={t("common.close")}>
                <SheetTitle>{t("watchTonight.platform")}</SheetTitle>
                <SheetDescription>{t("watchTonight.platformsSheetDescription")}</SheetDescription>
                <div className="mt-4 space-y-3 overflow-y-auto">
                  {preferredProviderIds.length > 0 ? (
                    <label className="flex items-center gap-2 text-body-sm">
                      <Checkbox
                        checked={selectedProviderKeys.includes(MY_SERVICES_VALUE)}
                        onChange={() => toggleProviderKey(MY_SERVICES_VALUE)}
                      />
                      {t("watchTonight.myServices")}
                    </label>
                  ) : null}
                  {PLATFORMS.map((platform) => (
                    <label key={platform.id} className="flex items-center gap-2 text-body-sm">
                      <Checkbox
                        checked={selectedProviderKeys.includes(String(platform.id))}
                        onChange={() => toggleProviderKey(String(platform.id))}
                      />
                      {platform.label}
                    </label>
                  ))}
                </div>
              </SheetContent>
            </Sheet>
          )}
        </FormField>
        <FormField label={t("watchTonight.maxDuration")}>
          {() => (
            <div className="flex flex-col gap-2">
              <Input
                size="sm"
                type="number"
                min="30"
                step="15"
                value={runtime}
                onChange={(e) => setRuntime(e.target.value)}
              />
              <div className="flex flex-wrap gap-1.5">
                {DURATION_PRESETS.map((preset) => (
                  <Button
                    key={preset.minutes}
                    type="button"
                    variant={runtime === String(preset.minutes) ? "default" : "outline"}
                    size="sm"
                    onClick={() => setRuntime(String(preset.minutes))}
                  >
                    {t(preset.labelKey)}
                  </Button>
                ))}
              </div>
            </div>
          )}
        </FormField>
        <FormField label={t("watchTonight.originCountry")}>
          {() => (
            <Select value={originCountry} onChange={(e) => setOriginCountry(e.target.value)}>
              <option value="">{t("watchTonight.allOriginCountries")}</option>
              {ORIGIN_COUNTRIES.map((country) => (
                <option key={country.code} value={country.code}>
                  {t(country.labelKey)}
                </option>
              ))}
            </Select>
          )}
        </FormField>
        {/* Matches FormField's own label row (same classes, empty text) so
            items-start above lines this button up with the other fields'
            inputs instead of with their labels — this button has no label
            of its own to occupy that first row. */}
        <div className="grid gap-1.5 text-body-sm font-medium">
          <span aria-hidden="true" className="invisible">
            &nbsp;
          </span>
          <Button type="button" onClick={() => setSeed((value) => value + 1)}>
            {/* Rolls a half turn more on every pick, so the dice visibly "throw". */}
            <motion.span className="mr-2 inline-flex" animate={{ rotate: seed * 180 }} transition={SPRING.gentle}>
              <Dices className="size-4" />
            </motion.span>
            {t("watchTonight.retry")}
          </Button>
        </div>
      </div>
      <ActiveFilterChips chips={chips} onClearAll={clearAllFilters} />
      <div className="flex flex-wrap justify-end gap-2">
        {/* Strict mode: without it a search with no planned match quietly
            turns into catalogue suggestions; with it, it never does. */}
        <SettingToggle
          label={t("watchTonight.libraryOnly")}
          pressed={libraryOnly}
          onPressedChange={() => setLibraryOnly(!libraryOnly)}
        />
        <HideWatchedToggle />
      </div>
      {noServicesConfigured ? (
        <EmptyState
          icon={Popcorn}
          title={t("watchTonight.noServicesTitle")}
          description={t("watchTonight.noServicesDesc")}
        />
      ) : null}
      {!noServicesConfigured && query.isPending ? <GridSkeleton count={8} /> : null}
      {!noServicesConfigured && query.isError && (!query.isRefetchError || !isDegradedRemoteError(query.error)) ? (
        <RemoteErrorState error={query.error} onRetry={() => void query.refetch()} />
      ) : null}
      {!noServicesConfigured && query.isRefetchError && isDegradedRemoteError(query.error) ? (
        <DegradedModeBadge />
      ) : null}
      {!noServicesConfigured && !query.isPending && (!query.isError || query.isRefetchError) ? (
        isEmpty ? (
          libraryOnly ? (
            <EmptyState
              icon={Popcorn}
              title={t("watchTonight.libraryOnlyEmptyTitle")}
              description={t("watchTonight.libraryOnlyEmptyDesc")}
              action={<Button onClick={() => setLibraryOnly(false)}>{t("watchTonight.libraryOnlyEmptyCta")}</Button>}
            />
          ) : (
            <EmptyState icon={Popcorn} title={t("watchTonight.emptyTitle")} description={t("watchTonight.emptyDesc")} />
          )
        ) : (
          <div className="space-y-6">
            {/* A new pick fades in as the previous one fades out. */}
            <AnimatePresence initial={false} mode="popLayout">
              {hero ? (
                <motion.div
                  key={`${hero.mediaType}-${hero.id}`}
                  initial={{ opacity: 0, y: 8 }}
                  animate={{ opacity: 1, y: 0, transition: TWEEN_BASE }}
                  exit={{ opacity: 0, transition: TWEEN_FAST }}
                >
                  <WatchTonightHeroPick media={hero} onDismissed={() => setSeed((current) => current + 1)} />
                </motion.div>
              ) : null}
            </AnimatePresence>
            {alternates.length ? (
              <section>
                <SectionHeader title={t("watchTonight.alternatesTitle")} size="sub" headingLevel={2} />
                <MediaGrid items={alternates} listClassName="grid grid-cols-2 gap-3 sm:grid-cols-4 sm:gap-4" />
              </section>
            ) : null}
          </div>
        )
      ) : null}
    </div>
  );
}

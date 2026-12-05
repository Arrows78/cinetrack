import { useInfiniteQuery, useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { libraryRepository, type LibraryPageSort, type LibraryPatch } from "@/features/library/library-repository";
import { useActiveProfileId } from "@/features/preferences/use-preferences";
import { invalidationKeys } from "@/shared/constants/invalidation";
import { queryKeys } from "@/shared/constants/query-keys";
import { invalidateAfterWrite, useInvalidatingMutation } from "@/shared/lib/query-mutation";
import { mediaKey } from "@/shared/utils/media-key";
import type {
  LibraryFilterParams,
  LibraryItem,
  LibraryMediaKey,
  LibraryStatus,
  MediaSummary,
  MediaType,
} from "@/types/media";

export function useLibrary(options?: { enabled?: boolean; mediaType?: MediaType }) {
  const profileId = useActiveProfileId();
  const mediaType = options?.mediaType;
  return useQuery({
    queryKey: mediaType
      ? [...queryKeys.local.library(profileId), "mediaType", mediaType]
      : queryKeys.local.library(profileId),
    queryFn: () => libraryRepository.list(mediaType),
    enabled: options?.enabled ?? true,
  });
}

// The five per-status totals, aggregated in SQL — for the callers that only
// show a count (Home's "planned" card, the Today Hub's "is the library empty"
// check) and must not read every row to get it.
export function useLibraryStatusCounts() {
  const profileId = useActiveProfileId();
  return useQuery({
    // Nested under the plain library() key so every library mutation
    // invalidates it for free.
    queryKey: [...queryKeys.local.library(profileId), "statusCounts"],
    queryFn: () => libraryRepository.statusCounts(),
  });
}

// A membership set only — for "am I already tracking this" style filters
// (recommendation rails excluding owned titles) that don't need full rows.
export function useLibraryMediaKeys() {
  const profileId = useActiveProfileId();
  return useQuery({
    queryKey: queryKeys.local.libraryMediaKeys(profileId),
    queryFn: () => libraryRepository.listMediaKeys(),
  });
}

// An imperative pick, not a cached query — every call should genuinely
// re-roll, not replay a stale cached result. Read-only (no invalidation
// needed): the "surprise me" shortcut in the /movies and /series hubs.
export function useRandomLibraryItem() {
  return useMutation({
    mutationFn: (mediaType?: MediaSummary["mediaType"]) => libraryRepository.getRandom(mediaType),
  });
}

// Every tag already used somewhere in the library — backs the tag editor's
// autocomplete (see TagInput). Invalidated alongside everything else a
// library save touches (see useLibraryItem's save mutation above).
export function useLibraryDistinctTags() {
  const profileId = useActiveProfileId();
  return useQuery({
    queryKey: queryKeys.local.libraryDistinctTags(profileId),
    queryFn: () => libraryRepository.distinctTags(),
  });
}

// Batch lookup for a caller-bounded set of specific keys (a TMDB
// collection's parts, one custom list's items) — nested under the plain
// library() key (like useIsInLibrary below) so it's invalidated for free
// by every existing library-mutation site instead of needing its own
// entry added to each one.
export function useLibraryItemsByKeys(keys: LibraryMediaKey[]) {
  const profileId = useActiveProfileId();
  const signature = keys
    .map((key) => mediaKey(key.mediaType, key.mediaId))
    .sort()
    .join(",");
  return useQuery({
    queryKey: [...queryKeys.local.library(profileId), "byKeys", signature],
    queryFn: () => libraryRepository.getItemsByKeys(keys),
    enabled: keys.length > 0,
  });
}

// Ids matching a narrow set of purely-relational filters — see
// LibraryFilterParams' own doc comment for why this stays narrow (a
// SmartList's provider/episode-waiting/runtime rules are never among
// them). Nested under the plain library() key for the same reason as
// useLibraryItemsByKeys above.
export function useLibraryIdsMatchingFilters(filters: LibraryFilterParams, options?: { enabled?: boolean }) {
  const profileId = useActiveProfileId();
  const signature = `${filters.mediaType ?? ""}:${filters.status ?? ""}:${filters.genre ?? ""}:${filters.minRating ?? ""}`;
  return useQuery({
    queryKey: [...queryKeys.local.library(profileId), "idsMatchingFilters", signature],
    queryFn: () => libraryRepository.idsMatchingFilters(filters),
    enabled: options?.enabled ?? true,
  });
}

const LIBRARY_PAGE_SIZE = 60;

export interface LibraryPageFilters {
  mediaType?: MediaType;
  status: LibraryStatus | "all";
  favouritesOnly: boolean;
  search: string;
  sort: LibraryPageSort;
  genre?: string;
}

// Cursor-paginated, server-filtered/sorted Library listing — backs the
// standalone /library page's default browse view (no custom-list or
// smart-list filter active), the one place that renders an unbounded,
// scrollable view of the whole library. See library-repository.ts's
// listPage doc comment for why every other Library consumer stays on the
// plain useLibrary() above instead.
export function useLibraryPage(filters: LibraryPageFilters, options?: { enabled?: boolean }) {
  const profileId = useActiveProfileId();
  const status = filters.status === "all" ? undefined : filters.status;
  const search = filters.search.trim() || undefined;

  return useInfiniteQuery({
    queryKey: [
      ...queryKeys.local.libraryPage(profileId),
      {
        mediaType: filters.mediaType,
        status,
        favouritesOnly: filters.favouritesOnly,
        search,
        sort: filters.sort,
        genre: filters.genre,
      },
    ],
    queryFn: ({ pageParam }: { pageParam?: string }) =>
      libraryRepository.listPage({
        mediaType: filters.mediaType,
        status,
        favouritesOnly: filters.favouritesOnly,
        search,
        sort: filters.sort,
        genre: filters.genre,
        cursor: pageParam,
        limit: LIBRARY_PAGE_SIZE,
      }),
    initialPageParam: undefined as string | undefined,
    getNextPageParam: (lastPage) => lastPage.nextCursor ?? undefined,
    enabled: options?.enabled ?? true,
  });
}

export function useLibraryItem(media: MediaSummary) {
  const profileId = useActiveProfileId();
  const queryClient = useQueryClient();
  const query = useQuery({
    queryKey: queryKeys.local.libraryItem(profileId, media.mediaType, media.id),
    queryFn: () => libraryRepository.get(media.id, media.mediaType),
  });
  const itemKey = queryKeys.local.libraryItem(profileId, media.mediaType, media.id);
  const invalidateEverythingTheLibraryFeeds = () =>
    invalidateAfterWrite(queryClient, invalidationKeys.library(profileId));
  const save = useMutation({
    mutationFn: (patch: LibraryPatch) => libraryRepository.save(media, patch),
    onSuccess: async (item) => {
      queryClient.setQueryData(itemKey, item);
      await invalidateEverythingTheLibraryFeeds();
    },
  });
  const resetStatusToAuto = useMutation({
    mutationFn: () => libraryRepository.resetStatusToAuto(media.id, media.mediaType),
    onSuccess: async (item) => {
      queryClient.setQueryData(itemKey, item);
      await invalidateEverythingTheLibraryFeeds();
    },
  });
  const remove = useMutation({
    mutationFn: () => libraryRepository.remove(media.id, media.mediaType),
    onSuccess: async () => {
      queryClient.setQueryData(itemKey, null);
      await invalidateEverythingTheLibraryFeeds();
    },
  });
  return {
    ...query,
    save: save.mutateAsync,
    resetStatusToAuto: resetStatusToAuto.mutateAsync,
    remove: remove.mutateAsync,
    isSaving: save.isPending || resetStatusToAuto.isPending || remove.isPending,
  };
}

// Opportunistic correction for a library entry whose cached year/rating
// drifted from TMDB (e.g. it was first created by a codepath that only had
// partial media info in hand — see use-watch-next.ts's useMarkWatchNext). A
// detail page calls this once its own fresh TMDB fetch resolves; it's a
// no-op server-side if the title isn't actually in the library.
export function useRefreshLibraryCatalogMetadata() {
  const profileId = useActiveProfileId();
  const mutation = useInvalidatingMutation(
    (variables: { mediaId: number; mediaType: MediaType; year: number | null; rating: number | null }) =>
      libraryRepository.refreshCatalogMetadata(
        variables.mediaId,
        variables.mediaType,
        variables.year,
        variables.rating
      ),
    (_data, variables) => [
      queryKeys.local.libraryItem(profileId, variables.mediaType, variables.mediaId),
      ...invalidationKeys.library(profileId),
    ]
  );
  return mutation.mutateAsync;
}

export function useIsInLibrary(mediaId: number, mediaType: MediaSummary["mediaType"], options?: { enabled?: boolean }) {
  const profileId = useActiveProfileId();
  return useQuery({
    queryKey: [...queryKeys.local.library(profileId), "has", mediaId, mediaType],
    queryFn: () => libraryRepository.has(mediaId, mediaType),
    enabled: options?.enabled ?? true,
    // Card quick actions are mounted by every visible grid item. Keep the
    // presence check warm for a short window so virtualization and route
    // transitions do not turn the same local lookup into repeated IPC calls.
    staleTime: 60_000,
    gcTime: 10 * 60_000,
  });
}

// Backs the grid/detail-page quick "add to library" toggle — a lighter
// weight pair than useLibraryItem (no full LibraryItem fetch) matching the
// presence-only shape useIsInLibrary already provides for reads.
export function useLibraryQuickToggle(options?: { suppressErrorToast?: boolean }) {
  const profileId = useActiveProfileId();
  const invalidateKeys = invalidationKeys.library(profileId);

  const addPlanned = useInvalidatingMutation(
    (media: MediaSummary) => libraryRepository.addIfAbsent(media),
    invalidateKeys,
    options
  );
  const removeIfPlanned = useInvalidatingMutation(
    ({ mediaId, mediaType }: { mediaId: number; mediaType: MediaSummary["mediaType"] }) =>
      libraryRepository.removeIfPlanned(mediaId, mediaType),
    invalidateKeys
  );
  // The real, unguarded delete — used once removeIfPlanned reports the item
  // has real progress and the caller has confirmed discarding it anyway
  // (see useAddToLibraryToggle), never as a silent fallback.
  const forceRemove = useInvalidatingMutation(
    ({ mediaId, mediaType }: { mediaId: number; mediaType: MediaSummary["mediaType"] }) =>
      libraryRepository.remove(mediaId, mediaType),
    invalidateKeys
  );

  return {
    addPlanned: addPlanned.mutateAsync,
    removeIfPlanned: removeIfPlanned.mutateAsync,
    forceRemove: forceRemove.mutateAsync,
    isSaving: addPlanned.isPending || removeIfPlanned.isPending || forceRemove.isPending,
  };
}

// What the save command reads of a title already in the library: enough to
// find the row (and, were it gone, recreate it as it was) — never a new
// poster, year or rating, since every one is the row's own value.
function summaryOfLibraryItem(item: LibraryItem): MediaSummary {
  return {
    id: item.mediaId,
    mediaType: item.mediaType,
    title: item.title,
    overview: "",
    posterPath: item.posterPath,
    backdropPath: item.backdropPath,
    year: item.year,
    rating: item.rating,
    genres: item.genres,
    cast: [],
  };
}

/**
 * A one-click status move for a title already in the library — the Today
 * Hub's stalled-series pause/drop — without a `useLibraryItem` (and its read)
 * per row. A manual choice, like picking the status in the library editor.
 */
export function useSetLibraryStatus() {
  const profileId = useActiveProfileId();
  const mutation = useInvalidatingMutation(
    ({ item, status }: { item: LibraryItem; status: LibraryStatus }) =>
      libraryRepository.save(summaryOfLibraryItem(item), { status }),
    (_saved, { item }) => [
      queryKeys.local.libraryItem(profileId, item.mediaType, item.mediaId),
      ...invalidationKeys.libraryStatus(profileId),
    ]
  );
  return { setStatus: mutation.mutateAsync, isSaving: mutation.isPending };
}

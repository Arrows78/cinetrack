import type {
  CastMember,
  CollectionSummary,
  CrewMember,
  Episode,
  MediaSummary,
  MediaType,
  Movie,
  MovieCollection,
  PageResult,
  Season,
  Series,
  WatchProvider,
  MediaVideo,
  MediaReview,
  PersonSummary,
  PersonCreditItem,
  PersonDetail,
} from "@/types/media";
import { yearFromDate } from "@/shared/utils/format";
import { DEFAULT_TMDB_REGION, GENRES } from "@/shared/constants/discover";
import type {
  TmdbCastDto,
  TmdbCollectionDto,
  TmdbCollectionSummaryDto,
  TmdbContentRatingsDto,
  TmdbCrewDto,
  TmdbEpisodeDto,
  TmdbEpisodeImagesDto,
  TmdbImagesDto,
  TmdbListResponse,
  TmdbMovieDto,
  TmdbReleaseDatesDto,
  TmdbReviewsDto,
  TmdbSeasonDetailsDto,
  TmdbSeasonPreviewDto,
  TmdbTvDto,
  TmdbWatchProviderDto,
  TmdbVideoDto,
  TmdbPersonDto,
  TmdbPersonCreditDto,
} from "./types";

// TMDB's list/discover/trending/search endpoints only return `genre_ids`
// (no genre names) — only the single-title detail endpoint returns the
// full `genres` array. Without this fallback, any title added to the
// library from a grid card (rather than its detail page) is stored with
// no genres at all, which silently breaks anything that reads
// LibraryItem.genres (favourite-genre stats, the personalized home rail).
const resolveGenreNames = (ids: number[] | undefined, list: ReadonlyArray<{ id: number; label: string }>): string[] =>
  (ids ?? [])
    .map((id) => list.find((genre) => genre.id === id)?.label)
    .filter((label): label is string => Boolean(label));

// Detail endpoints answer `genres` with names localized to the request
// language ("Comédie"), while list/search only carry ids that resolve to the
// canonical labels. Stored as-is the same genre would exist in two languages
// in the library, so a named genre is always resolved from its id to the
// canonical label; the TMDB name is only kept for an id this app doesn't know.
const canonicalGenreNames = (
  dto: { genres?: Array<{ id: number; name: string }>; genre_ids?: number[] },
  list: ReadonlyArray<{ id: number; label: string }>
): string[] =>
  dto.genres
    ? dto.genres.map((genre) => list.find((entry) => entry.id === genre.id)?.label ?? genre.name)
    : resolveGenreNames(dto.genre_ids, list);

// TMDB's per-region certifications: a movie's release_dates can list the
// same region more than once (one entry per release type — theatrical,
// digital, ...), each with its own possibly-empty certification string, so
// this takes the first non-empty one rather than just the first entry.
// Falls back to the US rating (the one certification most likely to exist)
// when the user's own region has no rated release at all.
// TMDB answers "" for an unknown date and 0 for an unknown runtime or total
// (a film that is not out yet, an announced show). Kept as-is they read as
// real values downstream: "0 min", a "" date that every `?? fallback` lets
// through, a total of 0 episodes. They become null/undefined here, once.
const dateOrNull = (value?: string | null): string | null => value || null;
const positiveOrNull = (value?: number | null): number | null =>
  typeof value === "number" && value > 0 ? value : null;

const resolveMovieCertification = (dto: TmdbReleaseDatesDto | undefined, region: string): string | null => {
  const results = dto?.results ?? [];
  const forRegion = (iso: string) =>
    results.find((entry) => entry.iso_3166_1 === iso)?.release_dates?.find((entry) => entry.certification)
      ?.certification;
  return forRegion(region) ?? forRegion(DEFAULT_TMDB_REGION) ?? null;
};

const resolveSeriesCertification = (dto: TmdbContentRatingsDto | undefined, region: string): string | null => {
  const results = dto?.results ?? [];
  const forRegion = (iso: string) => results.find((entry) => entry.iso_3166_1 === iso)?.rating;
  return forRegion(region) || forRegion(DEFAULT_TMDB_REGION) || null;
};

// Capped at 12 — TMDB already returns images best-rated first, and a detail
// page's gallery has no use for the long tail of barely-voted-on backdrops.
const MAX_GALLERY_BACKDROPS = 12;
const mapBackdropPaths = (images?: TmdbImagesDto): string[] =>
  (images?.backdrops ?? []).slice(0, MAX_GALLERY_BACKDROPS).map((image) => image.file_path);

// TMDB's author_details.avatar_path is either a TMDB-hosted image path
// ("/abc.jpg") or an absolute Gravatar URL stored with a leading slash
// ("/https://secure.gravatar.com/..."), never plain "https://..." — resolved
// to one ready-to-use URL here instead of leaking that quirk to the UI.
const resolveAvatarUrl = (avatarPath?: string | null): string | null => {
  if (!avatarPath) return null;
  return avatarPath.startsWith("/http") ? avatarPath.slice(1) : `https://image.tmdb.org/t/p/w92${avatarPath}`;
};

// Capped at 5 — a detail page section, not a paginated review browser.
const MAX_REVIEWS = 5;
const mapReviews = (reviews?: TmdbReviewsDto): MediaReview[] =>
  (reviews?.results ?? []).slice(0, MAX_REVIEWS).map((review) => ({
    id: review.id,
    author: review.author_details?.username || review.author,
    avatarUrl: resolveAvatarUrl(review.author_details?.avatar_path),
    rating: review.author_details?.rating,
    content: review.content,
    createdAt: review.created_at,
    url: review.url,
  }));

// A person credited twice on the same title (two roles) is one entry: the
// cast list keys its cards by person id, and two cards for one actor read as
// a bug. The roles are joined on the first credit.
const mapCast = (cast?: TmdbCastDto[]): CastMember[] => {
  const byId = new Map<number, CastMember>();
  for (const member of (cast ?? []).slice().sort((a, b) => (a.order ?? 999) - (b.order ?? 999))) {
    const character = member.character || undefined;
    const existing = byId.get(member.id);
    if (existing) {
      if (character && !existing.character?.split(" / ").includes(character)) {
        existing.character = existing.character ? `${existing.character} / ${character}` : character;
      }
      continue;
    }
    byId.set(member.id, {
      id: member.id,
      name: member.name,
      character,
      profilePath: member.profile_path,
      order: member.order,
    });
  }
  return [...byId.values()].slice(0, 12);
};

// Only "Director" jobs (writers go through mapWriters below) — that's all
// the people-based discovery rail and collection features need (see
// CrewMember's doc comment in
// types/media.ts). A title can have more than one credited director
// (co-directed films), so this keeps all of them rather than just the first.
const mapCrew = (crew?: TmdbCrewDto[]): CrewMember[] =>
  (crew ?? [])
    .filter((member) => member.job === "Director")
    .map((member) => ({
      id: member.id,
      name: member.name,
      job: member.job,
      profilePath: member.profile_path,
    }));

// Writing credits — TMDB spreads these across several `job` values rather
// than a single "Writer" tag; a person can hold more than one of them for
// the same title (e.g. "Writer" and "Story"), so dedupe by id.
const WRITING_JOBS = new Set(["Writer", "Screenplay", "Story"]);
const mapWriters = (crew?: TmdbCrewDto[]): CrewMember[] => {
  const seen = new Set<number>();
  const writers: CrewMember[] = [];
  for (const member of crew ?? []) {
    if (!member.job || !WRITING_JOBS.has(member.job) || seen.has(member.id)) continue;
    seen.add(member.id);
    writers.push({ id: member.id, name: member.name, job: member.job, profilePath: member.profile_path });
  }
  return writers;
};

export const mapCollectionSummary = (dto: TmdbCollectionSummaryDto): CollectionSummary => ({
  id: dto.id,
  name: dto.name,
  posterPath: dto.poster_path,
  backdropPath: dto.backdrop_path,
});

export const mapMovieDto = (dto: TmdbMovieDto, region: string = DEFAULT_TMDB_REGION): Movie => ({
  id: dto.id,
  mediaType: "movie",
  title: dto.title,
  originalTitle: dto.original_title,
  overview: dto.overview,
  posterPath: dto.poster_path,
  backdropPath: dto.backdrop_path,
  releaseDate: dateOrNull(dto.release_date),
  year: yearFromDate(dto.release_date),
  rating: dto.vote_average ?? 0,
  genres: canonicalGenreNames(dto, GENRES.movies),
  genreIds: dto.genre_ids ?? dto.genres?.map((genre) => genre.id) ?? [],
  country: dto.production_countries?.map((country) => country.name) ?? [],
  countryCodes: dto.production_countries?.map((country) => country.iso_3166_1) ?? [],
  productionCompanyIds: dto.production_companies?.map((company) => company.id) ?? [],
  language: dto.spoken_languages?.[0]?.english_name,
  status: dto.status,
  runtime: positiveOrNull(dto.runtime),
  duration: positiveOrNull(dto.runtime),
  cast: mapCast(dto.credits?.cast),
  directors: mapCrew(dto.credits?.crew),
  writers: mapWriters(dto.credits?.crew),
  collection: dto.belongs_to_collection ? mapCollectionSummary(dto.belongs_to_collection) : null,
  imdbId: dto.external_ids?.imdb_id ?? null,
  certification: resolveMovieCertification(dto.release_dates, region),
  keywords: (dto.keywords?.keywords ?? []).map((keyword) => keyword.name),
  backdropPaths: mapBackdropPaths(dto.images),
  reviews: mapReviews(dto.reviews),
});

export const mapCollectionDto = (dto: TmdbCollectionDto): MovieCollection => ({
  id: dto.id,
  name: dto.name,
  overview: dto.overview,
  posterPath: dto.poster_path,
  backdropPath: dto.backdrop_path,
  parts: (dto.parts ?? []).map((part) => mapMovieDto(part)),
});

const mapSeasonPreviewDto = (dto: TmdbSeasonPreviewDto): Season => ({
  id: dto.id,
  seasonNumber: dto.season_number,
  name: dto.name,
  overview: dto.overview,
  posterPath: dto.poster_path,
  airDate: dateOrNull(dto.air_date),
  episodeCount: dto.episode_count ?? 0,
  episodes: [],
});

export const mapSeriesDto = (dto: TmdbTvDto, region: string = DEFAULT_TMDB_REGION): Series => ({
  id: dto.id,
  mediaType: "series",
  title: dto.name,
  originalTitle: dto.original_name,
  overview: dto.overview,
  posterPath: dto.poster_path,
  backdropPath: dto.backdrop_path,
  releaseDate: dateOrNull(dto.first_air_date),
  year: yearFromDate(dto.first_air_date),
  rating: dto.vote_average ?? 0,
  genres: canonicalGenreNames(dto, GENRES.series),
  genreIds: dto.genre_ids ?? dto.genres?.map((genre) => genre.id) ?? [],
  country: dto.origin_country ?? [],
  countryCodes: dto.origin_country ?? [],
  language: dto.languages?.[0],
  status: dto.status,
  runtime: dto.episode_run_time?.find((minutes) => minutes > 0) ?? null,
  cast: mapCast(dto.credits?.cast),
  directors: mapCrew(dto.credits?.crew),
  writers: mapWriters(dto.credits?.crew),
  // Specials (season 0) are not counted, same as number_of_seasons itself.
  numberOfSeasons: dto.number_of_seasons || dto.seasons?.filter((season) => season.season_number > 0).length || 0,
  numberOfEpisodes: positiveOrNull(dto.number_of_episodes) ?? undefined,
  imdbId: dto.external_ids?.imdb_id ?? null,
  certification: resolveSeriesCertification(dto.content_ratings, region),
  keywords: (dto.keywords?.results ?? []).map((keyword) => keyword.name),
  backdropPaths: mapBackdropPaths(dto.images),
  reviews: mapReviews(dto.reviews),
  seasons: dto.seasons?.map(mapSeasonPreviewDto) ?? [],
  nextEpisodeToAir: dto.next_episode_to_air ? mapEpisodeDto(dto.next_episode_to_air) : null,
});

export const mapEpisodeDto = (dto: TmdbEpisodeDto): Episode => ({
  id: dto.id,
  seasonNumber: dto.season_number,
  episodeNumber: dto.episode_number,
  title: dto.name,
  overview: dto.overview,
  airDate: dateOrNull(dto.air_date),
  runtime: positiveOrNull(dto.runtime),
  stillPath: dto.still_path,
  rating: dto.vote_average ?? null,
  guestStars: mapCast(dto.guest_stars),
});

export const mapEpisodeStillPaths = (dto: TmdbEpisodeImagesDto): string[] =>
  (dto.stills ?? []).slice(0, MAX_GALLERY_BACKDROPS).map((image) => image.file_path);

export const mapSeasonDetailsDto = (dto: TmdbSeasonDetailsDto): Season => {
  const episodes = dto.episodes ?? [];
  return {
    id: dto.id,
    seasonNumber: dto.season_number,
    name: dto.name,
    overview: dto.overview,
    posterPath: dto.poster_path,
    airDate: dateOrNull(dto.air_date),
    episodeCount: episodes.length,
    episodes: episodes.map(mapEpisodeDto),
  };
};

export const mapSearchResult = (dto: TmdbMovieDto | TmdbTvDto, mediaType: MediaType): MediaSummary =>
  mediaType === "movie" ? mapMovieDto(dto as TmdbMovieDto) : mapSeriesDto(dto as TmdbTvDto);

export const mapPage = <Dto, Item>(response: TmdbListResponse<Dto>, mapper: (dto: Dto) => Item): PageResult<Item> => ({
  page: response.page,
  totalPages: response.total_pages,
  totalResults: response.total_results,
  results: (response.results ?? []).map(mapper),
});

export const mapWatchProvider = (dto: TmdbWatchProviderDto): WatchProvider => ({
  id: dto.provider_id,
  name: dto.provider_name,
  logoPath: dto.logo_path,
  displayPriority: dto.display_priority,
});

export const mapVideo = (dto: TmdbVideoDto): MediaVideo => ({
  id: dto.id,
  key: dto.key,
  name: dto.name,
  site: dto.site,
  type: dto.type,
  official: dto.official,
});

const mediaKey = (item: { media_type: string; id: number }) => `${item.media_type}-${item.id}`;

export const mapPerson = (dto: TmdbPersonDto): PersonSummary => {
  const seen = new Set<string>();
  // The same title can be credited more than once (several roles): a
  // "known for" strip shows it once, and its grid keys cards by type and id.
  const known = (dto.known_for ?? dto.combined_credits?.cast ?? []).filter((item) => {
    if (item.media_type !== "movie" && item.media_type !== "tv") return false;
    const key = mediaKey(item);
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
  return {
    id: dto.id,
    name: dto.name,
    profilePath: dto.profile_path,
    knownForDepartment: dto.known_for_department || undefined,
    knownFor: known.slice(0, 20).map((item) => mapSearchResult(item, item.media_type === "movie" ? "movie" : "series")),
  };
};

const mapPersonCredit = (item: TmdbPersonCreditDto, department: "cast" | "crew"): PersonCreditItem => ({
  ...mapSearchResult(item, item.media_type === "movie" ? "movie" : "series"),
  role: (department === "cast" ? item.character : item.job) ?? "",
  department,
  episodeCount: item.episode_count,
});

// One entry per title and department: TMDB lists a credit per role or job
// ("Writer", "Screenplay", a voice and an on-screen part), which would
// otherwise show the same title as several cards. The roles are joined.
const mergePersonCredits = (credits: PersonCreditItem[]): PersonCreditItem[] => {
  const merged = new Map<string, PersonCreditItem>();
  for (const credit of credits) {
    const key = `${credit.department}-${credit.mediaType}-${credit.id}`;
    const existing = merged.get(key);
    if (!existing) {
      merged.set(key, credit);
    } else if (credit.role && !existing.role.split(" / ").includes(credit.role)) {
      existing.role = existing.role ? `${existing.role} / ${credit.role}` : credit.role;
    }
  }
  return [...merged.values()];
};

// The full body of work (unlike PersonSummary.knownFor, which is a curated,
// cast-only strip): cast and crew credits merged into one list, most recent
// release/air date first (undated projects last), so the person's detail page
// can show everything they've worked on rather than just what they're best
// known for.
export const mapPersonDetail = (dto: TmdbPersonDto): PersonDetail => {
  const isPlayable = (item: TmdbPersonCreditDto) => item.media_type === "movie" || item.media_type === "tv";
  const credits = mergePersonCredits([
    ...(dto.combined_credits?.cast ?? []).filter(isPlayable).map((item) => mapPersonCredit(item, "cast")),
    ...(dto.combined_credits?.crew ?? []).filter(isPlayable).map((item) => mapPersonCredit(item, "crew")),
  ]);
  const filmography = credits.sort((a, b) => (b.releaseDate ?? "").localeCompare(a.releaseDate ?? ""));

  return {
    ...mapPerson(dto),
    biography: dto.biography ?? "",
    birthday: dto.birthday ?? null,
    deathday: dto.deathday ?? null,
    placeOfBirth: dto.place_of_birth ?? null,
    alsoKnownAs: dto.also_known_as ?? [],
    imdbId: dto.external_ids?.imdb_id ?? null,
    filmography,
  };
};

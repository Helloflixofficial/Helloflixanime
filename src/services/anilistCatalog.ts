import axios from "axios";
import type { AnimeBasic } from "@/types/anime";
import { getAnimeByCategory } from "@/services/animeApi";

const ANILIST_API_URL = String(import.meta.env.VITE_ANILIST_API_URL ?? "").trim();

const api = ANILIST_API_URL
  ? axios.create({
      baseURL: ANILIST_API_URL,
      timeout: 15000,
      headers: { "Content-Type": "application/json" },
    })
  : null;

const RECENT_ANIME_QUERY = `
  query RecentlyAddedAnime($page: Int!, $perPage: Int!) {
    Page(page: $page, perPage: $perPage) {
      pageInfo { hasNextPage }
      media(type: ANIME, sort: [UPDATED_AT_DESC, ID_DESC]) {
        id
        title { romaji english native }
        coverImage { extraLarge large }
        bannerImage
        description(asHtml: false)
        format
        status
        episodes
        averageScore
        startDate { year }
        genres
      }
    }
  }
`;

const FORMAT_ANIME_QUERY = `
  query AniVexaFormatCatalog($page: Int!, $perPage: Int!, $format: MediaFormat!) {
    Page(page: $page, perPage: $perPage) {
      pageInfo { hasNextPage }
      media(type: ANIME, format: $format, sort: [UPDATED_AT_DESC, ID_DESC]) {
        id
        title { romaji english native }
        coverImage { extraLarge large }
        bannerImage
        description(asHtml: false)
        format
        status
        episodes
        averageScore
        startDate { year }
        genres
      }
    }
  }
`;

const ANIVEXA_HOME_QUERY = `
  query AniVexaHomeCatalog($page: Int!, $perPage: Int!) {
    trending: Page(page: $page, perPage: $perPage) {
      media(type: ANIME, sort: [TRENDING_DESC]) {
        id
        title { romaji english native }
        coverImage { extraLarge large }
        bannerImage
        description(asHtml: false)
        format
        status
        episodes
        averageScore
        startDate { year }
        genres
      }
    }
    latest: Page(page: $page, perPage: $perPage) {
      media(type: ANIME, sort: [UPDATED_AT_DESC]) {
        id
        title { romaji english native }
        coverImage { extraLarge large }
        bannerImage
        description(asHtml: false)
        format
        status
        episodes
        averageScore
        startDate { year }
        genres
      }
    }
    newAnime: Page(page: $page, perPage: $perPage) {
      media(type: ANIME, sort: [START_DATE_DESC, ID_DESC]) {
        id
        title { romaji english native }
        coverImage { extraLarge large }
        bannerImage
        description(asHtml: false)
        format
        status
        episodes
        averageScore
        startDate { year }
        genres
      }
    }
  }
`;

const ANIME_INFO_QUERY = `
  query AniVexaAnimeInfo($id: Int!) {
    Media(id: $id, type: ANIME) {
      id
      title { romaji english native }
      coverImage { extraLarge large }
      bannerImage
      description(asHtml: false)
      format
      status
      episodes
      duration
      season
      seasonYear
      averageScore
      meanScore
      popularity
      favourites
      source
      countryOfOrigin
      startDate { year month day }
      endDate { year month day }
      nextAiringEpisode { episode airingAt }
      studios(isMain: true) { nodes { name } }
      trailer { id site thumbnail }
      tags { name rank isMediaSpoiler }
      genres
      relations {
        edges {
          relationType
          node {
            id
            type
            title { romaji english native }
            coverImage { extraLarge large }
            bannerImage
            description(asHtml: false)
            format
            status
            episodes
            averageScore
            startDate { year }
            genres
          }
        }
      }
      recommendations(perPage: 12, sort: RATING_DESC) {
        nodes {
          mediaRecommendation {
            id
            title { romaji english native }
            coverImage { extraLarge large }
            bannerImage
            description(asHtml: false)
            format
            status
            episodes
            averageScore
            startDate { year }
            genres
          }
        }
      }
    }
  }
`;

interface AniListDate {
  year?: number;
  month?: number;
  day?: number;
}

interface AniListMedia {
  id: number;
  type?: string;
  title?: { romaji?: string; english?: string; native?: string };
  coverImage?: { extraLarge?: string; large?: string };
  bannerImage?: string;
  description?: string;
  format?: string;
  status?: string;
  episodes?: number;
  duration?: number;
  season?: string;
  seasonYear?: number;
  averageScore?: number;
  meanScore?: number;
  popularity?: number;
  favourites?: number;
  source?: string;
  countryOfOrigin?: string;
  startDate?: AniListDate;
  endDate?: AniListDate;
  nextAiringEpisode?: { episode: number; airingAt: number };
  studios?: { nodes?: Array<{ name: string }> };
  trailer?: { id?: string; site?: string; thumbnail?: string };
  tags?: Array<{ name: string; rank?: number; isMediaSpoiler?: boolean }>;
  genres?: string[];
  relations?: { edges?: Array<{ relationType?: string; node?: AniListMedia }> };
  recommendations?: { nodes?: Array<{ mediaRecommendation?: AniListMedia | null }> };
}

const cleanDescription = (description?: string) =>
  description?.replace(/<[^>]*>/g, "").replace(/\s+/g, " ").trim() || "";

const mapMedia = (media: AniListMedia): AnimeBasic => ({
  id: String(media.id),
  data_id: media.id,
  poster: media.coverImage?.extraLarge || media.coverImage?.large || "/placeholder.svg",
  banner: media.bannerImage || media.coverImage?.extraLarge || media.coverImage?.large || "/placeholder.svg",
  title: media.title?.english || media.title?.romaji || media.title?.native || "Untitled anime",
  japanese_title: media.title?.native || media.title?.romaji || "",
  description: cleanDescription(media.description),
  genres: media.genres || [],
  score: media.averageScore ? media.averageScore / 10 : undefined,
  category: "anivexa",
  tvInfo: {
    showType: media.format || "ANIME",
    releaseDate: media.startDate?.year ? String(media.startDate.year) : undefined,
    eps: media.episodes,
    sub: media.episodes || 1,
  },
  ongoing: media.status === "RELEASING",
});

const SEARCH_ANIME_QUERY = `
  query AniListSearchCatalog($search: String!, $page: Int!, $perPage: Int!) {
    Page(page: $page, perPage: $perPage) {
      pageInfo { hasNextPage }
      media(type: ANIME, search: $search, sort: [POPULARITY_DESC, SEARCH_MATCH]) {
        id
        title { romaji english native }
        coverImage { extraLarge large }
        bannerImage
        description(asHtml: false)
        format
        status
        episodes
        averageScore
        startDate { year }
        genres
      }
    }
  }
`;

export const ANILIST_GENRES = [
  "Action",
  "Adventure",
  "Comedy",
  "Drama",
  "Ecchi",
  "Fantasy",
  "Horror",
  "Mahou Shoujo",
  "Mecha",
  "Music",
  "Mystery",
  "Psychological",
  "Romance",
  "Sci-Fi",
  "Slice of Life",
  "Sports",
  "Supernatural",
  "Thriller",
] as const;

const ADVANCED_SEARCH_QUERY = `
  query AniListAdvancedSearch(
    $page: Int!
    $perPage: Int!
    $search: String
    $genre: String
    $format: MediaFormat
    $status: MediaStatus
    $seasonYear: Int
    $sort: [MediaSort]
  ) {
    Page(page: $page, perPage: $perPage) {
      pageInfo { hasNextPage }
      media(
        type: ANIME
        search: $search
        genre: $genre
        format: $format
        status: $status
        seasonYear: $seasonYear
        sort: $sort
      ) {
        id
        title { romaji english native }
        coverImage { extraLarge large }
        bannerImage
        description(asHtml: false)
        format
        status
        episodes
        averageScore
        startDate { year }
        genres
      }
    }
  }
`;

export const advancedSearchAniList = async ({
  query,
  genre,
  format,
  status,
  year,
  sort = "popular",
  page = 1,
  perPage = 24,
}: {
  query?: string;
  genre?: string;
  format?: string;
  status?: string;
  year?: string;
  sort?: string;
  page?: number;
  perPage?: number;
}) => {
  if (!api) {
    return { data: [] as AnimeBasic[], hasNextPage: false };
  }

  const trimmed = query?.trim();
  if (trimmed && /^\d+$/.test(trimmed)) {
    try {
      const info = await getAniVexaAnimeInfo(Number(trimmed));
      return { data: [info.anime], hasNextPage: false };
    } catch {
      // Fall through
    }
  }

  const sortMap: Record<string, string[]> = {
    popular: ["POPULARITY_DESC"],
    rated: ["SCORE_DESC"],
    newest: ["START_DATE_DESC", "POPULARITY_DESC"],
    oldest: ["START_DATE"],
    az: ["TITLE_ROMAJI"],
    za: ["TITLE_ROMAJI_DESC"],
  };

  const variables: Record<string, unknown> = {
    page,
    perPage,
    sort: sortMap[sort] || (trimmed ? ["SEARCH_MATCH", "POPULARITY_DESC"] : ["POPULARITY_DESC"]),
  };
  if (trimmed) variables.search = trimmed;
  if (genre && genre !== "all") variables.genre = genre;
  if (format && format !== "all") variables.format = format.toUpperCase();
  if (status && status !== "all") variables.status = status.toUpperCase();
  if (year && year !== "all" && /^\d{4}$/.test(year)) variables.seasonYear = Number(year);

  const { data } = await api.post("", {
    query: ADVANCED_SEARCH_QUERY,
    variables,
  });
  const pageData = data?.data?.Page;
  return {
    data: Array.isArray(pageData?.media) ? pageData.media.map(mapMedia) : [],
    hasNextPage: Boolean(pageData?.pageInfo?.hasNextPage),
  };
};

export const searchAniListCatalog = async (
  query: string,
  page = 1,
  perPage = 24,
  signal?: AbortSignal,
) => {
  const trimmed = query.trim();
  if (!api || !trimmed) {
    return {
      data: [] as AnimeBasic[],
      hasNextPage: false,
      source: "anilist" as const,
    };
  }

  // If numeric AniList ID is entered directly, fetch that title via GraphQL
  if (/^\d+$/.test(trimmed)) {
    try {
      const info = await getAniVexaAnimeInfo(Number(trimmed));
      return {
        data: [info.anime],
        hasNextPage: false,
        source: "anilist" as const,
      };
    } catch {
      // Fall through to text search
    }
  }

  const { data } = await api.post(
    "",
    {
      query: SEARCH_ANIME_QUERY,
      variables: { search: trimmed, page, perPage },
    },
    { signal },
  );
  const pageData = data?.data?.Page;
  return {
    data: Array.isArray(pageData?.media) ? pageData.media.map(mapMedia) : [],
    hasNextPage: Boolean(pageData?.pageInfo?.hasNextPage),
    source: "anilist" as const,
  };
};

export const getAniListRecentlyAdded = async (page = 1, perPage = 24) => {
  if (!api) {
    return {
      data: [],
      hasNextPage: false,
      source: "anilist" as const,
    };
  }
  const { data } = await api.post("", {
    query: RECENT_ANIME_QUERY,
    variables: { page, perPage },
  });
  const pageData = data?.data?.Page;
  return {
    data: Array.isArray(pageData?.media) ? pageData.media.map(mapMedia) : [],
    hasNextPage: Boolean(pageData?.pageInfo?.hasNextPage),
    source: "anilist" as const,
  };
};

export type AniListFormat = "MOVIE" | "SPECIAL" | "OVA" | "ONA" | "TV" | "MUSIC";

export const getAniListByFormat = async (format: AniListFormat, page = 1, perPage = 24) => {
  if (!api) {
    return {
      data: [],
      hasNextPage: false,
      source: "anilist" as const,
    };
  }
  const { data } = await api.post("", {
    query: FORMAT_ANIME_QUERY,
    variables: { page, perPage, format },
  });
  const pageData = data?.data?.Page;
  return {
    data: Array.isArray(pageData?.media) ? pageData.media.map(mapMedia) : [],
    hasNextPage: Boolean(pageData?.pageInfo?.hasNextPage),
    source: "anilist" as const,
  };
};

const CATEGORY_ANIME_QUERY = `
  query AniListCategoryCatalog(
    $page: Int!
    $perPage: Int!
    $sort: [MediaSort]
    $status: MediaStatus
    $format: MediaFormat
    $countryOfOrigin: CountryCode
  ) {
    Page(page: $page, perPage: $perPage) {
      pageInfo { hasNextPage }
      media(
        type: ANIME
        sort: $sort
        status: $status
        format: $format
        countryOfOrigin: $countryOfOrigin
      ) {
        id
        title { romaji english native }
        coverImage { extraLarge large }
        bannerImage
        description(asHtml: false)
        format
        status
        episodes
        averageScore
        startDate { year }
        genres
      }
    }
  }
`;

export const getAniListByCategory = async (category: string, page = 1, perPage = 24) => {
  if (!api) {
    return {
      data: [],
      hasNextPage: false,
      source: "anilist" as const,
    };
  }

  const variables: Record<string, unknown> = { page, perPage, sort: ["POPULARITY_DESC"] };
  switch (category.toLowerCase()) {
    case "korean":
      variables.countryOfOrigin = "KR";
      break;
    case "chinese":
      variables.countryOfOrigin = "CN";
      break;
    case "trending":
      variables.sort = ["TRENDING_DESC"];
      break;
    case "top-airing":
      variables.status = "RELEASING";
      break;
    case "most-favorite":
      variables.sort = ["FAVOURITES_DESC"];
      break;
    case "completed":
      variables.status = "FINISHED";
      variables.sort = ["END_DATE_DESC", "POPULARITY_DESC"];
      break;
    case "recently-added":
    case "recently-updated":
      variables.sort = ["UPDATED_AT_DESC", "ID_DESC"];
      break;
    case "animation-series":
    case "all":
      variables.format = "TV";
      break;
    default:
      break;
  }

  const { data } = await api.post("", {
    query: CATEGORY_ANIME_QUERY,
    variables,
  });
  const pageData = data?.data?.Page;
  return {
    data: Array.isArray(pageData?.media) ? pageData.media.map(mapMedia) : [],
    hasNextPage: Boolean(pageData?.pageInfo?.hasNextPage),
    source: "anilist" as const,
  };
};

export const getAniVexaRecentlyAdded = async (page = 1) => {
  try {
    const result = await getAniListRecentlyAdded(page);
    if (result.data.length > 0) {
      return result;
    }
  } catch (error) {
    console.warn("AniList catalog unavailable; using the existing catalog fallback.", error);
  }

  const fallback = await getAnimeByCategory("recently-added", page);
  return {
    data: fallback.data,
    hasNextPage: fallback.hasNextPage,
    source: "hindmovies" as const,
  };
};

export const getAniVexaByFormat = async (format: AniListFormat, page = 1) => {
  try {
    const result = await getAniListByFormat(format, page);
    if (result.data.length > 0) {
      return result;
    }
  } catch (error) {
    console.warn(`AniList ${format.toLowerCase()} catalog unavailable; using the existing catalog fallback.`, error);
  }

  const fallback = await getAnimeByCategory(format === "MOVIE" ? "movie" : "all", page);
  return {
    data: fallback.data,
    hasNextPage: fallback.hasNextPage,
    source: "hindmovies" as const,
  };
};

export interface AniVexaHomeCatalog {
  trending: AnimeBasic[];
  latest: AnimeBasic[];
  newAnime: AnimeBasic[];
}

export interface AniVexaAnimeDetails {
  romajiTitle?: string;
  nativeTitle?: string;
  status?: string;
  format?: string;
  episodes?: number;
  duration?: number;
  season?: string;
  seasonYear?: number;
  meanScore?: number;
  popularity?: number;
  favourites?: number;
  source?: string;
  countryOfOrigin?: string;
  startDate?: string;
  endDate?: string;
  studios: string[];
  tags: string[];
  nextAiringEpisode?: { episode: number; airingAt: number };
  trailerUrl?: string;
  trailerThumbnail?: string;
}

export interface AniVexaAnimeInfo {
  anime: AnimeBasic;
  details: AniVexaAnimeDetails;
  related: AnimeBasic[];
  suggestions: AnimeBasic[];
}

const HOME_GRAPHQL_QUERY = `
  query HomePageCatalog {
    trending: Page(page: 1, perPage: 18) {
      media(type: ANIME, sort: [TRENDING_DESC]) {
        id
        title { romaji english native }
        coverImage { extraLarge large }
        bannerImage
        description(asHtml: false)
        format
        status
        episodes
        averageScore
        startDate { year }
        genres
      }
    }
    topAiring: Page(page: 1, perPage: 18) {
      media(type: ANIME, status: RELEASING, sort: [POPULARITY_DESC]) {
        id
        title { romaji english native }
        coverImage { extraLarge large }
        bannerImage
        description(asHtml: false)
        format
        status
        episodes
        averageScore
        startDate { year }
        genres
      }
    }
    mostPopular: Page(page: 1, perPage: 18) {
      media(type: ANIME, sort: [POPULARITY_DESC]) {
        id
        title { romaji english native }
        coverImage { extraLarge large }
        bannerImage
        description(asHtml: false)
        format
        status
        episodes
        averageScore
        startDate { year }
        genres
      }
    }
    mostFavorite: Page(page: 1, perPage: 18) {
      media(type: ANIME, sort: [FAVOURITES_DESC]) {
        id
        title { romaji english native }
        coverImage { extraLarge large }
        bannerImage
        description(asHtml: false)
        format
        status
        episodes
        averageScore
        startDate { year }
        genres
      }
    }
    latestCompleted: Page(page: 1, perPage: 18) {
      media(type: ANIME, status: FINISHED, sort: [END_DATE_DESC, POPULARITY_DESC]) {
        id
        title { romaji english native }
        coverImage { extraLarge large }
        bannerImage
        description(asHtml: false)
        format
        status
        episodes
        averageScore
        startDate { year }
        genres
      }
    }
    recentlyAdded: Page(page: 1, perPage: 18) {
      media(type: ANIME, sort: [UPDATED_AT_DESC, ID_DESC]) {
        id
        title { romaji english native }
        coverImage { extraLarge large }
        bannerImage
        description(asHtml: false)
        format
        status
        episodes
        averageScore
        startDate { year }
        genres
      }
    }
  }
`;

export const getHomeGraphQLData = async () => {
  if (!api) {
    return {
      spotlights: [] as AnimeBasic[],
      trending: [] as AnimeBasic[],
      topAiring: [] as AnimeBasic[],
      mostPopular: [] as AnimeBasic[],
      mostFavorite: [] as AnimeBasic[],
      latestCompleted: [] as AnimeBasic[],
      recentlyAdded: [] as AnimeBasic[],
    };
  }

  const { data } = await api.post("", { query: HOME_GRAPHQL_QUERY });
  const sections = data?.data || {};
  const mapList = (list?: AniListMedia[]) => (Array.isArray(list) ? list.map(mapMedia) : []);

  const trending = mapList(sections.trending?.media);
  const topAiring = mapList(sections.topAiring?.media);
  const mostPopular = mapList(sections.mostPopular?.media);
  const mostFavorite = mapList(sections.mostFavorite?.media);
  const latestCompleted = mapList(sections.latestCompleted?.media);
  const recentlyAdded = mapList(sections.recentlyAdded?.media);

  return {
    spotlights: trending.slice(0, 8),
    trending,
    topAiring,
    mostPopular,
    mostFavorite,
    latestCompleted,
    recentlyAdded,
  };
};

export const getAniVexaHomeCatalog = async (page = 1, perPage = 18): Promise<AniVexaHomeCatalog> => {
  if (!api) {
    return { trending: [], latest: [], newAnime: [] };
  }
  const { data } = await api.post("", {
    query: ANIVEXA_HOME_QUERY,
    variables: { page, perPage },
  });

  const home = data?.data;
  if (!home) throw new Error("AniList catalog did not return home sections");

  return {
    trending: Array.isArray(home.trending?.media) ? home.trending.media.map(mapMedia) : [],
    latest: Array.isArray(home.latest?.media) ? home.latest.media.map(mapMedia) : [],
    newAnime: Array.isArray(home.newAnime?.media) ? home.newAnime.media.map(mapMedia) : [],
  };
};

const formatAniListDate = (date?: AniListDate) => {
  if (!date?.year) return undefined;
  const parts = [date.year, date.month, date.day].filter((part): part is number => Boolean(part));
  return parts.map((part, index) => (index === 0 ? String(part) : String(part).padStart(2, "0"))).join("-");
};

export const getAniVexaAnimeInfo = async (id: string | number): Promise<AniVexaAnimeInfo> => {
  if (!api) throw new Error("AniList API URL is not configured");
  const numericId = Number(id);
  if (!Number.isInteger(numericId) || numericId <= 0) throw new Error("Invalid AniList anime ID");

  const { data } = await api.post("", {
    query: ANIME_INFO_QUERY,
    variables: { id: numericId },
  });
  const media = data?.data?.Media as AniListMedia | null | undefined;
  if (!media) throw new Error("Anime information was not found");

  const relationItems =
    media.relations?.edges
      ?.filter((edge) => edge.node && (!edge.node.type || edge.node.type === "ANIME"))
      .map((edge) => ({
        ...mapMedia(edge.node!),
        category: edge.relationType ? edge.relationType.replace(/_/g, " ") : "Related",
      })) || [];
  const recommendationItems =
    media.recommendations?.nodes
      ?.map((item) => item.mediaRecommendation)
      .filter((item): item is AniListMedia => Boolean(item))
      .map(mapMedia) || [];

  const dedupe = (items: AnimeBasic[]) =>
    items.filter((item, index, list) => list.findIndex((candidate) => candidate.id === item.id) === index).slice(0, 12);

  const trailerUrl =
    media.trailer?.id && media.trailer.site?.toLowerCase() === "youtube"
      ? `https://www.youtube.com/watch?v=${media.trailer.id}`
      : undefined;

  return {
    anime: mapMedia(media),
    details: {
      romajiTitle: media.title?.romaji,
      nativeTitle: media.title?.native,
      status: media.status,
      format: media.format,
      episodes: media.episodes,
      duration: media.duration,
      season: media.season,
      seasonYear: media.seasonYear,
      meanScore: media.meanScore,
      popularity: media.popularity,
      favourites: media.favourites,
      source: media.source,
      countryOfOrigin: media.countryOfOrigin,
      startDate: formatAniListDate(media.startDate),
      endDate: formatAniListDate(media.endDate),
      studios: media.studios?.nodes?.map((s) => s.name).filter(Boolean) || [],
      tags:
        media.tags
          ?.filter((tag) => !tag.isMediaSpoiler)
          .slice(0, 10)
          .map((tag) => tag.name) || [],
      nextAiringEpisode: media.nextAiringEpisode,
      trailerUrl,
      trailerThumbnail: media.trailer?.thumbnail,
    },
    related: dedupe(relationItems),
    suggestions: dedupe(recommendationItems),
  };
};

import type { Episode, HomeData, Server, StreamingInfo } from "@/types/anime";

interface GenreResponse {
  name: string;
  slug: string;
}

// HindMovies API (hindmovies-zeta.vercel.app) has been removed.
// Empty stubs keep all existing frontend UI pages working without errors.

export const getGenres = async (): Promise<GenreResponse[]> => [];

export const getHomeData = async (): Promise<HomeData> => ({
  spotlights: [],
  trending: [],
  topAiring: [],
  mostPopular: [],
  mostFavorite: [],
  latestCompleted: [],
  latestEpisode: [],
  spring2026: [],
  genres: [],
});

export const getAnimeDetails = async (id: string) => ({
  data: {
    adultContent: false,
    id,
    data_id: 0,
    title: id.replace(/-/g, " "),
    japanese_title: "",
    poster: "/placeholder.svg",
    banner: "/placeholder.svg",
    showType: "Series",
    tvInfo: { sub: 0, dub: 0 },
    animeInfo: {
      Overview: "No API connected for this title.",
      Japanese: "",
      Synonyms: "",
      Aired: "",
      Premiered: "",
      Duration: "",
      Status: "Unavailable",
      "MAL Score": "",
      Genres: [],
      Studios: "",
      Producers: [],
    },
  },
  seasons: [],
  related_data: [],
});

export const getEpisodes = async (_id: string): Promise<{ totalEpisodes: number; episodes: Episode[] }> => ({
  totalEpisodes: 0,
  episodes: [],
});

export const clearDdlCache = (_episodeId: string) => {};

export const getServers = async (_episodeId: string): Promise<Server[]> => [];

export const getStreamingInfo = async (_episodeId: string, _server = "server-1", _type = "sub"): Promise<StreamingInfo> => {
  throw new Error("Playback API has been removed.");
};

export const getProxiedUrl = (url: string, _headers?: Record<string, string>) => url;

export const searchAnime = async (_query: string, _page = 1) => ({
  data: [],
  hasNextPage: false,
});

export const getAnimeByCategory = async (_category: string, page = 1) => ({
  data: [],
  hasNextPage: false,
  total: 0,
  totalPages: page,
});

export const getCategoryTitle = (category: string) => {
  const titles: Record<string, string> = {
    all: "All Series",
    trending: "Trending Now",
    "top-airing": "Latest Series",
    "most-popular": "Most Popular",
    "recently-added": "Recently Added",
    completed: "Recently Completed",
    "recently-updated": "Latest Episodes",
    korean: "Korean Series",
    chinese: "Chinese Series",
    "animation-series": "Anime Series",
  };
  return titles[category] || category.split("-").map((part) => part.charAt(0).toUpperCase() + part.slice(1)).join(" ");
};

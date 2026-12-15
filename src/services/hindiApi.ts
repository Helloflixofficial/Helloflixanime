import type { AnimeBasic } from "@/types/anime";
import type { AniVexaSubtitle } from "@/services/anivexaApi";

export const DELTA_SOURCES = ["desidub", "anikoto", "animeheaven", "megaplay"] as const;
export type DeltaSource = (typeof DELTA_SOURCES)[number];

export interface DeltaEpisode {
  num: number;
  id: string;
  title: string;
}

export interface DeltaWatchResponse {
  anilistId?: number;
  malId?: number;
  title?: string;
  episode?: number;
  type?: "sub" | "dub";
  source?: string;
  server?: string;
  availableServers?: string[];
  embedUrl?: string;
  m3u8?: string;
  hlsProxyUrl?: string;
  playbackMode?: string;
  iframeOnly?: boolean;
  subtitles?: Array<{ url: string; lang?: string; default?: boolean }>;
  intro?: { start: number; end: number } | null;
  outro?: { start: number; end: number } | null;
}

export interface DeltaInfoResponse {
  anilistId?: number;
  malId?: number;
  title?: string;
  episodeCount?: number;
  siteIds?: Record<string, string>;
}

const DELTA_URL = String(import.meta.env.VITE_DELTA_URL ?? "").trim().replace(/\/+$/, "");

const cleanHtml = (text?: string) =>
  text?.replace(/<[^>]*>/g, "").replace(/\s+/g, " ").trim() || "";

const extractAniListIdFromMedia = (media: {
  id?: number;
  idMal?: number;
  bannerImage?: string;
  coverImage?: { extraLarge?: string; large?: string };
}): string => {
  if (media.id) return String(media.id);
  const url = media.bannerImage || media.coverImage?.extraLarge || media.coverImage?.large || "";
  const match = url.match(/\/(?:bx|b|n)?(\d+)-/);
  if (match?.[1]) return match[1];
  if (media.idMal) return `mal-${media.idMal}`;
  return "";
};

const fetchDeltaJson = async <T>(path: string, timeoutMs = 15000): Promise<T> => {
  if (!DELTA_URL) {
    throw new Error("VITE_DELTA_URL is not configured in .env");
  }
  const controller = new AbortController();
  const timer = window.setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetch(`${DELTA_URL}${path}`, { signal: controller.signal });
    const data = await res.json().catch(() => null);
    if (!res.ok) {
      const msg = (data as { error?: string } | null)?.error || `Delta API HTTP ${res.status}`;
      throw new Error(msg);
    }
    return data as T;
  } finally {
    window.clearTimeout(timer);
  }
};

export const fetchDeltaSeason = async (): Promise<AnimeBasic[]> => {
  if (!DELTA_URL) return [];
  const data = await fetchDeltaJson<{
    media?: Array<{
      id?: number;
      idMal?: number;
      title?: { romaji?: string; english?: string };
      description?: string;
      bannerImage?: string;
      coverImage?: { large?: string; extraLarge?: string };
      genres?: string[];
      episodes?: number;
      averageScore?: number;
      format?: string;
      status?: string;
    }>;
  }>("/api/anilist/season");

  const list = Array.isArray(data?.media) ? data.media : [];
  return list
    .map((m): AnimeBasic | null => {
      const id = extractAniListIdFromMedia(m);
      if (!id) return null;
      return {
        id,
        data_id: Number(id.replace(/\D/g, "")) || undefined,
        title: m.title?.english || m.title?.romaji || "Untitled",
        japanese_title: m.title?.romaji || "",
        poster: m.coverImage?.extraLarge || m.coverImage?.large || "/placeholder.svg",
        banner: m.bannerImage || m.coverImage?.extraLarge || m.coverImage?.large || "/placeholder.svg",
        description: cleanHtml(m.description),
        genres: m.genres || [],
        score: m.averageScore ? m.averageScore / 10 : undefined,
        ongoing: m.status === "RELEASING",
        tvInfo: {
          showType: m.format || "TV",
          eps: m.episodes || undefined,
        },
      };
    })
    .filter((item): item is AnimeBasic => Boolean(item));
};

export const searchDeltaAnime = async (query: string): Promise<AnimeBasic[]> => {
  if (!DELTA_URL || !query.trim()) return [];
  const data = await fetchDeltaJson<{
    results?: Array<{
      id?: number;
      malId?: number;
      title?: string;
      coverImage?: string;
      episodes?: number;
      status?: string;
      format?: string;
    }>;
  }>(`/api/search?q=${encodeURIComponent(query.trim())}`);

  const results = Array.isArray(data?.results) ? data.results : [];
  return results
    .filter((r) => Boolean(r.id || r.malId))
    .map((r) => ({
      id: r.id ? String(r.id) : `mal-${r.malId}`,
      data_id: r.id || r.malId,
      title: r.title || "Untitled",
      poster: r.coverImage || "/placeholder.svg",
      banner: r.coverImage || "/placeholder.svg",
      ongoing: r.status === "RELEASING",
      tvInfo: {
        showType: r.format || "TV",
        eps: r.episodes || undefined,
      },
    }));
};

export const fetchDeltaInfo = async (id: string): Promise<DeltaInfoResponse | null> => {
  if (!DELTA_URL || !id) return null;
  const queryParam = id.startsWith("mal-")
    ? `malId=${encodeURIComponent(id.replace("mal-", ""))}`
    : `anilistId=${encodeURIComponent(id)}`;
  try {
    return await fetchDeltaJson<DeltaInfoResponse>(`/api/info?${queryParam}`);
  } catch {
    return null;
  }
};

export const fetchDeltaEpisodes = async (
  id: string,
  preferredSource: DeltaSource = "desidub",
): Promise<{ source: DeltaSource; episodes: DeltaEpisode[]; title?: string; anilistId?: number }> => {
  const queryParam = id.startsWith("mal-")
    ? `malId=${encodeURIComponent(id.replace("mal-", ""))}`
    : `anilistId=${encodeURIComponent(id)}`;

  const candidates: DeltaSource[] = [
    preferredSource,
    ...DELTA_SOURCES.filter((s) => s !== preferredSource),
  ];

  for (const source of candidates) {
    try {
      const data = await fetchDeltaJson<{
        anilistId?: number;
        title?: string;
        episodes?: DeltaEpisode[];
      }>(`/api/episodes?${queryParam}&source=${source}`, 12000);
      if (Array.isArray(data?.episodes) && data.episodes.length > 0) {
        return {
          source,
          episodes: data.episodes,
          title: data.title,
          anilistId: data.anilistId,
        };
      }
    } catch {
      // Try next source
    }
  }

  return { source: preferredSource, episodes: [] };
};

export const fetchDeltaWatch = async ({
  source,
  id,
  ep,
  type = "dub",
  server,
}: {
  source: DeltaSource;
  id: string;
  ep: number | string;
  type?: "sub" | "dub";
  server?: string;
}): Promise<DeltaWatchResponse> => {
  const qs = server ? `?server=${encodeURIComponent(server)}` : "";
  return fetchDeltaJson<DeltaWatchResponse>(
    `/api/watch/${encodeURIComponent(source)}/${encodeURIComponent(id)}/${ep}/${type}${qs}`,
    20000,
  );
};

const DELTA_SOURCE_KEY = "delta_default_source";

export const getPreferredDeltaSource = (): DeltaSource => {
  try {
    const saved = localStorage.getItem(DELTA_SOURCE_KEY) as DeltaSource | null;
    if (saved && DELTA_SOURCES.includes(saved)) return saved;
  } catch {
    // Ignore storage errors
  }
  return "desidub";
};

export const setPreferredDeltaSource = (source: DeltaSource) => {
  try {
    localStorage.setItem(DELTA_SOURCE_KEY, source);
  } catch {
    // Ignore storage errors
  }
};

export const mapDeltaSubtitles = (
  subs?: Array<{ url: string; lang?: string; default?: boolean }>,
): AniVexaSubtitle[] =>
  Array.isArray(subs)
    ? subs.map((s) => ({
        url: s.url,
        label: s.lang || "Subtitle",
        srclang: (s.lang || "en").slice(0, 2).toLowerCase(),
        format: "vtt",
        default: s.default,
      }))
    : [];

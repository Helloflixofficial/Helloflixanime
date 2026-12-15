export const ANIVEXA_PROVIDERS = [
  "anihq",
  "reanime",
  "anikoto",
  "animegg",
  "animenosub",
  "anizone",
  "pahenime",
  "animesalt",
  "kaa",
  "animedunya",
  "animeonsen",
  "anipm",
  "animeheaven",
  "mmani",
] as const;

export type AniVexaProvider = (typeof ANIVEXA_PROVIDERS)[number];
export type AniVexaMode = "sub" | "dub";

export interface AniVexaEpisode {
  number: number;
  id: string;
  title: string;
  titleJapanese?: string;
  titleRomanji?: string;
  image?: string;
  airDate?: string;
  duration?: number;
  score?: number | null;
  filler?: boolean;
  recap?: boolean;
  uncensored?: boolean;
  description?: string;
  provider?: string;
}

export interface AniVexaSubtitle {
  url: string;
  label: string;
  srclang?: string;
  format?: string;
  default?: boolean;
}

export interface AniVexaPlayback {
  url: string;
  kind: "embed" | "media";
  mediaType?: string;
  servers: AniVexaServer[];
  subtitles?: AniVexaSubtitle[];
}

export interface AniVexaServer {
  name: string;
  type?: string;
  quality?: string;
  audio?: string;
  url?: string;
  embed?: string;
  isActive?: boolean;
  subtitles?: AniVexaSubtitle[];
}

export interface AniVexaMapData {
  mappings?: {
    id?: number;
    title?: string;
    type?: string;
    format?: string;
    episodes?: number;
    malId?: number | null;
    aniId?: number | null;
    anidbId?: number | null;
    kitsuId?: number | null;
    imdbId?: string | null;
    themoviedbId?: number | null;
    thetvdbId?: number | null;
    synonyms?: string[];
  };
}

interface RawAniVexaStream {
  url?: string;
  type?: string;
  quality?: string;
  audio?: string;
  server?: string;
  embed?: string;
  referer?: string;
  headers?: Record<string, string>;
  playlist_key?: string;
  key?: string;
  isActive?: boolean;
  subtitles?: AniVexaSubtitle[];
}

interface RawAniVexaEpisode {
  id?: string;
  number?: number;
  title?: string;
  titleJapanese?: string;
  titleRomanji?: string;
  image?: string;
  airDate?: string;
  duration?: number;
  score?: number | null;
  filler?: boolean;
  recap?: boolean;
  uncensored?: boolean;
  description?: string;
}

const ANIVEXA_API_URL = String(import.meta.env.VITE_ANIVEXA_API_URL ?? "").trim().replace(/\/+$/, "");
const ANIVEXA_PROXY_URL = String(import.meta.env.VITE_ANIVEXA_PROXY_URL ?? "").trim().replace(/\/+$/, "");

const requireApiUrl = () => {
  if (!ANIVEXA_API_URL) {
    throw new Error("AniVexa API URL is not configured. Set VITE_ANIVEXA_API_URL in .env.");
  }
  return ANIVEXA_API_URL;
};

const fetchJson = async <T>(url: string, timeoutMs = 15000): Promise<T> => {
  const controller = new AbortController();
  const timer = window.setTimeout(() => controller.abort(), timeoutMs);
  try {
    const response = await fetch(url, { signal: controller.signal });
    const data = await response.json().catch(() => null);
    if (!response.ok) {
      const message = (data as { error?: string } | null)?.error || `AniVexa API HTTP ${response.status}`;
      throw new Error(message);
    }
    return data as T;
  } finally {
    window.clearTimeout(timer);
  }
};

const buildProxiedUrl = (
  targetUrl: string,
  options?: { referer?: string; headers?: Record<string, string>; playlistKey?: string; server?: string },
): string => {
  if (!targetUrl) return "";
  if (!ANIVEXA_PROXY_URL) return targetUrl;

  const proxy = new URL(`${ANIVEXA_PROXY_URL}/proxy`);
  proxy.searchParams.set("url", targetUrl);
  if (options?.referer) {
    proxy.searchParams.set("ref", options.referer);
  }
  if (options?.headers && Object.keys(options.headers).length > 0) {
    proxy.searchParams.set("headers", JSON.stringify(options.headers));
  }
  if (options?.playlistKey) {
    proxy.searchParams.set("playlist_key", options.playlistKey);
  }
  if (options?.server === "HD-2") {
    proxy.searchParams.set("unwrap", "flixcloud-hd2");
  }
  return proxy.toString();
};

const extractProviderEpisodes = (
  payload: Record<string, unknown> | null | undefined,
  provider: AniVexaProvider,
  mode: AniVexaMode,
): AniVexaEpisode[] => {
  const providerData = payload?.[provider] as
    | { episodes?: Record<string, RawAniVexaEpisode[]> }
    | undefined;
  const list = providerData?.episodes?.[mode];
  if (!Array.isArray(list)) return [];

  return list
    .filter((item) => item && item.number !== undefined)
    .map((item) => ({
      number: Number(item.number),
      id: String(item.id || `watch/${provider}/${mode}/${provider}-${item.number}`),
      title: item.title || `Episode ${item.number}`,
      titleJapanese: item.titleJapanese,
      titleRomanji: item.titleRomanji,
      image: item.image,
      airDate: item.airDate,
      duration: item.duration,
      score: item.score,
      filler: item.filler,
      recap: item.recap,
      uncensored: item.uncensored,
      description: item.description,
      provider,
    }));
};

export const getAniVexaCapabilities = async () => {
  const baseUrl = requireApiUrl();
  return fetchJson<{ name: string; providers: string[]; routes: string[] }>(`${baseUrl}/capabilities`, 8000);
};

export const getAniVexaMap = async (anilistId: string | number) => {
  const baseUrl = requireApiUrl();
  return fetchJson<AniVexaMapData>(`${baseUrl}/map/${anilistId}`, 10000);
};

export const getAniVexaEpisodes = async (
  anilistId: string | number,
  provider?: AniVexaProvider,
  mode: AniVexaMode = "sub",
): Promise<AniVexaEpisode[]> => {
  const baseUrl = ANIVEXA_API_URL;
  if (!baseUrl) return [];

  if (provider) {
    const data = await fetchJson<Record<string, unknown>>(
      `${baseUrl}/episodes/${provider}/${anilistId}?map=false`,
      12000,
    );
    return extractProviderEpisodes(data, provider, mode);
  }

  const data = await fetchJson<Record<string, unknown>>(`${baseUrl}/episodes/${anilistId}`, 15000);
  for (const item of ANIVEXA_PROVIDERS) {
    const episodes = extractProviderEpisodes(data, item, mode);
    if (episodes.length > 0) return episodes;
  }
  return [];
};

export const getAniVexaEpisodesWithFallback = async (
  anilistId: string | number,
  preferredProvider: AniVexaProvider,
  mode: AniVexaMode,
): Promise<{ episodes: AniVexaEpisode[]; provider: AniVexaProvider }> => {
  const baseUrl = requireApiUrl();

  // 1. Try the preferred provider first
  try {
    const data = await fetchJson<Record<string, unknown>>(
      `${baseUrl}/episodes/${preferredProvider}/${anilistId}?map=false`,
      10000,
    );
    const episodes = extractProviderEpisodes(data, preferredProvider, mode);
    if (episodes.length > 0) {
      return { episodes, provider: preferredProvider };
    }
  } catch {
    // Fall through to parallel provider lookup
  }

  // 2. Race remaining providers in parallel so the first working provider returns immediately
  const others = ANIVEXA_PROVIDERS.filter((item) => item !== preferredProvider);
  try {
    return await Promise.any(
      others.map(async (candidate) => {
        const data = await fetchJson<Record<string, unknown>>(
          `${baseUrl}/episodes/${candidate}/${anilistId}?map=false`,
          15000,
        );
        const episodes = extractProviderEpisodes(data, candidate, mode);
        if (episodes.length === 0) {
          throw new Error(`No ${mode.toUpperCase()} episodes on ${candidate}`);
        }
        return { episodes, provider: candidate };
      }),
    );
  } catch {
    return { episodes: [], provider: preferredProvider };
  }
};

export const getAniVexaWatchUrl = ({
  provider,
  anilistId,
  mode = "sub",
  episode,
  episodeId,
}: {
  provider: AniVexaProvider;
  anilistId: string | number;
  mode?: AniVexaMode;
  episode: number | string;
  episodeId?: string;
}) => {
  if (!ANIVEXA_API_URL) return "";
  if (episodeId) {
    const cleaned = episodeId.replace(/^\/+/, "");
    if (cleaned.startsWith("watch/")) {
      return `${ANIVEXA_API_URL}/${cleaned}`;
    }
  }
  return `${ANIVEXA_API_URL}/watch/${provider}/${anilistId}/${mode}/${provider}-${episode}`;
};

export const resolveAniVexaPlayback = async (params: {
  provider: AniVexaProvider;
  anilistId: string | number;
  mode?: AniVexaMode;
  episode: number | string;
  episodeId?: string;
}): Promise<AniVexaPlayback> => {
  const watchUrl = getAniVexaWatchUrl(params);
  if (!watchUrl) {
    throw new Error("AniVexa API URL is not configured. Set VITE_ANIVEXA_API_URL in .env.");
  }

  const data = await fetchJson<{
    streams?: RawAniVexaStream[];
    subtitles?: AniVexaSubtitle[];
    error?: string;
  }>(watchUrl, 20000);
  const rawStreams = Array.isArray(data?.streams) ? data.streams : [];
  const topSubtitles = Array.isArray(data?.subtitles)
    ? data.subtitles.map((sub) => ({
        ...sub,
        url: buildProxiedUrl(sub.url),
      }))
    : undefined;

  const servers: AniVexaServer[] = rawStreams
    .map((stream, index) => {
      const isEmbed = stream.type === "embed" || (!stream.url && Boolean(stream.embed));
      const mediaUrl =
        !isEmbed && stream.url
          ? buildProxiedUrl(stream.url, {
              referer: stream.referer,
              headers: stream.headers,
              playlistKey: stream.playlist_key || stream.key,
              server: stream.server,
            })
          : undefined;
      const streamSubs = Array.isArray(stream.subtitles)
        ? stream.subtitles.map((sub) => ({
            ...sub,
            url: buildProxiedUrl(sub.url, { referer: stream.referer }),
          }))
        : topSubtitles;
      return {
        name: stream.server || `Server ${index + 1}`,
        type: stream.type,
        quality: stream.quality,
        audio: stream.audio,
        url: mediaUrl,
        embed: isEmbed ? stream.embed || stream.url : undefined,
        isActive: stream.isActive,
        subtitles: streamSubs,
      };
    })
    .filter((server) => Boolean(server.url || server.embed))
    // Prefer ad-free direct media streams (HLS/MP4) before iframe embeds
    .sort((a, b) => Number(Boolean(b.url)) - Number(Boolean(a.url)));

  const primary = servers[0];
  if (!primary) {
    throw new Error(data?.error || "No playable streams were returned by AniVexa.");
  }

  return {
    url: primary.url || primary.embed || "",
    kind: primary.url ? "media" : "embed",
    mediaType: primary.type,
    servers,
    subtitles: primary.subtitles || topSubtitles,
  };
};

export const verifyWorkingProviders = async (
  anilistId: string | number,
  mode: AniVexaMode,
  onProgress?: (working: AniVexaProvider[]) => void,
): Promise<AniVexaProvider[]> => {
  const baseUrl = ANIVEXA_API_URL;
  if (!baseUrl) return [];

  const working: AniVexaProvider[] = [];
  await Promise.allSettled(
    ANIVEXA_PROVIDERS.map(async (candidate) => {
      try {
        const data = await fetchJson<Record<string, unknown>>(
          `${baseUrl}/episodes/${candidate}/${anilistId}?map=false`,
          9000,
        );
        const episodes = extractProviderEpisodes(data, candidate, mode);
        if (episodes.length > 0) {
          working.push(candidate);
          onProgress?.([...working]);
        }
      } catch {
        // Provider failed or timed out; exclude from working list
      }
    }),
  );

  return ANIVEXA_PROVIDERS.filter((p) => working.includes(p));
};

export const testVideoServer = async (server: AniVexaServer, timeoutMs = 6000): Promise<boolean> => {
  if (!server.url) {
    return Boolean(server.embed && /^https?:\/\//i.test(server.embed));
  }

  const controller = new AbortController();
  const timer = window.setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetch(server.url, {
      method: "GET",
      headers: { Range: "bytes=0-1023" },
      signal: controller.signal,
    });
    const ok = res.ok || res.status === 206;
    controller.abort();
    return ok;
  } catch {
    return false;
  } finally {
    window.clearTimeout(timer);
  }
};

export const verifyWorkingVideoServers = async (
  servers: AniVexaServer[],
): Promise<AniVexaServer[]> => {
  if (servers.length === 0) return [];
  const results = await Promise.all(
    servers.map(async (srv) => ({
      srv,
      ok: await testVideoServer(srv, 6000),
    })),
  );
  return results.filter((r) => r.ok).map((r) => r.srv);
};

const DEFAULT_PROVIDER_KEY = "anivexa_default_provider";
const DEFAULT_AUDIO_KEY = "anivexa_default_audio";

export const getPreferredProvider = (): AniVexaProvider => {
  try {
    const saved = localStorage.getItem(DEFAULT_PROVIDER_KEY) as AniVexaProvider | null;
    if (saved && ANIVEXA_PROVIDERS.includes(saved)) return saved;
  } catch {
    // Ignore storage errors
  }
  return "animegg";
};

export const setPreferredProvider = (provider: AniVexaProvider) => {
  try {
    localStorage.setItem(DEFAULT_PROVIDER_KEY, provider);
  } catch {
    // Ignore storage errors
  }
};

export const getPreferredAudioMode = (): AniVexaMode => {
  try {
    const saved = localStorage.getItem(DEFAULT_AUDIO_KEY);
    if (saved === "sub" || saved === "dub") return saved;
  } catch {
    // Ignore storage errors
  }
  return "sub";
};

export const setPreferredAudioMode = (mode: AniVexaMode) => {
  try {
    localStorage.setItem(DEFAULT_AUDIO_KEY, mode);
  } catch {
    // Ignore storage errors
  }
};

export const getAniVexaStreamUrl = ({
  provider,
  anilistId,
  mode = "sub",
  episode,
}: {
  provider: "reanime" | "2dhive";
  anilistId: string | number;
  mode?: AniVexaMode;
  episode: number | string;
}) => {
  if (!ANIVEXA_API_URL) return "";
  return `${ANIVEXA_API_URL}/stream/${provider}/${anilistId}/${mode}/${episode}`;
};

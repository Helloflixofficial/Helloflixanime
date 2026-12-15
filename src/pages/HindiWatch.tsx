import { useCallback, useEffect, useMemo, useState } from "react";
import { Link, useParams, useSearchParams } from "react-router-dom";
import {
  AlertTriangle,
  ArrowLeft,
  ChevronLeft,
  ChevronRight,
  Download,
  Loader2,
  Search,
  Server,
  Star,
  Volume2,
} from "lucide-react";
import { cn } from "@/lib/utils";
import {
  DELTA_SOURCES,
  fetchDeltaEpisodes,
  fetchDeltaInfo,
  fetchDeltaWatch,
  getPreferredDeltaSource,
  mapDeltaSubtitles,
  type DeltaEpisode,
  type DeltaInfoResponse,
  type DeltaSource,
  type DeltaWatchResponse,
} from "@/services/hindiApi";
import { getPreferredAudioMode } from "@/services/anivexaApi";
import { getAniVexaAnimeInfo, type AniVexaAnimeInfo } from "@/services/anilistCatalog";
import AniVexaVideo, {
  getPreferredPlayer,
  PLAYER_ENGINES,
  setPreferredPlayer,
  type VideoPlayerEngine,
} from "@/components/player/AniVexaVideo";
import AniVexaDownloadModal from "@/components/player/AniVexaDownloadModal";
import type { AniVexaServer } from "@/services/anivexaApi";

export default function HindiWatch() {
  const { slug: id = "" } = useParams<{ slug: string }>();
  const [params, setParams] = useSearchParams();

  const [source, setSource] = useState<DeltaSource>(
    (params.get("source") as DeltaSource) || getPreferredDeltaSource(),
  );
  const [mode, setMode] = useState<"sub" | "dub">(
    params.get("type") === "sub" || params.get("type") === "dub"
      ? (params.get("type") as "sub" | "dub")
      : getPreferredAudioMode() === "sub"
        ? "sub"
        : "dub",
  );
  const [episodeNum, setEpisodeNum] = useState(Number(params.get("ep") || 1));
  const [selectedServerName, setSelectedServerName] = useState<string>("");

  const [deltaInfo, setDeltaInfo] = useState<DeltaInfoResponse | null>(null);
  const [animeInfo, setAnimeInfo] = useState<AniVexaAnimeInfo | null>(null);
  const [episodes, setEpisodes] = useState<DeltaEpisode[]>([]);
  const [watchData, setWatchData] = useState<DeltaWatchResponse | null>(null);
  const [loadingEpisodes, setLoadingEpisodes] = useState(true);
  const [loadingWatch, setLoadingWatch] = useState(false);
  const [error, setError] = useState("");
  const [epSearch, setEpSearch] = useState("");
  const [downloadOpen, setDownloadOpen] = useState(false);
  const [playerEngine, setPlayerEngine] = useState<VideoPlayerEngine>(getPreferredPlayer);
  const [streamReady, setStreamReady] = useState(false);
  const [workingSources, setWorkingSources] = useState<DeltaSource[]>([...DELTA_SOURCES]);
  const [verifyingSources, setVerifyingSources] = useState(false);

  useEffect(() => {
    if (!id) return;
    setLoadingEpisodes(true);
    setEpisodes([]);
    setWatchData(null);
    setError("");

    fetchDeltaInfo(id).then(setDeltaInfo).catch(() => setDeltaInfo(null));

    const numericId = id.replace(/^mal-/, "");
    getAniVexaAnimeInfo(numericId).then(setAnimeInfo).catch(() => setAnimeInfo(null));

    fetchDeltaEpisodes(id, source)
      .then((res) => {
        setSource(res.source);
        setEpisodes(res.episodes);
        setEpisodeNum((curr) =>
          res.episodes.some((e) => e.num === curr) ? curr : res.episodes[0]?.num || 1,
        );
      })
      .catch(() => setEpisodes([]))
      .finally(() => setLoadingEpisodes(false));
    setVerifyingSources(true);
    Promise.all(
      DELTA_SOURCES.map(async (src) => {
        const res = await fetchDeltaEpisodes(id, src);
        return res.source === src && res.episodes.length > 0 ? src : null;
      }),
    )
      .then((list) => {
        const ok = list.filter((x): x is DeltaSource => Boolean(x));
        if (ok.length > 0) setWorkingSources(ok);
      })
      .finally(() => setVerifyingSources(false));
  }, [id]);

  const loadStream = useCallback(
    async (src: DeltaSource, ep: number, audio: "sub" | "dub", srv?: string) => {
      if (!id || !ep) return;
      setLoadingWatch(true);
      setError("");
      try {
        const res = await fetchDeltaWatch({ source: src, id, ep, type: audio, server: srv });
        setWatchData(res);
        if (res.server) setSelectedServerName(res.server);
      } catch (err) {
        // If dub fails, try sub automatically once
        if (audio === "dub") {
          try {
            const subRes = await fetchDeltaWatch({ source: src, id, ep, type: "sub", server: srv });
            setMode("sub");
            setWatchData(subRes);
            if (subRes.server) setSelectedServerName(subRes.server);
            return;
          } catch {
            // Fall through to error
          }
        }
        setWatchData(null);
        setError(err instanceof Error ? err.message : "Failed to load stream.");
      } finally {
        setLoadingWatch(false);
      }
    },
    [id],
  );

  useEffect(() => {
    if (episodes.length === 0) return;
    setStreamReady(false);
    void loadStream(source, episodeNum, mode, selectedServerName || undefined);
  }, [episodes.length, episodeNum, mode, source]);

  const handleDeltaPlaybackError = useCallback(() => {
    setStreamReady(false);
    const list = watchData?.availableServers || [];
    const curIdx = list.indexOf(watchData?.server || "");
    if (curIdx >= 0 && curIdx < list.length - 1) {
      void loadStream(source, episodeNum, mode, list[curIdx + 1]);
      return;
    }
    const nextSource = workingSources.find((s) => s !== source);
    if (nextSource) {
      void changeSource(nextSource);
    }
  }, [episodeNum, loadStream, mode, source, watchData?.availableServers, watchData?.server, workingSources]);

  useEffect(() => {
    if (loadingWatch || (!watchData?.hlsProxyUrl && !watchData?.m3u8) || streamReady) return;
    const timer = window.setTimeout(() => {
      handleDeltaPlaybackError();
    }, 6000);
    return () => window.clearTimeout(timer);
  }, [handleDeltaPlaybackError, loadingWatch, streamReady, watchData?.hlsProxyUrl, watchData?.m3u8]);

  const selectEpisode = (num: number) => {
    setEpisodeNum(num);
    setSelectedServerName("");
    const next = new URLSearchParams(params);
    next.set("ep", String(num));
    setParams(next, { replace: true });
  };

  const changeSource = async (nextSource: DeltaSource) => {
    setSource(nextSource);
    setSelectedServerName("");
    setLoadingEpisodes(true);
    const res = await fetchDeltaEpisodes(id, nextSource);
    setSource(res.source);
    setEpisodes(res.episodes);
    setLoadingEpisodes(false);
  };

  const filteredEpisodes = useMemo(() => {
    const q = epSearch.trim().toLowerCase();
    if (!q) return episodes;
    return episodes.filter((e) => String(e.num).includes(q) || e.title.toLowerCase().includes(q));
  }, [episodes, epSearch]);

  const activeMediaUrl = watchData?.hlsProxyUrl || watchData?.m3u8 || "";
  const isEmbed = Boolean(watchData?.iframeOnly || (!activeMediaUrl && watchData?.embedUrl));
  const subtitles = useMemo(() => mapDeltaSubtitles(watchData?.subtitles), [watchData?.subtitles]);

  const serversForModal: AniVexaServer[] = useMemo(() => {
    const list = watchData?.availableServers || (watchData?.server ? [watchData.server] : []);
    return list.map((name) => ({
      name,
      type: isEmbed ? "embed" : "hls",
      url: name === watchData?.server ? activeMediaUrl : undefined,
      embed: name === watchData?.server ? watchData.embedUrl : undefined,
      subtitles,
    }));
  }, [activeMediaUrl, isEmbed, subtitles, watchData]);

  const currentIdx = episodes.findIndex((e) => e.num === episodeNum);
  const prevEp = currentIdx > 0 ? episodes[currentIdx - 1] : null;
  const nextEp = currentIdx >= 0 && currentIdx < episodes.length - 1 ? episodes[currentIdx + 1] : null;
  const title = animeInfo?.anime.title || deltaInfo?.title || watchData?.title || `Anime ${id}`;

  return (
    <div className="min-h-screen overflow-x-hidden bg-background pb-10 text-foreground">
      <div className="mx-auto max-w-[1440px] px-3 py-3 sm:px-4 sm:py-4 md:px-6">
        <Link
          to="/hindi"
          className="mb-3 inline-flex items-center gap-1.5 text-xs font-medium text-white/60 hover:text-white"
        >
          <ArrowLeft className="h-3.5 w-3.5" /> Back to Hindi & English
        </Link>

        <div className="grid gap-5 lg:grid-cols-[1fr_360px]">
          {/* Left Column */}
          <div className="min-w-0 space-y-3">
            <section className="overflow-hidden rounded-2xl border border-white/[0.08] bg-black shadow-2xl">
              <div className="relative aspect-video bg-black">
                {loadingWatch && (
                  <div className="absolute inset-0 z-10 flex flex-col items-center justify-center gap-2 bg-black text-xs text-white/65">
                    <Loader2 className="h-8 w-8 animate-spin text-white" />
                    Loading {source} ({mode.toUpperCase()}) stream...
                  </div>
                )}
                {!loadingWatch && isEmbed && watchData?.embedUrl && (
                  <iframe
                    key={watchData.embedUrl}
                    src={watchData.embedUrl}
                    title={title}
                    className="h-full w-full"
                    allow="autoplay; fullscreen; picture-in-picture"
                    allowFullScreen
                    referrerPolicy="no-referrer"
                  />
                )}
                {!loadingWatch && !isEmbed && activeMediaUrl && (
                  <AniVexaVideo
                    key={`${playerEngine}-${activeMediaUrl}`}
                    src={activeMediaUrl}
                    title={`${title} Episode ${episodeNum}`}
                    poster={animeInfo?.anime.banner || animeInfo?.anime.poster}
                    subtitles={subtitles}
                    engine={playerEngine}
                    onReady={() => setStreamReady(true)}
                    onError={handleDeltaPlaybackError}
                  />
                )}
                {!loadingWatch && !watchData && (
                  <div className="flex h-full items-center justify-center px-6 text-center text-sm text-white/55">
                    {loadingEpisodes ? "Loading episodes..." : error || "Select an episode or source to play."}
                  </div>
                )}
              </div>
            </section>

            {/* Prev / Next & Player Switcher */}
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex gap-2">
                {prevEp && (
                  <button
                    type="button"
                    onClick={() => selectEpisode(prevEp.num)}
                    className="inline-flex h-8 items-center gap-1 rounded-lg border border-white/10 bg-[#0c0c0f] px-3 text-xs text-white/80 hover:border-white/25"
                  >
                    <ChevronLeft className="h-3.5 w-3.5" /> Prev
                  </button>
                )}
                {nextEp && (
                  <button
                    type="button"
                    onClick={() => selectEpisode(nextEp.num)}
                    className="inline-flex h-8 items-center gap-1 rounded-lg border border-white/10 bg-[#0c0c0f] px-3 text-xs text-white/80 hover:border-white/25"
                  >
                    Next <ChevronRight className="h-3.5 w-3.5" />
                  </button>
                )}
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <div className="flex items-center gap-1 rounded-lg border border-border/50 bg-card/60 p-0.5 text-[11px]">
                  {PLAYER_ENGINES.map((item) => (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => {
                        setPlayerEngine(item.id);
                        setPreferredPlayer(item.id);
                      }}
                      className={cn(
                        "rounded px-2 py-1 font-medium transition",
                        playerEngine === item.id
                          ? "bg-primary text-primary-foreground font-semibold"
                          : "text-muted-foreground hover:text-foreground",
                      )}
                    >
                      {item.label}
                    </button>
                  ))}
                </div>

                <button
                  type="button"
                  onClick={() => setDownloadOpen(true)}
                  className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-emerald-500/30 bg-emerald-500/15 px-3 text-xs font-medium text-emerald-300 hover:bg-emerald-500/25"
                >
                  <Download className="h-3.5 w-3.5" /> Download
                </button>
              </div>
            </div>

            {error && (
              <div className="flex items-center gap-2 rounded-xl border border-amber-500/25 bg-amber-500/10 px-4 py-2.5 text-xs text-amber-200">
                <AlertTriangle className="h-4 w-4 shrink-0" />
                <span>{error}</span>
              </div>
            )}

            {/* Episode & Source Controls */}
            <section className="space-y-3 rounded-2xl border border-border/50 bg-card/60 p-3.5 sm:p-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <h1 className="text-base font-bold text-white sm:text-lg">
                  Ep {episodeNum}: {episodes[currentIdx]?.title || `Episode ${episodeNum}`}
                </h1>

                <div className="flex flex-wrap items-center gap-2">
                  <div className="flex items-center gap-1.5 rounded-lg border border-white/10 bg-black/50 px-2.5 py-1 text-xs">
                    <Volume2 className="h-3.5 w-3.5 text-sky-400" />
                    <select
                      aria-label="Audio"
                      value={mode}
                      onChange={(e) => setMode(e.target.value as "sub" | "dub")}
                      className="bg-transparent font-semibold text-white focus:outline-none"
                    >
                      <option value="dub" className="bg-[#0c0c0f]">Dub / Hindi</option>
                      <option value="sub" className="bg-[#0c0c0f]">Sub</option>
                    </select>
                  </div>

                  <div className="flex items-center gap-1.5 rounded-lg border border-white/10 bg-black/50 px-2.5 py-1 text-xs">
                    <Server className="h-3.5 w-3.5 text-emerald-400" />
                    <select
                      aria-label="Source"
                      value={source}
                      onChange={(e) => void changeSource(e.target.value as DeltaSource)}
                      className="bg-transparent font-semibold capitalize text-white focus:outline-none"
                    >
                      {workingSources.map((s) => (
                        <option key={s} value={s} className="bg-[#0c0c0f]">
                          {s}
                        </option>
                      ))}
                    </select>
                    {verifyingSources && (
                      <Loader2 className="h-3 w-3 animate-spin text-muted-foreground" />
                    )}
                  </div>
                </div>
              </div>

              {watchData?.availableServers && watchData.availableServers.length > 0 && (
                <div className="flex flex-wrap gap-1.5">
                  {watchData.availableServers.map((srv) => (
                    <button
                      key={srv}
                      type="button"
                      onClick={() => void loadStream(source, episodeNum, mode, srv)}
                      className={cn(
                        "rounded-md border px-2.5 py-1 text-[11px] font-medium transition",
                        srv === watchData.server
                          ? "border-white bg-white font-semibold text-black"
                          : "border-white/10 bg-white/[0.03] text-white/65 hover:text-white",
                      )}
                    >
                      {srv}
                    </button>
                  ))}
                </div>
              )}
            </section>

            {/* Details Card */}
            <section className="flex flex-col gap-4 rounded-2xl border border-border/50 bg-card/60 p-3.5 sm:flex-row sm:p-4">
              {animeInfo?.anime.poster && (
                <img
                  src={animeInfo.anime.poster}
                  alt={title}
                  className="h-36 w-24 shrink-0 rounded-xl border border-white/10 object-cover"
                />
              )}
              <div className="min-w-0 flex-1 space-y-2">
                <h2 className="text-xl font-black text-white">{title}</h2>
                <div className="flex flex-wrap items-center gap-2 text-xs">
                  {animeInfo?.anime.score && (
                    <span className="inline-flex items-center gap-1 rounded bg-amber-500/20 px-2 py-0.5 font-bold text-amber-400">
                      <Star className="h-3 w-3 fill-amber-400" /> {animeInfo.anime.score.toFixed(1)}
                    </span>
                  )}
                  <span className="rounded bg-white/10 px-2 py-0.5 text-white/80">
                    {animeInfo?.details.format || "TV"}
                  </span>
                  <span className="rounded bg-white/10 px-2 py-0.5 text-white/80">
                    {episodes.length || deltaInfo?.episodeCount || "?"} eps
                  </span>
                </div>
                {animeInfo?.anime.genres && (
                  <div className="flex flex-wrap gap-1.5">
                    {animeInfo.anime.genres.map((g) => (
                      <span
                        key={g}
                        className="rounded-md border border-white/10 bg-white/[0.04] px-2 py-0.5 text-[11px] text-white/75"
                      >
                        {g}
                      </span>
                    ))}
                  </div>
                )}
                {animeInfo?.anime.description && (
                  <p className="line-clamp-3 text-xs leading-relaxed text-white/65">
                    {animeInfo.anime.description}
                  </p>
                )}
              </div>
            </section>
          </div>

          {/* Right Sidebar: Episodes */}
          <aside className="space-y-4">
            <div className="space-y-3 rounded-2xl border border-white/[0.08] bg-[#0c0c0f] p-4">
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold uppercase tracking-wider text-white">
                  EPISODES ({episodes.length})
                </span>
                <span className="text-[11px] capitalize text-white/50">{source}</span>
              </div>

              <div className="relative">
                <Search className="absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-white/40" />
                <input
                  value={epSearch}
                  onChange={(e) => setEpSearch(e.target.value)}
                  placeholder="Search episode..."
                  className="h-9 w-full rounded-lg border border-white/10 bg-black/50 pl-8 pr-3 text-xs text-white placeholder:text-white/35 focus:border-white/25 focus:outline-none"
                />
              </div>

              {loadingEpisodes ? (
                <div className="flex items-center justify-center py-10 text-xs text-white/50">
                  <Loader2 className="mr-2 h-4 w-4 animate-spin" /> Loading episodes...
                </div>
              ) : filteredEpisodes.length === 0 ? (
                <p className="py-6 text-center text-xs text-white/45">No episodes found on {source}.</p>
              ) : (
                <div className="grid max-h-[520px] grid-cols-4 gap-1.5 overflow-y-auto pr-1">
                  {filteredEpisodes.map((ep) => (
                    <button
                      key={`${ep.id}-${ep.num}`}
                      type="button"
                      onClick={() => selectEpisode(ep.num)}
                      title={ep.title}
                      className={cn(
                        "rounded-lg border py-2 text-xs font-semibold transition",
                        ep.num === episodeNum
                          ? "border-white bg-white text-black"
                          : "border-white/10 bg-white/[0.03] text-white/75 hover:border-white/25",
                      )}
                    >
                      {ep.num}
                    </button>
                  ))}
                </div>
              )}
            </div>
          </aside>
        </div>
      </div>

      <AniVexaDownloadModal
        open={downloadOpen}
        onClose={() => setDownloadOpen(false)}
        anilistId={id}
        provider="anikoto"
        animeTitle={title}
        episodeNumber={episodeNum}
        episodeTitle={episodes[currentIdx]?.title}
        thumbnail={animeInfo?.anime.poster}
        mode={mode}
        onModeChange={(nextMode) => setMode(nextMode)}
        servers={serversForModal}
        selectedServerIndex={Math.max(
          0,
          serversForModal.findIndex((s) => s.name === watchData?.server),
        )}
        onSelectServer={(idx) => {
          const target = serversForModal[idx]?.name;
          if (target) void loadStream(source, episodeNum, mode, target);
        }}
        subtitles={subtitles}
      />
    </div>
  );
}

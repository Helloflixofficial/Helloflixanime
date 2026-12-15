import { useCallback, useEffect, useMemo, useState } from "react";
import {
  AlertTriangle,
  Bookmark,
  ChevronLeft,
  ChevronRight,
  Download,
  Keyboard,
  LayoutGrid,
  List,
  Loader2,
  Monitor,
  RefreshCw,
  Search,
  Server,
  Share2,
  Sparkles,
  Star,
  Volume2,
} from "lucide-react";
import { Link, useNavigate, useParams, useSearchParams } from "react-router-dom";
import { cn } from "@/lib/utils";
import {
  ANIVEXA_PROVIDERS,
  getAniVexaEpisodes,
  getAniVexaEpisodesWithFallback,
  getAniVexaWatchUrl,
  getPreferredAudioMode,
  getPreferredProvider,
  resolveAniVexaPlayback,
  verifyWorkingProviders,
  verifyWorkingVideoServers,
  type AniVexaEpisode,
  type AniVexaMode,
  type AniVexaPlayback,
  type AniVexaProvider,
  type AniVexaServer,
} from "@/services/anivexaApi";
import { getAniVexaAnimeInfo, type AniVexaAnimeInfo } from "@/services/anilistCatalog";
import AniVexaVideo, {
  getPreferredPlayer,
  PLAYER_ENGINES,
  setPreferredPlayer,
  type VideoPlayerEngine,
} from "@/components/player/AniVexaVideo";
import AniVexaDownloadModal from "@/components/player/AniVexaDownloadModal";
import { useDownloadManager } from "@/contexts/DownloadManagerContext";
import { useToast } from "@/hooks/use-toast";

export default function AniVexaPage() {
  const { id: pathId } = useParams<{ id?: string }>();
  const navigate = useNavigate();
  const [params, setParams] = useSearchParams();
  const { toast } = useToast();
  const { enqueueDownload, setWidgetVisible } = useDownloadManager();

  const lookupId = pathId || params.get("id") || "";
  const routeProviderParam = params.get("provider") as AniVexaProvider | null;
  const routeModeParam = params.get("type");

  const [provider, setProvider] = useState<AniVexaProvider>(
    routeProviderParam && ANIVEXA_PROVIDERS.includes(routeProviderParam)
      ? routeProviderParam
      : getPreferredProvider(),
  );
  const [mode, setMode] = useState<AniVexaMode>(
    routeModeParam === "dub" || routeModeParam === "sub" ? routeModeParam : getPreferredAudioMode(),
  );
  const [episode, setEpisode] = useState(Number(params.get("ep") || 1));
  const [episodes, setEpisodes] = useState<AniVexaEpisode[]>([]);
  const [loadingEpisodes, setLoadingEpisodes] = useState(false);
  const [episodeError, setEpisodeError] = useState("");
  const [loadingPlayback, setLoadingPlayback] = useState(false);
  const [playback, setPlayback] = useState<AniVexaPlayback | null>(null);
  const [selectedServer, setSelectedServer] = useState(0);
  const [error, setError] = useState("");
  const [animeInfo, setAnimeInfo] = useState<AniVexaAnimeInfo | null>(null);

  // YumeZone UI state
  const [epSearch, setEpSearch] = useState("");
  const [epView, setEpView] = useState<"list" | "grid">("list");
  const [autoPlay, setAutoPlay] = useState(true);
  const [autoSkip, setAutoSkip] = useState(false);
  const [autoNext, setAutoNext] = useState(true);
  const [skipFiller, setSkipFiller] = useState(false);
  const [theatre, setTheatre] = useState(false);
  const [showFullSynopsis, setShowFullSynopsis] = useState(false);
  const [showAllRecs, setShowAllRecs] = useState(false);
  const [showShortcuts, setShowShortcuts] = useState(false);
  const [bookmarked, setBookmarked] = useState(false);
  const [downloadOpen, setDownloadOpen] = useState(false);
  const [downloadingDirect, setDownloadingDirect] = useState(false);
  const [playerEngine, setPlayerEngine] = useState<VideoPlayerEngine>(getPreferredPlayer);
  const [epRefreshKey, setEpRefreshKey] = useState(0);
  const [workingProviders, setWorkingProviders] = useState<AniVexaProvider[]>([...ANIVEXA_PROVIDERS]);
  const [verifyingProviders, setVerifyingProviders] = useState(false);
  const [verifiedServers, setVerifiedServers] = useState<AniVexaServer[] | null>(null);
  const [verifyingServers, setVerifyingServers] = useState(false);
  const [streamReady, setStreamReady] = useState(false);

  const handleVideoReady = useCallback(() => setStreamReady(true), []);
  const handleVideoEnded = useCallback(() => {
    const idx = episodes.findIndex((ep) => ep.number === episode);
    const upcoming = idx >= 0 && idx < episodes.length - 1 ? episodes[idx + 1] : null;
    if (autoNext && upcoming) {
      setEpisode(upcoming.number);
      const next = new URLSearchParams(params);
      next.set("ep", String(upcoming.number));
      setParams(next, { replace: true });
    }
  }, [autoNext, episode, episodes, params, setParams]);

  useEffect(() => {
    if (!pathId) return;
    setProvider(
      routeProviderParam && ANIVEXA_PROVIDERS.includes(routeProviderParam)
        ? routeProviderParam
        : getPreferredProvider(),
    );
    setMode(routeModeParam === "dub" || routeModeParam === "sub" ? routeModeParam : getPreferredAudioMode());
    setEpisode(Number(params.get("ep") || 1));
    setEpisodes([]);
    setEpisodeError("");
    setPlayback(null);
    setError("");
    setAnimeInfo(null);
    setSelectedServer(0);
  }, [pathId, routeModeParam, routeProviderParam]);

  useEffect(() => {
    if (!lookupId) return;
    let active = true;
    getAniVexaAnimeInfo(lookupId)
      .then((result) => {
        if (active) setAnimeInfo(result);
      })
      .catch(() => {
        if (active) setAnimeInfo(null);
      });
    return () => {
      active = false;
    };
  }, [lookupId]);

  useEffect(() => {
    if (!lookupId) return;
    let active = true;
    setLoadingEpisodes(true);
    setEpisodeError("");
    getAniVexaEpisodesWithFallback(lookupId, provider, mode)
      .then(({ episodes: items, provider: resolvedProvider }) => {
        if (!active) return;
        if (resolvedProvider !== provider) setProvider(resolvedProvider);
        setEpisodes(items);
        setEpisode((current) => (items.some((item) => item.number === current) ? current : items[0]?.number || 1));
      })
      .catch((reason: Error) => {
        if (!active) return;
        setEpisodes([]);
        setEpisodeError(reason.message || `No ${mode.toUpperCase()} episodes found on ${provider}.`);
      })
      .finally(() => {
        if (active) setLoadingEpisodes(false);
      });
    return () => {
      active = false;
    };
  }, [lookupId, mode, provider, epRefreshKey]);

  const currentEpisode = useMemo(() => episodes.find((item) => item.number === episode), [episodes, episode]);

  const watchUrl = useMemo(() => {
    if (!lookupId || !currentEpisode?.id) return "";
    return getAniVexaWatchUrl({ provider, anilistId: lookupId, mode, episode, episodeId: currentEpisode.id });
  }, [currentEpisode?.id, episode, lookupId, mode, provider]);

  useEffect(() => {
    if (!lookupId) return;
    let active = true;
    setVerifyingProviders(true);
    setWorkingProviders([...ANIVEXA_PROVIDERS]);
    verifyWorkingProviders(lookupId, mode, (partial) => {
      if (active && partial.length > 0) {
        setWorkingProviders(ANIVEXA_PROVIDERS.filter((p) => partial.includes(p)));
      }
    })
      .then((verified) => {
        if (!active) return;
        setWorkingProviders(verified);
      })
      .finally(() => {
        if (active) setVerifyingProviders(false);
      });
    return () => {
      active = false;
    };
  }, [lookupId, mode]);

  useEffect(() => {
    if (!watchUrl) {
      setPlayback(null);
      setVerifiedServers(null);
      setError("");
      return;
    }
    let active = true;
    setLoadingPlayback(true);
    setPlayback(null);
    setVerifiedServers(null);
    setSelectedServer(0);
    setStreamReady(false);
    setError("");
    resolveAniVexaPlayback({ provider, anilistId: lookupId, mode, episode, episodeId: currentEpisode?.id })
      .then((result) => {
        if (!active) return;
        setPlayback(result);
        setVerifyingServers(true);
        verifyWorkingVideoServers(result.servers)
          .then((working) => {
            if (!active) return;
            setVerifiedServers(working);
            if (working.length > 0) {
              setSelectedServer(0);
            } else {
              const nextProv = workingProviders.find((p) => p !== provider);
              if (nextProv) setProvider(nextProv);
            }
          })
          .finally(() => {
            if (active) setVerifyingServers(false);
          });
      })
      .catch((reason: Error) => {
        if (!active) return;
        setError(reason.message || "This server did not return a playable stream.");
        const nextProv = workingProviders.find((p) => p !== provider);
        if (nextProv) setProvider(nextProv);
      })
      .finally(() => {
        if (active) setLoadingPlayback(false);
      });
    return () => {
      active = false;
    };
  }, [currentEpisode?.id, episode, lookupId, mode, provider, watchUrl]);

  const displayedServers = verifiedServers ?? playback?.servers ?? [];
  const activeServer = displayedServers[selectedServer];
  const activeSourceUrl = activeServer?.embed || activeServer?.url || playback?.url || "";
  const activeSourceKind = activeServer?.embed ? "embed" : activeServer?.url ? "media" : playback?.kind;
  const activeSubtitles = activeServer?.subtitles || playback?.subtitles;

  const handlePlaybackError = useCallback(() => {
    setStreamReady(false);
    if (displayedServers.length > 0 && selectedServer < displayedServers.length - 1) {
      setSelectedServer((current) => current + 1);
      setError("");
      return;
    }
    const nextProv = workingProviders.find((p) => p !== provider);
    if (nextProv) {
      setProvider(nextProv);
      setError("");
      return;
    }
    setError("This server could not play the video. Try switching server or provider.");
  }, [displayedServers.length, provider, selectedServer, workingProviders]);

  useEffect(() => {
    if (loadingPlayback || !activeSourceUrl || activeSourceKind !== "media" || streamReady) return;
    const timer = window.setTimeout(() => {
      handlePlaybackError();
    }, 6000);
    return () => window.clearTimeout(timer);
  }, [activeSourceKind, activeSourceUrl, handlePlaybackError, loadingPlayback, streamReady]);

  const handleDirectDownload = async () => {
    if (!activeSourceUrl) {
      toast({ title: "No video stream loaded yet", variant: "destructive" });
      return;
    }

    const startDirectDownload = (opts: {
      url: string;
      serverName: string;
      quality?: string;
      targetProvider: AniVexaProvider;
      subtitles?: AniVexaPlayback["subtitles"];
      episodeId?: string;
    }) => {
      enqueueDownload({
        anilistId: lookupId,
        animeTitle: animeInfo?.anime.title || `AniList ${lookupId}`,
        episodeNumber: episode,
        episodeTitle: currentEpisode?.title,
        thumbnail: animeInfo?.anime.poster || currentEpisode?.image,
        provider: opts.targetProvider,
        mode,
        quality: opts.quality || "auto",
        outputFormat: "MP4",
        expectedEpisodes: animeInfo?.anime.episodes || episodes.length || undefined,
        streamUrl: opts.url,
        serverName: opts.serverName,
        subtitles: opts.subtitles,
        episodeId: opts.episodeId,
      });
      setWidgetVisible(true);
      toast({
        title: `Downloading Ep ${episode}`,
        description: `Direct download started from ${opts.serverName}.`,
      });
    };

    const directUrl = activeServer?.url || (activeSourceKind === "media" ? activeSourceUrl : "");
    if (activeSourceKind !== "embed" && directUrl) {
      startDirectDownload({
        url: directUrl,
        serverName: activeServer?.name || provider,
        quality: activeServer?.quality,
        targetProvider: provider,
        subtitles: activeSubtitles,
        episodeId: currentEpisode?.id,
      });
      return;
    }

    // Current server is an iframe embed (e.g. VOE): first check sibling servers on the same provider
    const siblingDirect = [...displayedServers, ...(playback?.servers || [])].find((s) => Boolean(s.url));
    if (siblingDirect?.url) {
      startDirectDownload({
        url: siblingDirect.url,
        serverName: siblingDirect.name || provider,
        quality: siblingDirect.quality,
        targetProvider: provider,
        subtitles: siblingDirect.subtitles || activeSubtitles,
        episodeId: currentEpisode?.id,
      });
      return;
    }

    // Otherwise probe other working providers for a direct downloadable stream without leaving the page
    setDownloadingDirect(true);
    try {
      const candidateProviders = workingProviders.filter((p) => p !== provider);
      for (const altProvider of candidateProviders) {
        try {
          const epList = await getAniVexaEpisodes(lookupId, altProvider, mode);
          if (epList.length === 0) continue;
          const expectedEps = animeInfo?.anime.episodes || episodes.length;
          if (expectedEps && expectedEps <= 2 && epList.length > expectedEps + 1) {
            continue;
          }
          const matchEp = epList.find((ep) => ep.number === episode);
          if (!matchEp) continue;

          const altPlayback = await resolveAniVexaPlayback({
            provider: altProvider,
            anilistId: lookupId,
            mode,
            episode,
            episodeId: matchEp.id,
          });
          const directServer = altPlayback.servers.find((s) => Boolean(s.url));
          if (directServer?.url) {
            startDirectDownload({
              url: directServer.url,
              serverName: `${directServer.name} (${altProvider})`,
              quality: directServer.quality,
              targetProvider: altProvider,
              subtitles: directServer.subtitles || altPlayback.subtitles,
              episodeId: matchEp.id,
            });
            return;
          }
        } catch {
          // Try next provider
        }
      }

      // No direct stream available on any provider: fall back to opening the embed page
      window.open(activeSourceUrl, "_blank", "noopener,noreferrer");
      toast({
        title: "Opened embed player in new tab",
        description: "All available servers for this episode are external embeds without a direct media stream.",
      });
    } finally {
      setDownloadingDirect(false);
    }
  };

  const selectEpisode = (number: number) => {
    setEpisode(number);
    const next = new URLSearchParams(params);
    next.set("ep", String(number));
    setParams(next, { replace: true });
  };

  const selectProvider = (nextProvider: AniVexaProvider) => {
    setProvider(nextProvider);
    setEpisodes([]);
    setEpisodeError("");
    setPlayback(null);
    setError("");
    setSelectedServer(0);
    const next = new URLSearchParams(params);
    next.set("provider", nextProvider);
    setParams(next, { replace: true });
  };

  const selectMode = (nextMode: AniVexaMode) => {
    setMode(nextMode);
    setEpisodes([]);
    setEpisodeError("");
    setPlayback(null);
    setError("");
    setSelectedServer(0);
    const next = new URLSearchParams(params);
    next.set("type", nextMode);
    setParams(next, { replace: true });
  };

  const filteredEpisodes = useMemo(() => {
    const q = epSearch.trim().toLowerCase();
    if (!q) return episodes;
    return episodes.filter(
      (ep) => String(ep.number).includes(q) || ep.title.toLowerCase().includes(q),
    );
  }, [episodes, epSearch]);

  const currentIdx = episodes.findIndex((ep) => ep.number === episode);
  const prevEp = currentIdx > 0 ? episodes[currentIdx - 1] : null;
  const nextEp = currentIdx >= 0 && currentIdx < episodes.length - 1 ? episodes[currentIdx + 1] : null;
  const recommendations = showAllRecs
    ? animeInfo?.suggestions || []
    : (animeInfo?.suggestions || []).slice(0, 6);

  if (!lookupId) {
    return (
      <div className="flex min-h-screen flex-col items-center justify-center bg-black px-4 text-center text-white">
        <h1 className="text-2xl font-bold">Select an anime to watch</h1>
        <p className="mt-2 text-sm text-white/50">Browse the home page or search to start playback.</p>
        <Link to="/" className="mt-4 rounded-lg bg-white px-5 py-2 text-xs font-bold text-black">
          Go Home
        </Link>
      </div>
    );
  }

  return (
    <div className="min-h-screen overflow-x-hidden bg-background pb-10 text-foreground">
      <main className="mx-auto max-w-[1440px] px-3 py-3 sm:px-4 sm:py-4 md:px-6">
        <div
          className={cn(
            "grid gap-5",
            theatre ? "grid-cols-1" : "grid-cols-1 lg:grid-cols-[1fr_360px]",
          )}
        >
          {/* Left / Main Column */}
          <div className="min-w-0 space-y-3">
            {/* Video Player Container */}
            <section className="overflow-hidden rounded-xl sm:rounded-2xl border border-border/50 bg-black shadow-2xl">
              <div className="relative aspect-video bg-black">
                {loadingPlayback && (
                  <div className="absolute inset-0 z-10 flex flex-col items-center justify-center gap-3 bg-black text-xs text-white/65">
                    <Loader2 className="h-8 w-8 animate-spin text-white" />
                    Loading {provider} ({mode.toUpperCase()}) stream...
                  </div>
                )}
                {!loadingPlayback && activeSourceKind === "embed" && activeSourceUrl && (
                  <iframe
                    key={activeSourceUrl}
                    src={activeSourceUrl}
                    title={`AniVexa ${provider} episode ${episode}`}
                    className="h-full w-full"
                    allow="autoplay; fullscreen; picture-in-picture"
                    allowFullScreen
                    referrerPolicy="no-referrer"
                  />
                )}
                {!loadingPlayback && activeSourceKind === "media" && activeSourceUrl && (
                  <AniVexaVideo
                    key={`${playerEngine}-${activeSourceUrl}`}
                    src={activeSourceUrl}
                    title={`AniVexa ${provider} episode ${episode}`}
                    poster={currentEpisode?.image || animeInfo?.anime.banner}
                    subtitles={activeSubtitles}
                    engine={playerEngine}
                    autoPlay={autoPlay}
                    onReady={handleVideoReady}
                    onEnded={handleVideoEnded}
                    onError={handlePlaybackError}
                  />
                )}
                {!loadingPlayback && !playback && (
                  <div className="flex h-full flex-col items-center justify-center px-6 text-center text-sm text-white/60">
                    {loadingEpisodes ? (
                      <>
                        <Loader2 className="mb-2 h-7 w-7 animate-spin text-white" />
                        <span>Finding episodes on {provider}...</span>
                      </>
                    ) : (
                      <span>{episodeError || error || "No playable source found. Switch server or provider below."}</span>
                    )}
                  </div>
                )}
              </div>
            </section>

            {/* Next / Shortcuts Row */}
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                {prevEp && (
                  <button
                    type="button"
                    onClick={() => selectEpisode(prevEp.number)}
                    className="inline-flex h-8 items-center gap-1 rounded-lg border border-white/10 bg-[#0c0c0f] px-3 text-xs font-medium text-white/80 hover:border-white/25 hover:text-white"
                  >
                    <ChevronLeft className="h-3.5 w-3.5" /> Prev
                  </button>
                )}
                {nextEp && (
                  <button
                    type="button"
                    onClick={() => selectEpisode(nextEp.number)}
                    className="inline-flex h-8 items-center gap-1 rounded-lg border border-white/10 bg-[#0c0c0f] px-3 text-xs font-medium text-white/80 hover:border-white/25 hover:text-white"
                  >
                    Next <ChevronRight className="h-3.5 w-3.5" />
                  </button>
                )}
              </div>

              <button
                type="button"
                onClick={() => setShowShortcuts((s) => !s)}
                className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-white/10 bg-[#0c0c0f] px-3 text-xs text-white/60 hover:text-white"
              >
                <Keyboard className="h-3.5 w-3.5" /> Shortcuts
              </button>
            </div>

            {showShortcuts && (
              <div className="rounded-xl border border-white/[0.08] bg-[#0c0c0f] px-4 py-2.5 text-[11px] text-white/60 flex flex-wrap gap-4">
                <span><strong className="text-white">Space / K</strong> Play / Pause</span>
                <span><strong className="text-white">F</strong> Fullscreen</span>
                <span><strong className="text-white">M</strong> Mute</span>
                <span><strong className="text-white">← / →</strong> Seek ±5s</span>
              </div>
            )}

            {/* PREFERENCES Bar */}
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-border/50 bg-card/60 px-3 py-2 sm:px-3.5">
              <div className="flex flex-wrap items-center gap-2">
                <span className="text-[10px] font-bold uppercase tracking-wider text-white/40">PREFERENCES:</span>
                {(
                  [
                    { label: "Auto Play", active: autoPlay, toggle: () => setAutoPlay((v) => !v) },
                    { label: "Auto Skip", active: autoSkip, toggle: () => setAutoSkip((v) => !v) },
                    { label: "Auto Next", active: autoNext, toggle: () => setAutoNext((v) => !v) },
                    { label: "Skip Filler", active: skipFiller, toggle: () => setSkipFiller((v) => !v) },
                  ] as const
                ).map((pref) => (
                  <button
                    key={pref.label}
                    type="button"
                    onClick={pref.toggle}
                    className={cn(
                      "inline-flex items-center gap-1.5 rounded-md border px-2.5 py-1 text-[11px] font-medium transition",
                      pref.active
                        ? "border-emerald-500/30 bg-emerald-500/10 text-emerald-300"
                        : "border-white/10 bg-white/[0.03] text-white/55 hover:text-white",
                    )}
                  >
                    <span
                      className={cn(
                        "h-1.5 w-1.5 rounded-full",
                        pref.active ? "bg-emerald-400" : "bg-white/30",
                      )}
                    />
                    {pref.label}
                  </button>
                ))}
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <div className="flex items-center gap-1 rounded-md border border-border/50 bg-background/50 p-0.5 text-[11px]">
                  {PLAYER_ENGINES.map((item) => (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => {
                        setPlayerEngine(item.id);
                        setPreferredPlayer(item.id);
                      }}
                      className={cn(
                        "rounded px-2 py-0.5 font-medium transition",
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
                  onClick={() => setTheatre((t) => !t)}
                  className={cn(
                    "inline-flex items-center gap-1.5 rounded-md border px-2.5 py-1 text-[11px] font-medium transition",
                    theatre
                      ? "border-white bg-white text-black"
                      : "border-white/10 bg-white/[0.03] text-white/70 hover:text-white",
                  )}
                >
                  <Monitor className="h-3 w-3" /> Theatre
                </button>
                <button
                  type="button"
                  onClick={handleDirectDownload}
                  disabled={!activeSourceUrl || downloadingDirect}
                  title="Download the currently playing video directly from this server"
                  className="inline-flex items-center gap-1.5 rounded-md border border-emerald-500/35 bg-emerald-500/15 px-2.5 py-1 text-[11px] font-semibold text-emerald-300 transition hover:bg-emerald-500/25 disabled:cursor-not-allowed disabled:opacity-40"
                >
                  {downloadingDirect ? (
                    <Loader2 className="h-3 w-3 animate-spin" />
                  ) : (
                    <Download className="h-3 w-3" />
                  )}
                  {downloadingDirect ? "FINDING STREAM..." : "DOWNLOAD VIDEO"}
                </button>
              </div>
            </div>

            {error && (
              <div className="flex items-center gap-2 rounded-xl border border-amber-500/25 bg-amber-500/10 px-4 py-2.5 text-xs text-amber-200">
                <AlertTriangle className="h-4 w-4 shrink-0" />
                <span>{error}</span>
              </div>
            )}

            {/* Episode Control + Server Card */}
            <section className="rounded-2xl border border-border/50 bg-card/60 p-3.5 sm:p-4 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <h1 className="text-base sm:text-lg font-bold text-white">
                  Ep {episode}: {currentEpisode?.title || `Episode ${episode}`}
                </h1>

                {/* Audio + Provider/Server Selectors */}
                <div className="flex flex-wrap items-center gap-2">
                  <div className="flex items-center gap-1.5 rounded-lg border border-white/10 bg-black/50 px-2.5 py-1 text-xs">
                    <Volume2 className="h-3.5 w-3.5 text-sky-400" />
                    <span className="text-white/50">Audio:</span>
                    <select
                      aria-label="Audio mode"
                      value={mode}
                      onChange={(e) => selectMode(e.target.value as AniVexaMode)}
                      className="bg-transparent font-semibold text-white focus:outline-none"
                    >
                      <option value="sub" className="bg-[#0c0c0f]">Sub</option>
                      <option value="dub" className="bg-[#0c0c0f]">Dub</option>
                    </select>
                  </div>

                  <div className="flex items-center gap-1.5 rounded-lg border border-white/10 bg-black/50 px-2.5 py-1 text-xs">
                    <Server className="h-3.5 w-3.5 text-emerald-400" />
                    <span className="text-white/50">Server:</span>
                    <select
                      aria-label="Provider"
                      value={provider}
                      onChange={(e) => selectProvider(e.target.value as AniVexaProvider)}
                      className="bg-transparent font-semibold capitalize text-white focus:outline-none"
                    >
                      {(workingProviders.length > 0 ? workingProviders : [provider]).map((p) => (
                        <option key={p} value={p} className="bg-[#0c0c0f]">
                          {p}
                        </option>
                      ))}
                    </select>
                    {verifyingProviders && (
                      <Loader2 className="h-3 w-3 animate-spin text-muted-foreground" />
                    )}
                    <span className="rounded bg-emerald-500/20 px-1.5 py-0.5 text-[10px] font-bold uppercase text-emerald-300">
                      {mode}
                    </span>
                  </div>
                </div>
              </div>

              {(displayedServers.length > 0 || verifyingServers) && (
                <div className="flex flex-wrap items-center gap-1.5">
                  {verifyingServers && (
                    <span className="inline-flex items-center gap-1 text-[11px] text-muted-foreground mr-1">
                      <Loader2 className="h-3 w-3 animate-spin" /> Checking servers...
                    </span>
                  )}
                  {displayedServers.map((srv, idx) => (
                    <button
                      key={`${srv.name}-${idx}`}
                      type="button"
                      onClick={() => {
                        setSelectedServer(idx);
                        setStreamReady(false);
                        setError("");
                      }}
                      className={cn(
                        "rounded-md border px-2.5 py-1 text-[11px] font-medium transition",
                        idx === selectedServer
                          ? "border-primary bg-primary text-primary-foreground font-semibold"
                          : "border-border/50 bg-background/40 text-muted-foreground hover:text-foreground",
                      )}
                    >
                      {srv.name}
                      {srv.quality ? ` · ${srv.quality}` : ""}
                      {srv.type ? ` (${srv.type.toUpperCase()})` : ""}
                    </button>
                  ))}
                </div>
              )}

              {/* Action Row */}
              <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                <span className="rounded-md border border-white/10 bg-white/[0.03] px-2.5 py-1 text-xs text-white/70">
                  {episodes.length || animeInfo?.details.episodes || 0} eps
                </span>

                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      navigator.clipboard?.writeText(window.location.href);
                      toast({ title: "Watch link copied" });
                    }}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-white/10 bg-white/[0.03] px-2.5 py-1 text-xs text-white/75 hover:text-white"
                  >
                    <Share2 className="h-3.5 w-3.5" /> Share
                  </button>
                  <button
                    type="button"
                    onClick={() => setDownloadOpen(true)}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-emerald-500/30 bg-emerald-500/15 px-3 py-1 text-xs font-medium text-emerald-300 hover:bg-emerald-500/25"
                  >
                    <Download className="h-3.5 w-3.5" /> DOWNLOAD MANAGER
                  </button>
                </div>
              </div>

              {currentEpisode?.description && (
                <p className="border-t border-white/[0.06] pt-2.5 text-xs leading-relaxed text-white/60">
                  {currentEpisode.description}
                </p>
              )}
            </section>

            {/* Anime Info Card below player */}
            {animeInfo && (
              <section className="rounded-2xl border border-border/50 bg-card/60 p-3.5 sm:p-4">
                <div className="flex flex-col gap-4 sm:flex-row">
                  <Link to={`/anime/${lookupId}`} className="shrink-0">
                    <img
                      src={animeInfo.anime.poster}
                      alt={animeInfo.anime.title}
                      className="h-40 w-28 rounded-xl border border-white/10 object-cover"
                    />
                  </Link>
                  <div className="min-w-0 flex-1 space-y-2">
                    <div className="flex flex-wrap items-start justify-between gap-2">
                      <div>
                        <Link to={`/anime/${lookupId}`} className="text-xl font-black text-white hover:underline">
                          {animeInfo.anime.title}
                        </Link>
                        {animeInfo.details.romajiTitle && (
                          <p className="text-xs text-white/45">{animeInfo.details.romajiTitle}</p>
                        )}
                      </div>
                      <button
                        type="button"
                        onClick={() => {
                          setBookmarked((b) => !b);
                          toast({ title: bookmarked ? "Removed from Watchlist" : "Added to Watchlist" });
                        }}
                        className={cn(
                          "inline-flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-medium transition",
                          bookmarked
                            ? "border-white bg-white text-black"
                            : "border-white/15 bg-white/[0.04] text-white/80 hover:border-white/30",
                        )}
                      >
                        <Bookmark className="h-3.5 w-3.5" /> {bookmarked ? "In Watchlist" : "Add to Watchlist"}
                      </button>
                    </div>

                    {animeInfo.anime.genres && (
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

                    <div className="flex flex-wrap items-center gap-2 text-[11px]">
                      {animeInfo.anime.score && (
                        <span className="inline-flex items-center gap-1 rounded bg-amber-500/20 px-2 py-0.5 font-bold text-amber-400">
                          <Star className="h-3 w-3 fill-amber-400" /> {animeInfo.anime.score.toFixed(1)}
                        </span>
                      )}
                      <span className="rounded bg-white/10 px-2 py-0.5 text-white/80">
                        {animeInfo.details.format || "TV"}
                      </span>
                      <span className="rounded bg-white/10 px-2 py-0.5 text-white/80">
                        {episodes.length || animeInfo.details.episodes || "?"} eps
                      </span>
                      {animeInfo.details.duration && (
                        <span className="rounded bg-white/10 px-2 py-0.5 text-white/80">
                          {animeInfo.details.duration} min
                        </span>
                      )}
                      <span className="inline-flex items-center gap-1 rounded bg-emerald-500/15 px-2 py-0.5 text-emerald-300">
                        <span className="h-1.5 w-1.5 rounded-full bg-emerald-400" />
                        {animeInfo.details.status || "Airing"}
                      </span>
                    </div>

                    {animeInfo.details.studios.length > 0 && (
                      <p className="text-[11px] text-white/45">{animeInfo.details.studios.join(", ")}</p>
                    )}

                    {animeInfo.anime.description && (
                      <div>
                        <p
                          className={cn(
                            "text-xs leading-relaxed text-white/65",
                            !showFullSynopsis && "line-clamp-3",
                          )}
                        >
                          {animeInfo.anime.description}
                        </p>
                        {animeInfo.anime.description.length > 180 && (
                          <button
                            type="button"
                            onClick={() => setShowFullSynopsis((s) => !s)}
                            className="mt-1 text-[11px] font-bold text-white hover:underline"
                          >
                            {showFullSynopsis ? "Show less" : "Read more"}
                          </button>
                        )}
                      </div>
                    )}
                  </div>
                </div>
              </section>
            )}
          </div>

          {/* Right Sidebar: Episodes + Next Release + Recommendations */}
          {!theatre && (
            <aside className="space-y-4">
              {/* EPISODES Panel */}
              <div className="rounded-2xl border border-white/[0.08] bg-[#0c0c0f] p-4 space-y-3">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <span className="text-xs font-bold uppercase tracking-wider text-white">EPISODES</span>
                    <button
                      type="button"
                      aria-label="Refresh episodes"
                      onClick={() => setEpRefreshKey((k) => k + 1)}
                      className="text-white/50 hover:text-white"
                    >
                      <RefreshCw className={cn("h-3.5 w-3.5", loadingEpisodes && "animate-spin")} />
                    </button>
                  </div>

                  <div className="flex rounded-lg border border-white/10 bg-black/40 p-0.5">
                    <button
                      type="button"
                      aria-label="List view"
                      onClick={() => setEpView("list")}
                      className={cn("rounded p-1", epView === "list" ? "bg-white/15 text-white" : "text-white/45")}
                    >
                      <List className="h-3.5 w-3.5" />
                    </button>
                    <button
                      type="button"
                      aria-label="Grid view"
                      onClick={() => setEpView("grid")}
                      className={cn("rounded p-1", epView === "grid" ? "bg-white/15 text-white" : "text-white/45")}
                    >
                      <LayoutGrid className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>

                <div className="relative">
                  <Search className="absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-white/40" />
                  <input
                    value={epSearch}
                    onChange={(e) => setEpSearch(e.target.value)}
                    placeholder="Search episode number or title..."
                    className="h-9 w-full rounded-lg border border-white/10 bg-black/50 pl-8 pr-3 text-xs text-white placeholder:text-white/35 focus:border-white/25 focus:outline-none"
                  />
                </div>

                {loadingEpisodes ? (
                  <div className="flex items-center justify-center py-10 text-xs text-white/50">
                    <Loader2 className="mr-2 h-4 w-4 animate-spin" /> Loading episodes...
                  </div>
                ) : filteredEpisodes.length === 0 ? (
                  <p className="py-6 text-center text-xs text-white/50">No episodes available.</p>
                ) : epView === "list" ? (
                  <div className="max-h-[420px] space-y-2 overflow-y-auto pr-1">
                    {filteredEpisodes.map((ep) => {
                      const active = ep.number === episode;
                      return (
                        <button
                          key={`${ep.id}-${ep.number}`}
                          type="button"
                          onClick={() => selectEpisode(ep.number)}
                          className={cn(
                            "flex w-full items-center gap-3 rounded-xl border p-2 text-left transition",
                            active
                              ? "border-white bg-white text-black"
                              : "border-white/[0.06] bg-white/[0.03] text-white hover:border-white/20",
                          )}
                        >
                          <div className="relative h-14 w-24 shrink-0 overflow-hidden rounded-lg bg-black">
                            <img
                              src={ep.image || animeInfo?.anime.banner || animeInfo?.anime.poster || "/placeholder.svg"}
                              alt={ep.title}
                              loading="lazy"
                              className="h-full w-full object-cover"
                            />
                            <span className="absolute bottom-1 left-1 rounded bg-black/80 px-1.5 py-0.5 text-[9px] font-bold text-white">
                              EP {ep.number}
                            </span>
                          </div>
                          <div className="min-w-0 flex-1">
                            <p className="line-clamp-1 text-xs font-bold">
                              {ep.number}. {ep.title}
                            </p>
                            {ep.description && (
                              <p
                                className={cn(
                                  "mt-0.5 line-clamp-1 text-[11px]",
                                  active ? "text-black/70" : "text-white/50",
                                )}
                              >
                                {ep.description}
                              </p>
                            )}
                          </div>
                        </button>
                      );
                    })}
                  </div>
                ) : (
                  <div className="grid max-h-[420px] grid-cols-5 gap-1.5 overflow-y-auto pr-1">
                    {filteredEpisodes.map((ep) => (
                      <button
                        key={`${ep.id}-${ep.number}`}
                        type="button"
                        onClick={() => selectEpisode(ep.number)}
                        title={ep.title}
                        className={cn(
                          "rounded-lg border py-2 text-xs font-semibold transition",
                          ep.number === episode
                            ? "border-white bg-white text-black"
                            : "border-white/10 bg-white/[0.03] text-white/75 hover:border-white/25",
                        )}
                      >
                        {ep.number}
                      </button>
                    ))}
                  </div>
                )}
              </div>

              {/* Next Release Banner */}
              {animeInfo?.details.nextAiringEpisode && (
                <div className="flex items-center justify-between rounded-xl border border-white/[0.08] bg-[#0c0c0f] px-3.5 py-2.5 text-xs">
                  <span className="flex items-center gap-2 text-white/80">
                    <span className="h-2 w-2 rounded-full bg-emerald-400" />
                    Next Release: Episode {animeInfo.details.nextAiringEpisode.episode}
                  </span>
                  <span className="rounded bg-emerald-500/15 px-2 py-0.5 text-[11px] font-semibold text-emerald-300">
                    {new Date(animeInfo.details.nextAiringEpisode.airingAt * 1000).toLocaleDateString()}
                  </span>
                </div>
              )}

              {/* RECOMMENDATIONS (YumeZone clone) */}
              {animeInfo?.suggestions && animeInfo.suggestions.length > 0 && (
                <div className="space-y-3">
                  <div className="flex items-center justify-between">
                    <span className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-white">
                      <Sparkles className="h-3.5 w-3.5 text-white/70" /> RECOMMENDATIONS
                    </span>
                    <span className="text-[11px] text-white/45">{animeInfo.suggestions.length} picks</span>
                  </div>

                  <div className="space-y-2">
                    {recommendations.map((rec) => (
                      <Link
                        key={rec.id}
                        to={`/anivexa/${rec.id}`}
                        className="flex items-center gap-3 rounded-xl border border-white/[0.08] bg-[#0c0c0f] p-2 transition hover:border-white/25"
                      >
                        <img
                          src={rec.poster}
                          alt={rec.title}
                          className="h-14 w-10 shrink-0 rounded-lg object-cover"
                        />
                        <div className="min-w-0 flex-1">
                          <p className="line-clamp-1 text-xs font-semibold text-white">
                            • {rec.title}
                          </p>
                          <div className="mt-1 flex items-center gap-2 text-[11px] text-white/50">
                            <span>{rec.tvInfo?.showType || "ANIME"}</span>
                            {rec.score && (
                              <span className="inline-flex items-center gap-0.5 font-semibold text-amber-400">
                                <Star className="h-2.5 w-2.5 fill-amber-400" /> {Math.round(rec.score * 10)}%
                              </span>
                            )}
                          </div>
                        </div>
                      </Link>
                    ))}
                  </div>

                  {animeInfo.suggestions.length > 6 && (
                    <button
                      type="button"
                      onClick={() => setShowAllRecs((s) => !s)}
                      className="w-full rounded-xl border border-white/[0.08] bg-[#0c0c0f] py-2 text-xs font-semibold text-white/75 transition hover:border-white/25 hover:text-white"
                    >
                      {showAllRecs
                        ? "Show Fewer Recommendations"
                        : `Show All Recommendations (${animeInfo.suggestions.length})`}
                    </button>
                  )}
                </div>
              )}
            </aside>
          )}
        </div>
      </main>

      <AniVexaDownloadModal
        open={downloadOpen}
        onClose={() => setDownloadOpen(false)}
        anilistId={lookupId}
        provider={provider}
        animeTitle={animeInfo?.anime.title || `AniList ${lookupId}`}
        episodeNumber={episode}
        episodeTitle={currentEpisode?.title}
        episodeId={currentEpisode?.id}
        thumbnail={animeInfo?.anime.poster || currentEpisode?.image}
        mode={mode}
        onModeChange={selectMode}
        servers={displayedServers}
        selectedServerIndex={selectedServer}
        onSelectServer={(idx) => {
          setSelectedServer(idx);
          setError("");
        }}
        subtitles={activeSubtitles}
      />
    </div>
  );
}

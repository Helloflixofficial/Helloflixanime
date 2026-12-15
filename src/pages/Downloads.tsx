import { useEffect, useMemo, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import {
  Check,
  CheckCircle2,
  Download,
  HardDrive,
  History,
  Layers,
  Loader2,
  Pause,
  Play,
  RotateCcw,
  Search,
  Trash2,
  X,
} from "lucide-react";
import { useDownloadManager, type DownloadItem } from "@/contexts/DownloadManagerContext";
import { getAniVexaAnimeInfo } from "@/services/anilistCatalog";
import {
  ANIVEXA_PROVIDERS,
  getAniVexaEpisodesWithFallback,
  type AniVexaEpisode,
  type AniVexaMode,
  type AniVexaProvider,
} from "@/services/anivexaApi";
import { cn } from "@/lib/utils";
import { useToast } from "@/hooks/use-toast";

const formatBytes = (bytes?: number) => {
  if (!bytes || bytes <= 0) return "0 MB";
  if (bytes >= 1024 * 1024 * 1024) return `${(bytes / (1024 * 1024 * 1024)).toFixed(2)} GB`;
  if (bytes >= 1024 * 1024) return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
  return `${Math.round(bytes / 1024)} KB`;
};

const formatSpeed = (bps: number) => {
  if (!bps || bps <= 0) return "";
  if (bps >= 1024 * 1024) return `${(bps / (1024 * 1024)).toFixed(1)} MB/s`;
  return `${Math.round(bps / 1024)} KB/s`;
};

export default function Downloads() {
  const [params] = useSearchParams();
  const { toast } = useToast();
  const {
    items,
    enqueueBatch,
    pauseDownload,
    resumeDownload,
    cancelDownload,
    retryDownload,
    removeDownload,
    clearCompleted,
    pauseAll,
    resumeAll,
    saveCompletedFile,
    setWidgetVisible,
  } = useDownloadManager();

  const initialId = params.get("id") || "";
  const [activeTab, setActiveTab] = useState<"queue" | "history" | "batch">(
    initialId ? "batch" : "queue",
  );
  const [historySearch, setHistorySearch] = useState("");
  const [historyFilter, setHistoryFilter] = useState<"all" | "completed" | "paused" | "error">("all");

  // Batch Downloader State
  const [batchId, setBatchId] = useState(initialId);
  const [batchTitle, setBatchTitle] = useState("");
  const [batchPoster, setBatchPoster] = useState("");
  const [batchEpisodes, setBatchEpisodes] = useState<AniVexaEpisode[]>([]);
  const [batchProvider, setBatchProvider] = useState<AniVexaProvider>("animegg");
  const [batchMode, setBatchMode] = useState<AniVexaMode>("sub");
  const [batchQuality, setBatchQuality] = useState("1080p");
  const [batchFormat, setBatchFormat] = useState<"MKV" | "MP4">("MKV");
  const [loadingBatch, setLoadingBatch] = useState(false);
  const [selectedEps, setSelectedEps] = useState<Record<number, boolean>>({});

  useEffect(() => {
    setWidgetVisible(false);
  }, [setWidgetVisible]);

  const loadBatchAnime = async (idToLoad: string) => {
    const cleanId = idToLoad.trim();
    if (!cleanId) return;
    setLoadingBatch(true);
    setBatchEpisodes([]);
    setSelectedEps({});
    try {
      const [infoRes, epRes] = await Promise.allSettled([
        getAniVexaAnimeInfo(cleanId),
        getAniVexaEpisodesWithFallback(cleanId, batchProvider, batchMode),
      ]);

      if (infoRes.status === "fulfilled") {
        setBatchTitle(infoRes.value.anime.title);
        setBatchPoster(infoRes.value.anime.poster);
      } else {
        setBatchTitle(`AniList ${cleanId}`);
        setBatchPoster("");
      }

      if (epRes.status === "fulfilled") {
        setBatchEpisodes(epRes.value.episodes);
        setBatchProvider(epRes.value.provider);
        const allMap: Record<number, boolean> = {};
        epRes.value.episodes.forEach((e) => {
          allMap[e.number] = true;
        });
        setSelectedEps(allMap);
      } else {
        toast({ variant: "destructive", title: "No episodes found for this AniList ID" });
      }
    } finally {
      setLoadingBatch(false);
    }
  };

  useEffect(() => {
    if (initialId) {
      void loadBatchAnime(initialId);
    }
  }, [initialId]);

  const activeItems = useMemo(
    () => items.filter((i) => i.status === "downloading" || i.status === "queued" || i.status === "paused"),
    [items],
  );

  const historyItems = useMemo(() => {
    const q = historySearch.trim().toLowerCase();
    return items.filter((i) => {
      if (historyFilter !== "all" && i.status !== historyFilter) return false;
      if (!q) return true;
      return (
        i.animeTitle.toLowerCase().includes(q) ||
        String(i.episodeNumber).includes(q) ||
        (i.episodeTitle || "").toLowerCase().includes(q)
      );
    });
  }, [historyFilter, historySearch, items]);

  const stats = useMemo(() => {
    const downloading = items.filter((i) => i.status === "downloading").length;
    const queued = items.filter((i) => i.status === "queued").length;
    const completed = items.filter((i) => i.status === "completed").length;
    const totalBytes = items.reduce((acc, i) => acc + (i.downloadedBytes || 0), 0);
    return { downloading, queued, completed, totalBytes };
  }, [items]);

  const selectedBatchCount = Object.values(selectedEps).filter(Boolean).length;

  const handleStartBatch = (all = false) => {
    const targets = all
      ? batchEpisodes
      : batchEpisodes.filter((ep) => Boolean(selectedEps[ep.number]));

    if (targets.length === 0) {
      toast({ variant: "destructive", title: "Select at least one episode" });
      return;
    }

    enqueueBatch(
      targets.map((ep) => ({
        anilistId: batchId.trim(),
        animeTitle: batchTitle || `AniList ${batchId}`,
        episodeNumber: ep.number,
        episodeTitle: ep.title,
        thumbnail: ep.image || batchPoster,
        provider: batchProvider,
        mode: batchMode,
        quality: batchQuality,
        outputFormat: batchFormat,
        episodeId: ep.id,
      })),
    );

    toast({
      title: `Queued ${targets.length} episode${targets.length > 1 ? "s" : ""}`,
      description: "Downloads are starting in the background.",
    });
    setActiveTab("queue");
  };

  const renderDownloadRow = (item: DownloadItem, isHistory = false) => (
    <div
      key={item.id}
      className="flex flex-col gap-3 rounded-2xl border border-white/[0.08] bg-[#0c0c0f] p-4 sm:flex-row sm:items-center"
    >
      <Link to={`/anivexa/${item.anilistId}?ep=${item.episodeNumber}&provider=${item.provider}`} className="shrink-0">
        <img
          src={item.thumbnail || "/placeholder.svg"}
          alt={item.animeTitle}
          className="h-20 w-16 rounded-xl border border-white/10 object-cover"
        />
      </Link>

      <div className="min-w-0 flex-1 space-y-1.5">
        <div className="flex flex-wrap items-center gap-2">
          <span className="rounded-full bg-[#91b8b1]/15 px-2 py-0.5 text-[10px] font-bold uppercase text-[#91b8b1]">
            EP {item.episodeNumber}
          </span>
          <span className="rounded bg-white/10 px-1.5 py-0.5 text-[10px] font-semibold uppercase text-white/75">
            {item.mode} · {item.outputFormat}
          </span>
          <span className="rounded bg-white/5 px-1.5 py-0.5 text-[10px] capitalize text-white/55">
            {item.provider}
          </span>
          {item.status === "completed" && (
            <span className="inline-flex items-center gap-1 rounded bg-emerald-500/15 px-2 py-0.5 text-[10px] font-bold text-emerald-300">
              <CheckCircle2 className="h-3 w-3" /> Completed
            </span>
          )}
          {item.status === "paused" && (
            <span className="rounded bg-amber-500/15 px-2 py-0.5 text-[10px] font-bold text-amber-300">
              Paused
            </span>
          )}
          {item.status === "error" && (
            <span className="rounded bg-rose-500/15 px-2 py-0.5 text-[10px] font-bold text-rose-300">
              Failed
            </span>
          )}
        </div>

        <h3 className="truncate text-sm font-bold text-white">
          {item.animeTitle}
          {item.episodeTitle ? ` — ${item.episodeTitle}` : ""}
        </h3>

        {/* Progress Bar */}
        {!isHistory || item.status !== "completed" ? (
          <div className="space-y-1">
            <div className="flex items-center justify-between text-[11px] text-white/55">
              <span>{item.statusText}</span>
              <span className="flex items-center gap-2">
                {item.speedBps > 0 && <span className="text-[#91b8b1]">{formatSpeed(item.speedBps)}</span>}
                <span>{formatBytes(item.downloadedBytes)}</span>
                <span className="font-bold text-white">{item.progress}%</span>
              </span>
            </div>
            <div className="h-1.5 w-full overflow-hidden rounded-full bg-white/10">
              <div
                className={cn(
                  "h-full transition-all duration-200",
                  item.status === "error"
                    ? "bg-rose-500"
                    : item.status === "paused"
                      ? "bg-amber-400"
                      : "bg-[#91b8b1]",
                )}
                style={{ width: `${item.progress}%` }}
              />
            </div>
          </div>
        ) : (
          <div className="flex flex-wrap items-center gap-3 text-[11px] text-white/45">
            <span>{formatBytes(item.downloadedBytes)}</span>
            {item.completedAt && <span>· {new Date(item.completedAt).toLocaleString()}</span>}
          </div>
        )}
      </div>

      {/* Controls */}
      <div className="flex flex-wrap items-center gap-2 shrink-0">
        {item.status === "downloading" || item.status === "queued" ? (
          <button
            type="button"
            onClick={() => pauseDownload(item.id)}
            className="inline-flex h-9 items-center gap-1.5 rounded-xl border border-amber-500/30 bg-amber-500/10 px-3 text-xs font-semibold text-amber-300 hover:bg-amber-500/20"
          >
            <Pause className="h-3.5 w-3.5" /> Pause
          </button>
        ) : item.status === "paused" ? (
          <button
            type="button"
            onClick={() => resumeDownload(item.id)}
            className="inline-flex h-9 items-center gap-1.5 rounded-xl bg-[#91b8b1] px-3 text-xs font-bold text-black hover:brightness-110"
          >
            <Play className="h-3.5 w-3.5 fill-current" /> Resume
          </button>
        ) : item.status === "error" ? (
          <button
            type="button"
            onClick={() => retryDownload(item.id)}
            className="inline-flex h-9 items-center gap-1.5 rounded-xl bg-[#91b8b1] px-3 text-xs font-bold text-black hover:brightness-110"
          >
            <RotateCcw className="h-3.5 w-3.5" /> Retry
          </button>
        ) : (
          <button
            type="button"
            onClick={() => saveCompletedFile(item.id)}
            className="inline-flex h-9 items-center gap-1.5 rounded-xl bg-[#91b8b1] px-3 text-xs font-bold text-black hover:brightness-110"
          >
            <Download className="h-3.5 w-3.5" /> Save Again
          </button>
        )}

        <Link
          to={`/anivexa/${item.anilistId}?ep=${item.episodeNumber}&provider=${item.provider}&type=${item.mode}`}
          className="inline-flex h-9 items-center gap-1.5 rounded-xl border border-white/10 bg-white/5 px-3 text-xs font-medium text-white/80 hover:bg-white/10"
        >
          Watch
        </Link>

        <button
          type="button"
          aria-label="Remove"
          onClick={() => (isHistory ? removeDownload(item.id) : cancelDownload(item.id))}
          className="inline-flex h-9 w-9 items-center justify-center rounded-xl border border-white/10 bg-white/5 text-white/60 hover:border-rose-500/40 hover:text-rose-400"
        >
          {isHistory ? <Trash2 className="h-4 w-4" /> : <X className="h-4 w-4" />}
        </button>
      </div>
    </div>
  );

  return (
    <div className="min-h-screen overflow-x-hidden bg-background pb-10 text-foreground">
      <div className="mx-auto max-w-[1360px] space-y-6 px-3 py-4 sm:px-4 sm:py-6 md:px-6">
        {/* Header */}
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-[#91b8b1]">
              <Download className="h-4 w-4" /> Download Manager
            </div>
            <h1 className="mt-1 text-2xl font-black tracking-tight text-white sm:text-3xl">
              Downloads & Episode Queue
            </h1>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={pauseAll}
              className="inline-flex h-9 items-center gap-1.5 rounded-xl border border-white/10 bg-[#0c0c0f] px-3.5 text-xs font-semibold text-white/80 hover:border-white/25"
            >
              <Pause className="h-3.5 w-3.5" /> Pause All
            </button>
            <button
              type="button"
              onClick={resumeAll}
              className="inline-flex h-9 items-center gap-1.5 rounded-xl bg-[#91b8b1] px-3.5 text-xs font-bold text-black hover:brightness-110"
            >
              <Play className="h-3.5 w-3.5 fill-current" /> Resume All
            </button>
            {stats.completed > 0 && (
              <button
                type="button"
                onClick={clearCompleted}
                className="inline-flex h-9 items-center gap-1.5 rounded-xl border border-white/10 bg-[#0c0c0f] px-3.5 text-xs font-semibold text-white/60 hover:text-rose-400"
              >
                <Trash2 className="h-3.5 w-3.5" /> Clear Completed
              </button>
            )}
          </div>
        </div>

        {/* Stats */}
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
          <div className="rounded-2xl border border-white/[0.08] bg-[#0c0c0f] p-4">
            <div className="text-xs text-white/45">Active Downloads</div>
            <div className="mt-1 text-2xl font-black text-[#91b8b1]">{stats.downloading}</div>
          </div>
          <div className="rounded-2xl border border-white/[0.08] bg-[#0c0c0f] p-4">
            <div className="text-xs text-white/45">In Queue</div>
            <div className="mt-1 text-2xl font-black text-white">{stats.queued}</div>
          </div>
          <div className="rounded-2xl border border-white/[0.08] bg-[#0c0c0f] p-4">
            <div className="text-xs text-white/45">Completed</div>
            <div className="mt-1 text-2xl font-black text-emerald-400">{stats.completed}</div>
          </div>
          <div className="rounded-2xl border border-white/[0.08] bg-[#0c0c0f] p-4">
            <div className="flex items-center gap-1.5 text-xs text-white/45">
              <HardDrive className="h-3.5 w-3.5" /> Total Downloaded
            </div>
            <div className="mt-1 text-2xl font-black text-white">{formatBytes(stats.totalBytes)}</div>
          </div>
        </div>

        {/* Tabs */}
        <div className="flex flex-wrap gap-2 border-b border-white/[0.08] pb-3">
          <button
            type="button"
            onClick={() => setActiveTab("queue")}
            className={cn(
              "inline-flex items-center gap-2 rounded-xl px-4 py-2 text-xs font-bold transition",
              activeTab === "queue"
                ? "bg-white text-black"
                : "border border-white/10 bg-[#0c0c0f] text-white/65 hover:text-white",
            )}
          >
            <Download className="h-3.5 w-3.5" /> Active & Queue ({activeItems.length})
          </button>
          <button
            type="button"
            onClick={() => setActiveTab("history")}
            className={cn(
              "inline-flex items-center gap-2 rounded-xl px-4 py-2 text-xs font-bold transition",
              activeTab === "history"
                ? "bg-white text-black"
                : "border border-white/10 bg-[#0c0c0f] text-white/65 hover:text-white",
            )}
          >
            <History className="h-3.5 w-3.5" /> Download History ({items.length})
          </button>
          <button
            type="button"
            onClick={() => setActiveTab("batch")}
            className={cn(
              "inline-flex items-center gap-2 rounded-xl px-4 py-2 text-xs font-bold transition",
              activeTab === "batch"
                ? "bg-[#91b8b1] text-black"
                : "border border-white/10 bg-[#0c0c0f] text-white/65 hover:text-white",
            )}
          >
            <Layers className="h-3.5 w-3.5" /> Batch / All Episodes
          </button>
        </div>

        {/* Active & Queue Tab */}
        {activeTab === "queue" && (
          <div className="space-y-3">
            {activeItems.length === 0 ? (
              <div className="rounded-2xl border border-white/[0.08] bg-[#0c0c0f] p-10 text-center">
                <Download className="mx-auto mb-3 h-8 w-8 text-white/30" />
                <p className="text-sm font-semibold text-white">No active downloads</p>
                <p className="mt-1 text-xs text-white/45">
                  Start a download from any episode or use the Batch Downloader tab to queue multiple episodes.
                </p>
                <button
                  type="button"
                  onClick={() => setActiveTab("batch")}
                  className="mt-4 rounded-xl bg-[#91b8b1] px-4 py-2 text-xs font-bold text-black"
                >
                  Open Batch Downloader
                </button>
              </div>
            ) : (
              activeItems.map((item) => renderDownloadRow(item, false))
            )}
          </div>
        )}

        {/* History Tab */}
        {activeTab === "history" && (
          <div className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="relative w-full sm:w-72">
                <Search className="absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-white/40" />
                <input
                  value={historySearch}
                  onChange={(e) => setHistorySearch(e.target.value)}
                  placeholder="Search downloaded anime..."
                  className="h-9 w-full rounded-xl border border-white/10 bg-[#0c0c0f] pl-9 pr-3 text-xs text-white placeholder:text-white/35 focus:border-white/25 focus:outline-none"
                />
              </div>

              <div className="flex gap-1.5">
                {(["all", "completed", "paused", "error"] as const).map((f) => (
                  <button
                    key={f}
                    type="button"
                    onClick={() => setHistoryFilter(f)}
                    className={cn(
                      "rounded-lg border px-3 py-1.5 text-xs font-semibold capitalize transition",
                      historyFilter === f
                        ? "border-white bg-white text-black"
                        : "border-white/10 bg-[#0c0c0f] text-white/60 hover:text-white",
                    )}
                  >
                    {f}
                  </button>
                ))}
              </div>
            </div>

            {historyItems.length === 0 ? (
              <div className="rounded-2xl border border-white/[0.08] bg-[#0c0c0f] p-10 text-center text-xs text-white/45">
                No download history matches your filter.
              </div>
            ) : (
              <div className="space-y-3">{historyItems.map((item) => renderDownloadRow(item, true))}</div>
            )}
          </div>
        )}

        {/* Batch / All Episodes Tab */}
        {activeTab === "batch" && (
          <div className="space-y-5">
            <div className="rounded-2xl border border-white/[0.08] bg-[#0c0c0f] p-5 space-y-4">
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-[1fr_140px_120px_110px_110px_auto]">
                <input
                  value={batchId}
                  onChange={(e) => setBatchId(e.target.value)}
                  placeholder="Enter AniList ID (e.g. 212888 or 21)"
                  className="h-10 rounded-xl border border-white/10 bg-black/50 px-3 text-xs text-white placeholder:text-white/35 focus:border-[#91b8b1] focus:outline-none"
                />
                <select
                  value={batchProvider}
                  onChange={(e) => setBatchProvider(e.target.value as AniVexaProvider)}
                  className="h-10 rounded-xl border border-white/10 bg-black/50 px-3 text-xs text-white"
                >
                  {ANIVEXA_PROVIDERS.map((p) => (
                    <option key={p} value={p} className="bg-[#0c0c0f]">
                      {p}
                    </option>
                  ))}
                </select>
                <select
                  value={batchMode}
                  onChange={(e) => setBatchMode(e.target.value as AniVexaMode)}
                  className="h-10 rounded-xl border border-white/10 bg-black/50 px-3 text-xs text-white"
                >
                  <option value="sub" className="bg-[#0c0c0f]">Sub</option>
                  <option value="dub" className="bg-[#0c0c0f]">Dub</option>
                </select>
                <select
                  value={batchQuality}
                  onChange={(e) => setBatchQuality(e.target.value)}
                  className="h-10 rounded-xl border border-white/10 bg-black/50 px-3 text-xs text-white"
                >
                  <option value="1080p" className="bg-[#0c0c0f]">1080p</option>
                  <option value="720p" className="bg-[#0c0c0f]">720p</option>
                  <option value="480p" className="bg-[#0c0c0f]">480p</option>
                  <option value="360p" className="bg-[#0c0c0f]">360p</option>
                </select>
                <select
                  value={batchFormat}
                  onChange={(e) => setBatchFormat(e.target.value as "MKV" | "MP4")}
                  className="h-10 rounded-xl border border-white/10 bg-black/50 px-3 text-xs text-white"
                >
                  <option value="MKV" className="bg-[#0c0c0f]">MKV</option>
                  <option value="MP4" className="bg-[#0c0c0f]">MP4</option>
                </select>
                <button
                  type="button"
                  disabled={loadingBatch}
                  onClick={() => loadBatchAnime(batchId)}
                  className="inline-flex h-10 items-center justify-center gap-2 rounded-xl bg-white px-5 text-xs font-bold text-black hover:bg-white/90 disabled:opacity-50"
                >
                  {loadingBatch && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                  Load Episodes
                </button>
              </div>
            </div>

            {batchEpisodes.length > 0 && (
              <div className="rounded-2xl border border-white/[0.08] bg-[#0c0c0f] p-5 space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div className="flex items-center gap-3">
                    {batchPoster && (
                      <img src={batchPoster} alt={batchTitle} className="h-12 w-9 rounded-lg object-cover" />
                    )}
                    <div>
                      <h2 className="text-base font-bold text-white">{batchTitle}</h2>
                      <p className="text-xs text-white/50">
                        {selectedBatchCount} of {batchEpisodes.length} episodes selected
                      </p>
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        const next: Record<number, boolean> = {};
                        batchEpisodes.forEach((e) => {
                          next[e.number] = true;
                        });
                        setSelectedEps(next);
                      }}
                      className="rounded-lg border border-white/10 bg-white/5 px-3 py-1.5 text-xs text-white/80 hover:bg-white/10"
                    >
                      Select All
                    </button>
                    <button
                      type="button"
                      onClick={() => setSelectedEps({})}
                      className="rounded-lg border border-white/10 bg-white/5 px-3 py-1.5 text-xs text-white/80 hover:bg-white/10"
                    >
                      Clear
                    </button>
                    <button
                      type="button"
                      onClick={() => handleStartBatch(false)}
                      className="inline-flex items-center gap-1.5 rounded-xl bg-[#91b8b1] px-4 py-2 text-xs font-bold text-black hover:brightness-110"
                    >
                      <Download className="h-3.5 w-3.5" /> Download Selected ({selectedBatchCount})
                    </button>
                    <button
                      type="button"
                      onClick={() => handleStartBatch(true)}
                      className="inline-flex items-center gap-1.5 rounded-xl bg-white px-4 py-2 text-xs font-bold text-black hover:bg-white/90"
                    >
                      Download All ({batchEpisodes.length})
                    </button>
                  </div>
                </div>

                <div className="grid max-h-[420px] gap-2 overflow-y-auto pr-1 sm:grid-cols-2 lg:grid-cols-3">
                  {batchEpisodes.map((ep) => {
                    const checked = Boolean(selectedEps[ep.number]);
                    return (
                      <button
                        key={`${ep.id}-${ep.number}`}
                        type="button"
                        onClick={() =>
                          setSelectedEps((prev) => ({ ...prev, [ep.number]: !prev[ep.number] }))
                        }
                        className={cn(
                          "flex items-center gap-3 rounded-xl border p-2.5 text-left transition",
                          checked
                            ? "border-[#91b8b1]/60 bg-[#91b8b1]/10"
                            : "border-white/[0.06] bg-black/30 hover:border-white/20",
                        )}
                      >
                        <span
                          className={cn(
                            "flex h-4 w-4 shrink-0 items-center justify-center rounded border",
                            checked
                              ? "border-[#91b8b1] bg-[#91b8b1] text-black"
                              : "border-white/25",
                          )}
                        >
                          {checked && <Check className="h-3 w-3 stroke-[3]" />}
                        </span>
                        <div className="min-w-0 flex-1">
                          <p className="truncate text-xs font-semibold text-white">
                            Ep {ep.number}: {ep.title}
                          </p>
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}

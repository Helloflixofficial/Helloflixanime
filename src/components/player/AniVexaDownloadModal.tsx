import { useEffect, useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import {
  Check,
  Copy,
  Download,
  ExternalLink,
  Layers,
  Loader2,
  Minus,
  Pause,
  Play,
  Share2,
  X,
  Zap,
} from "lucide-react";
import { cn } from "@/lib/utils";
import type {
  AniVexaMode,
  AniVexaProvider,
  AniVexaServer,
  AniVexaSubtitle,
} from "@/services/anivexaApi";
import { useDownloadManager } from "@/contexts/DownloadManagerContext";
import { useToast } from "@/hooks/use-toast";

interface AniVexaDownloadModalProps {
  open: boolean;
  onClose: () => void;
  anilistId: string;
  provider: AniVexaProvider;
  animeTitle: string;
  episodeNumber: number;
  episodeTitle?: string;
  episodeId?: string;
  thumbnail?: string;
  mode: AniVexaMode;
  onModeChange: (mode: AniVexaMode) => void;
  servers: AniVexaServer[];
  selectedServerIndex: number;
  onSelectServer: (index: number) => void;
  subtitles?: AniVexaSubtitle[];
}

export default function AniVexaDownloadModal({
  open,
  onClose,
  anilistId,
  provider,
  animeTitle,
  episodeNumber,
  episodeTitle,
  episodeId,
  thumbnail,
  mode,
  onModeChange,
  servers,
  selectedServerIndex,
  onSelectServer,
  subtitles = [],
}: AniVexaDownloadModalProps) {
  const navigate = useNavigate();
  const { toast } = useToast();
  const {
    items,
    enqueueDownload,
    pauseDownload,
    resumeDownload,
    cancelDownload,
    setWidgetVisible,
  } = useDownloadManager();

  const [tab, setTab] = useState<"mux" | "direct" | "torrents">("mux");
  const [quality, setQuality] = useState("1080p");
  const [outputFormat, setOutputFormat] = useState<"MP4" | "MKV">("MKV");
  const [selectedSubs, setSelectedSubs] = useState<Record<number, boolean>>({});
  const [defaultSub, setDefaultSub] = useState<number>(0);
  const [currentDownloadId, setCurrentDownloadId] = useState<string | null>(null);

  useEffect(() => {
    if (subtitles.length > 0) {
      const defIdx = Math.max(0, subtitles.findIndex((s) => s.default));
      setDefaultSub(defIdx);
      setSelectedSubs({ [defIdx]: true });
      setOutputFormat("MKV");
    } else {
      setSelectedSubs({});
      setOutputFormat("MP4");
    }
  }, [subtitles]);

  const activeServer = servers[selectedServerIndex] || servers[0];
  const selectedSubCount = Object.values(selectedSubs).filter(Boolean).length;

  const qualityOptions = useMemo(() => {
    const found = new Set<string>();
    servers.forEach((s) => {
      if (s.quality) found.add(s.quality);
    });
    if (found.size === 0) return ["1080p", "720p", "480p", "360p"];
    return Array.from(found);
  }, [servers]);

  useEffect(() => {
    if (activeServer?.quality) setQuality(activeServer.quality);
  }, [activeServer?.quality]);

  const activeItem = useMemo(() => {
    if (currentDownloadId) {
      const match = items.find((i) => i.id === currentDownloadId);
      if (match) return match;
    }
    return items.find(
      (i) =>
        i.anilistId === anilistId &&
        i.episodeNumber === episodeNumber &&
        (i.status === "downloading" || i.status === "queued" || i.status === "paused"),
    );
  }, [anilistId, currentDownloadId, episodeNumber, items]);

  const isDownloading = activeItem?.status === "downloading" || activeItem?.status === "queued";
  const isPaused = activeItem?.status === "paused";

  if (!open) return null;

  const toggleSub = (idx: number) => {
    setSelectedSubs((prev) => {
      const next = { ...prev, [idx]: !prev[idx] };
      const count = Object.values(next).filter(Boolean).length;
      if (count === 0) setOutputFormat("MP4");
      else if (outputFormat === "MP4") setOutputFormat("MKV");
      return next;
    });
  };

  const selectAllSubs = () => {
    const next: Record<number, boolean> = {};
    subtitles.forEach((_, idx) => {
      next[idx] = true;
    });
    setSelectedSubs(next);
    if (subtitles.length > 0) setOutputFormat("MKV");
  };

  const deselectAllSubs = () => {
    setSelectedSubs({});
    setOutputFormat("MP4");
  };

  const handleMinimize = () => {
    setWidgetVisible(true);
    onClose();
  };

  const handleStartDownload = () => {
    if (!activeServer) return;
    if (!activeServer.url && activeServer.embed) {
      window.open(activeServer.embed, "_blank", "noreferrer");
      toast({
        title: "Opened embed source",
        description: "Switch to a direct MP4/HLS server to download the video file directly.",
      });
      return;
    }

    const chosenSubs = subtitles.filter((_, idx) => Boolean(selectedSubs[idx]));
    const id = enqueueDownload({
      anilistId,
      animeTitle,
      episodeNumber,
      episodeTitle,
      thumbnail,
      provider,
      mode,
      quality,
      outputFormat,
      streamUrl: activeServer.url,
      serverName: activeServer.name,
      subtitles: chosenSubs,
      episodeId,
    });
    setCurrentDownloadId(id);
  };

  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/75 p-0 backdrop-blur-sm sm:items-center sm:p-4">
      <div className="max-h-[92vh] w-full max-w-2xl overflow-y-auto rounded-t-2xl border border-border/60 bg-card text-foreground shadow-2xl sm:rounded-2xl">
        {/* Header */}
        <div className="flex items-center justify-between gap-3 px-5 py-4">
          <div className="flex min-w-0 items-center gap-3">
            {thumbnail && (
              <img
                src={thumbnail}
                alt={animeTitle}
                className="h-12 w-10 shrink-0 rounded-lg border border-white/10 object-cover"
              />
            )}
            <div className="min-w-0">
              <div className="flex items-center gap-2">
                <span className="inline-block rounded-full bg-[#91b8b1]/15 px-2.5 py-0.5 text-[10px] font-bold uppercase tracking-wider text-[#91b8b1]">
                  EPISODE {episodeNumber}
                </span>
                {activeItem && (isDownloading || isPaused) && (
                  <span
                    className={cn(
                      "inline-block rounded-full px-2.5 py-0.5 text-[10px] font-bold",
                      isPaused ? "bg-amber-500/20 text-amber-300" : "bg-emerald-500/20 text-emerald-300",
                    )}
                  >
                    {isPaused ? `Paused ${activeItem.progress}%` : `Muxing ${activeItem.progress}%`}
                  </span>
                )}
              </div>
              <h2 className="mt-1 truncate text-base font-black uppercase tracking-tight text-white">
                {animeTitle}
              </h2>
            </div>
          </div>

          <div className="flex shrink-0 items-center gap-2">
            <button
              type="button"
              onClick={() => {
                onClose();
                navigate(`/downloads?id=${encodeURIComponent(anilistId)}`);
              }}
              className="hidden sm:inline-flex h-8 items-center gap-1.5 rounded-full border border-white/10 bg-white/5 px-3 text-[11px] font-semibold text-white/80 hover:bg-white/10 hover:text-white"
            >
              <Layers className="h-3.5 w-3.5 text-[#91b8b1]" /> All Episodes
            </button>
            <button
              type="button"
              aria-label="Minimize"
              onClick={handleMinimize}
              className="flex h-8 w-8 items-center justify-center rounded-full border border-white/10 bg-white/5 text-white/70 hover:bg-white/10 hover:text-white"
            >
              <Minus className="h-4 w-4" />
            </button>
            <button
              type="button"
              aria-label="Close"
              onClick={onClose}
              className="flex h-8 w-8 items-center justify-center rounded-full border border-white/10 bg-white/5 text-white/70 hover:bg-white/10 hover:text-white"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>

        {/* Tabs */}
        <div className="flex items-center gap-4 overflow-x-auto border-b border-border/50 px-4 text-xs font-semibold sm:gap-6 sm:px-5">
          <button
            type="button"
            onClick={() => setTab("mux")}
            className={cn(
              "flex items-center gap-2 border-b-2 pb-3 transition",
              tab === "mux"
                ? "border-[#91b8b1] text-white"
                : "border-transparent text-white/50 hover:text-white/80",
            )}
          >
            <Download className="h-3.5 w-3.5" />
            Browser Mux
            <span className="rounded bg-white/10 px-1.5 py-0.5 text-[10px] text-white/70">MKV/MP4</span>
          </button>
          <button
            type="button"
            onClick={() => setTab("direct")}
            className={cn(
              "flex items-center gap-2 border-b-2 pb-3 transition",
              tab === "direct"
                ? "border-[#91b8b1] text-white"
                : "border-transparent text-white/50 hover:text-white/80",
            )}
          >
            <Zap className="h-3.5 w-3.5" />
            Direct
            <span className="rounded bg-white/10 px-1.5 py-0.5 text-[10px] text-white/70">MKV/MP4</span>
          </button>
          <button
            type="button"
            onClick={() => setTab("torrents")}
            className={cn(
              "flex items-center gap-2 border-b-2 pb-3 transition",
              tab === "torrents"
                ? "border-[#91b8b1] text-white"
                : "border-transparent text-white/50 hover:text-white/80",
            )}
          >
            <Share2 className="h-3.5 w-3.5" />
            Torrents
            <span className="rounded bg-white/10 px-1.5 py-0.5 text-[10px] text-white/70">P2P</span>
          </button>
        </div>

        <div className="space-y-4 p-5">
          {tab === "mux" && (
            <>
              <div className="grid gap-3 sm:grid-cols-2">
                <div>
                  <label className="mb-1.5 block text-xs text-white/60">Audio</label>
                  <select
                    value={mode}
                    onChange={(e) => onModeChange(e.target.value as AniVexaMode)}
                    className="h-10 w-full rounded-xl border border-white/10 bg-[#181a1d] px-3 text-xs font-medium text-white focus:border-[#91b8b1] focus:outline-none"
                  >
                    <option value="sub">Japanese (Sub)</option>
                    <option value="dub">English (Dub)</option>
                  </select>
                </div>

                <div>
                  <label className="mb-1.5 block text-xs text-white/60">Server</label>
                  <select
                    value={selectedServerIndex}
                    onChange={(e) => onSelectServer(Number(e.target.value))}
                    className="h-10 w-full rounded-xl border border-white/10 bg-[#181a1d] px-3 text-xs font-medium text-white focus:border-[#91b8b1] focus:outline-none"
                  >
                    {servers.length === 0 ? (
                      <option value={0}>No servers available</option>
                    ) : (
                      servers.map((srv, idx) => (
                        <option key={`${srv.name}-${idx}`} value={idx}>
                          {srv.name}
                          {srv.type ? ` (${srv.type.toUpperCase()})` : ""}
                        </option>
                      ))
                    )}
                  </select>
                </div>

                <div>
                  <label className="mb-1.5 block text-xs text-white/60">Video quality</label>
                  <select
                    value={quality}
                    onChange={(e) => setQuality(e.target.value)}
                    className="h-10 w-full rounded-xl border border-white/10 bg-[#181a1d] px-3 text-xs font-medium text-white focus:border-[#91b8b1] focus:outline-none"
                  >
                    {qualityOptions.map((q) => (
                      <option key={q} value={q}>
                        {q}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <div className="mb-1.5 flex items-center justify-between text-xs">
                    <span className="text-white/60">Output format</span>
                    <span className="text-[11px] font-semibold text-amber-400">MKV for soft subs</span>
                  </div>
                  <div className="grid h-10 grid-cols-2 rounded-xl border border-white/10 bg-[#181a1d] p-1">
                    {(["MP4", "MKV"] as const).map((fmt) => (
                      <button
                        key={fmt}
                        type="button"
                        onClick={() => setOutputFormat(fmt)}
                        className={cn(
                          "rounded-lg text-xs font-bold transition",
                          outputFormat === fmt ? "bg-[#91b8b1] text-black" : "text-white/60 hover:text-white",
                        )}
                      >
                        {fmt}
                      </button>
                    ))}
                  </div>
                </div>
              </div>

              {/* Soft Subtitles */}
              <div className="space-y-3 rounded-xl border border-white/10 bg-[#15171a] p-3.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <span className="rounded bg-sky-500/20 px-1.5 py-0.5 text-[10px] font-bold text-sky-400">
                      SSUB
                    </span>
                    <span className="text-xs font-semibold text-white">
                      Soft Subtitles ({selectedSubCount}/{subtitles.length})
                    </span>
                  </div>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={selectAllSubs}
                      className="rounded-lg border border-white/10 bg-white/5 px-2.5 py-1 text-[11px] font-medium text-white/80 hover:bg-white/10"
                    >
                      Select All
                    </button>
                    <button
                      type="button"
                      onClick={deselectAllSubs}
                      className="rounded-lg border border-white/10 bg-white/5 px-2.5 py-1 text-[11px] font-medium text-white/80 hover:bg-white/10"
                    >
                      Deselect All
                    </button>
                  </div>
                </div>

                {subtitles.length === 0 ? (
                  <p className="py-2 text-xs text-white/45">
                    No separate soft subtitle tracks were returned by this server (subtitles may be hardcoded in the video).
                  </p>
                ) : (
                  <div className="max-h-36 space-y-2 overflow-y-auto pr-1">
                    {subtitles.map((sub, idx) => {
                      const checked = Boolean(selectedSubs[idx]);
                      const isDefault = defaultSub === idx;
                      return (
                        <div
                          key={`${sub.url}-${idx}`}
                          className={cn(
                            "flex items-center justify-between gap-2 rounded-xl border px-3 py-2 text-xs transition",
                            checked ? "border-[#91b8b1]/50 bg-[#91b8b1]/10" : "border-white/[0.06] bg-black/25",
                          )}
                        >
                          <button
                            type="button"
                            onClick={() => toggleSub(idx)}
                            className="flex min-w-0 flex-1 items-center gap-2.5 text-left"
                          >
                            <span
                              className={cn(
                                "flex h-4 w-4 shrink-0 items-center justify-center rounded border",
                                checked ? "border-[#91b8b1] bg-[#91b8b1] text-black" : "border-white/25",
                              )}
                            >
                              {checked && <Check className="h-3 w-3 stroke-[3]" />}
                            </span>
                            <span className="truncate font-medium text-white">{sub.label}</span>
                            {sub.srclang && (
                              <span className="rounded bg-white/10 px-1.5 py-0.5 text-[10px] uppercase text-white/60">
                                {sub.srclang}
                              </span>
                            )}
                          </button>
                          <button
                            type="button"
                            onClick={() => setDefaultSub(idx)}
                            className={cn(
                              "rounded-md border px-2 py-0.5 text-[10px] font-semibold transition",
                              isDefault
                                ? "border-amber-500/40 bg-amber-500/20 text-amber-300"
                                : "border-white/10 bg-white/5 text-white/60 hover:text-white",
                            )}
                          >
                            {isDefault ? "Default" : "Set Default"}
                          </button>
                        </div>
                      );
                    })}
                  </div>
                )}

                <p className="text-[11px] leading-relaxed text-white/45">
                  Selected subtitles will be downloaded alongside your video. Deselect all to export MP4.
                </p>
              </div>

              {/* Active Progress Card */}
              {activeItem && (isDownloading || isPaused) && (
                <div className="space-y-2.5 rounded-xl border border-white/10 bg-[#15171a] p-3.5">
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-medium text-white/85">{activeItem.statusText}</span>
                    <span className="font-semibold text-white/70">{activeItem.progress}%</span>
                  </div>
                  <div className="h-1.5 w-full overflow-hidden rounded-full bg-white/10">
                    <div
                      className={cn(
                        "h-full transition-all duration-200",
                        isPaused ? "bg-amber-400" : "bg-[#91b8b1]",
                      )}
                      style={{ width: `${activeItem.progress}%` }}
                    />
                  </div>
                  <div className="flex items-center justify-between text-[11px]">
                    <span className="text-white/45">Processing streams in background</span>
                    <div className="flex items-center gap-3">
                      {isDownloading ? (
                        <button
                          type="button"
                          onClick={() => pauseDownload(activeItem.id)}
                          className="inline-flex items-center gap-1 font-semibold text-amber-300 hover:text-amber-200"
                        >
                          <Pause className="h-3 w-3" /> Pause
                        </button>
                      ) : (
                        <button
                          type="button"
                          onClick={() => resumeDownload(activeItem.id)}
                          className="inline-flex items-center gap-1 font-semibold text-[#91b8b1] hover:underline"
                        >
                          <Play className="h-3 w-3 fill-current" /> Resume
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={handleMinimize}
                        className="font-semibold text-white/70 hover:text-white"
                      >
                        Minimize
                      </button>
                      <button
                        type="button"
                        onClick={() => cancelDownload(activeItem.id)}
                        className="font-semibold text-rose-400 hover:text-rose-300"
                      >
                        Cancel
                      </button>
                    </div>
                  </div>
                </div>
              )}

              {/* Bottom Action Buttons */}
              <div className="flex flex-wrap items-center gap-2.5">
                <button
                  type="button"
                  disabled={isDownloading || !activeServer}
                  onClick={handleStartDownload}
                  className="inline-flex h-10 items-center gap-2 rounded-xl bg-[#91b8b1] px-5 text-xs font-bold text-black transition hover:brightness-110 disabled:opacity-60"
                >
                  {isDownloading ? <Loader2 className="h-4 w-4 animate-spin" /> : <Download className="h-4 w-4" />}
                  {isDownloading ? `Downloading ${outputFormat}...` : `Download ${outputFormat}`}
                </button>
                {(isDownloading || isPaused) && (
                  <button
                    type="button"
                    onClick={handleMinimize}
                    className="inline-flex h-10 items-center gap-1.5 rounded-xl border border-white/10 bg-white/5 px-4 text-xs font-semibold text-white/80 hover:bg-white/10"
                  >
                    <Minus className="h-3.5 w-3.5" /> Minimize while downloading
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => {
                    onClose();
                    navigate("/downloads");
                  }}
                  className="ml-auto inline-flex h-10 items-center gap-1.5 rounded-xl border border-white/10 bg-white/5 px-4 text-xs font-semibold text-white/80 hover:bg-white/10"
                >
                  Open Download Manager
                </button>
              </div>
            </>
          )}

          {tab === "direct" && (
            <div className="space-y-3">
              <p className="text-xs text-white/60">
                Direct stream links from the active server ({activeServer?.name || "None"}):
              </p>
              {activeServer ? (
                <div className="space-y-2 rounded-xl border border-white/10 bg-[#15171a] p-3">
                  <div className="flex items-center justify-between gap-2 text-xs">
                    <span className="truncate font-mono text-white/80">
                      {activeServer.url || activeServer.embed}
                    </span>
                    <button
                      type="button"
                      onClick={() => {
                        navigator.clipboard?.writeText(activeServer.url || activeServer.embed || "");
                        toast({ title: "Stream URL copied" });
                      }}
                      className="inline-flex shrink-0 items-center gap-1 rounded-lg border border-white/10 bg-white/5 px-2.5 py-1 text-[11px] text-white hover:bg-white/10"
                    >
                      <Copy className="h-3 w-3" /> Copy
                    </button>
                  </div>
                  <div className="flex gap-2 pt-1">
                    <button
                      type="button"
                      disabled={isDownloading}
                      onClick={handleStartDownload}
                      className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-[#91b8b1] px-4 text-xs font-bold text-black hover:brightness-110"
                    >
                      <Download className="h-3.5 w-3.5" /> Download Direct
                    </button>
                    <a
                      href={activeServer.url || activeServer.embed}
                      target="_blank"
                      rel="noreferrer"
                      className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-white/10 bg-white/5 px-4 text-xs font-semibold text-white hover:bg-white/10"
                    >
                      <ExternalLink className="h-3.5 w-3.5" /> Open in New Tab
                    </a>
                  </div>
                </div>
              ) : (
                <p className="text-xs text-white/45">No direct stream URL available.</p>
              )}
            </div>
          )}

          {tab === "torrents" && (
            <div className="space-y-3 rounded-xl border border-white/10 bg-[#15171a] p-4">
              <p className="text-xs text-white/65">
                Search P2P torrents for <strong className="text-white">{animeTitle}</strong> Episode {episodeNumber}:
              </p>
              <a
                href={`https://nyaa.si/?f=0&c=1_2&q=${encodeURIComponent(`${animeTitle} ${String(episodeNumber).padStart(2, "0")}`)}`}
                target="_blank"
                rel="noreferrer"
                className="inline-flex h-9 items-center gap-2 rounded-lg bg-[#91b8b1] px-4 text-xs font-bold text-black hover:brightness-110"
              >
                <ExternalLink className="h-3.5 w-3.5" /> Search on Nyaa.si
              </a>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

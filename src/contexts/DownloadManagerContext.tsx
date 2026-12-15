import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
  type ReactNode,
} from "react";
import {
  resolveAniVexaPlayback,
  type AniVexaMode,
  type AniVexaProvider,
  type AniVexaSubtitle,
} from "@/services/anivexaApi";
import { useToast } from "@/hooks/use-toast";

export type DownloadStatus = "queued" | "downloading" | "paused" | "completed" | "error";

export interface DownloadItem {
  id: string;
  anilistId: string;
  animeTitle: string;
  episodeNumber: number;
  episodeTitle?: string;
  thumbnail?: string;
  provider: AniVexaProvider;
  mode: AniVexaMode;
  quality: string;
  outputFormat: "MP4" | "MKV";
  streamUrl?: string;
  serverName?: string;
  subtitles?: AniVexaSubtitle[];
  status: DownloadStatus;
  progress: number;
  downloadedBytes: number;
  totalBytes?: number;
  speedBps: number;
  segmentsDone?: number;
  segmentsTotal?: number;
  statusText: string;
  error?: string;
  filename?: string;
  createdAt: number;
  completedAt?: number;
}

export interface EnqueueDownloadInput {
  anilistId: string;
  animeTitle: string;
  episodeNumber: number;
  episodeTitle?: string;
  thumbnail?: string;
  provider: AniVexaProvider;
  mode: AniVexaMode;
  quality: string;
  outputFormat: "MP4" | "MKV";
  streamUrl?: string;
  serverName?: string;
  subtitles?: AniVexaSubtitle[];
  episodeId?: string;
}

interface HlsResumeState {
  segmentUrls: string[];
  buffers: Uint8Array[];
  nextIndex: number;
  bytesSoFar: number;
}

interface DownloadManagerContextValue {
  items: DownloadItem[];
  widgetVisible: boolean;
  setWidgetVisible: (visible: boolean) => void;
  enqueueDownload: (input: EnqueueDownloadInput) => string;
  enqueueBatch: (inputs: EnqueueDownloadInput[]) => void;
  pauseDownload: (id: string) => void;
  resumeDownload: (id: string) => void;
  cancelDownload: (id: string) => void;
  retryDownload: (id: string) => void;
  removeDownload: (id: string) => void;
  clearCompleted: () => void;
  pauseAll: () => void;
  resumeAll: () => void;
  saveCompletedFile: (id: string) => void;
}

const STORAGE_KEY = "anivexa_downloads_v1";
const MAX_CONCURRENT = 2;

const DownloadManagerContext = createContext<DownloadManagerContextValue | null>(null);

const resolveUrl = (base: string, relative: string) => {
  try {
    return new URL(relative, base).toString();
  } catch {
    return relative;
  }
};

const unwrapProxyTarget = (maybeProxied: string) => {
  try {
    const parsed = new URL(maybeProxied, window.location.origin);
    const target = parsed.searchParams.get("url");
    return target
      ? { isProxied: true, origin: parsed.origin, target, params: parsed.searchParams }
      : null;
  } catch {
    return null;
  }
};

const rewrapProxyUrl = (templateUrl: string, newTarget: string) => {
  const unwrapped = unwrapProxyTarget(templateUrl);
  if (!unwrapped) return newTarget;
  const next = new URL(`${unwrapped.origin}/proxy`);
  unwrapped.params.forEach((value, key) => {
    next.searchParams.set(key, key === "url" ? newTarget : value);
  });
  return next.toString();
};

const sanitizeFileName = (name: string) =>
  name.replace(/[<>:"/\\|?*]+/g, "").replace(/\s+/g, " ").trim();

const triggerBlobDownload = (blob: Blob, filename: string) => {
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 5000);
};

const loadStoredItems = (): DownloadItem[] => {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as DownloadItem[];
    if (!Array.isArray(parsed)) return [];
    // Any item that was mid-flight before page reload becomes paused
    return parsed.map((item) =>
      item.status === "downloading" || item.status === "queued"
        ? { ...item, status: "paused", speedBps: 0, statusText: "Paused (reload)" }
        : item,
    );
  } catch {
    return [];
  }
};

export function DownloadManagerProvider({ children }: { children: ReactNode }) {
  const { toast } = useToast();
  const [items, setItems] = useState<DownloadItem[]>(loadStoredItems);
  const [widgetVisible, setWidgetVisible] = useState(false);

  const itemsRef = useRef<DownloadItem[]>(items);
  itemsRef.current = items;

  const controllersRef = useRef<Map<string, AbortController>>(new Map());
  const hlsResumeRef = useRef<Map<string, HlsResumeState>>(new Map());
  const completedBlobsRef = useRef<Map<string, { blob: Blob; filename: string }>>(new Map());
  const episodeIdMapRef = useRef<Map<string, string>>(new Map());

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(items.slice(0, 100)));
    } catch {
      // Ignore storage quota errors
    }
  }, [items]);

  const updateItem = useCallback((id: string, patch: Partial<DownloadItem>) => {
    setItems((prev) => prev.map((item) => (item.id === id ? { ...item, ...patch } : item)));
  }, []);

  const runDownload = useCallback(
    async (item: DownloadItem) => {
      const controller = new AbortController();
      controllersRef.current.set(item.id, controller);

      const baseName = `${sanitizeFileName(item.animeTitle)} - Episode ${item.episodeNumber} [${item.mode.toUpperCase()}]`;
      const ext = item.outputFormat === "MKV" ? "mkv" : "mp4";

      updateItem(item.id, {
        status: "downloading",
        error: undefined,
        speedBps: 0,
        statusText: "Preparing stream...",
      });

      try {
        let sourceUrl = item.streamUrl;
        let resolvedSubtitles = item.subtitles;
        let serverName = item.serverName;

        // If queued via batch without pre-resolved streamUrl, resolve it now
        if (!sourceUrl) {
          updateItem(item.id, { statusText: `Resolving ${item.provider} stream...` });
          const epId = episodeIdMapRef.current.get(item.id);
          const playback = await resolveAniVexaPlayback({
            provider: item.provider,
            anilistId: item.anilistId,
            mode: item.mode,
            episode: item.episodeNumber,
            episodeId: epId,
          });
          const mediaServer = playback.servers.find((s) => Boolean(s.url)) || playback.servers[0];
          if (!mediaServer?.url) {
            throw new Error("Only embed sources returned; switch provider for direct download.");
          }
          sourceUrl = mediaServer.url;
          serverName = mediaServer.name;
          resolvedSubtitles = mediaServer.subtitles || playback.subtitles;
          updateItem(item.id, { streamUrl: sourceUrl, serverName, subtitles: resolvedSubtitles });
        }

        const targetInfo = unwrapProxyTarget(sourceUrl);
        const rawTarget = targetInfo?.target || sourceUrl;
        const isHls = /\.m3u8(?:$|[?#])/i.test(rawTarget);

        if (!isHls) {
          updateItem(item.id, { statusText: "Downloading video..." });
          const res = await fetch(sourceUrl, { signal: controller.signal });
          if (!res.ok) throw new Error(`HTTP ${res.status}`);

          const contentLength = Number(res.headers.get("content-length") || 0);
          const finalName = `${baseName}.${ext}`;

          let blob: Blob;
          if (!res.body || !contentLength) {
            blob = await res.blob();
          } else {
            const reader = res.body.getReader();
            const chunks: Uint8Array[] = [];
            let received = 0;
            let lastTick = performance.now();
            let lastBytes = 0;

            while (true) {
              const { done, value } = await reader.read();
              if (done) break;
              if (value) {
                chunks.push(value);
                received += value.length;
                const now = performance.now();
                const dt = (now - lastTick) / 1000;
                const speed = dt >= 0.4 ? (received - lastBytes) / dt : undefined;
                if (dt >= 0.4) {
                  lastTick = now;
                  lastBytes = received;
                }
                updateItem(item.id, {
                  downloadedBytes: received,
                  totalBytes: contentLength,
                  progress: Math.min(99, Math.round((received / contentLength) * 100)),
                  ...(speed !== undefined ? { speedBps: speed } : {}),
                  statusText: "Downloading video...",
                });
              }
            }
            blob = new Blob(chunks as BlobPart[], { type: "video/mp4" });
          }

          completedBlobsRef.current.set(item.id, { blob, filename: finalName });
          triggerBlobDownload(blob, finalName);
          updateItem(item.id, {
            status: "completed",
            progress: 100,
            speedBps: 0,
            downloadedBytes: blob.size,
            totalBytes: blob.size,
            filename: finalName,
            completedAt: Date.now(),
            statusText: "Completed",
          });
        } else {
          // HLS download with pause/resume segment support
          let resumeState = hlsResumeRef.current.get(item.id);
          if (!resumeState) {
            updateItem(item.id, { statusText: "Reading HLS playlist..." });
            let playlistUrl = sourceUrl;
            let playlistText = await fetch(playlistUrl, { signal: controller.signal }).then((r) => {
              if (!r.ok) throw new Error(`Playlist HTTP ${r.status}`);
              return r.text();
            });

            if (playlistText.includes("#EXT-X-STREAM-INF")) {
              const lines = playlistText.split(/\r?\n/).map((l) => l.trim());
              const variants: Array<{ bandwidth: number; res: string; url: string }> = [];
              for (let i = 0; i < lines.length; i++) {
                if (lines[i].startsWith("#EXT-X-STREAM-INF")) {
                  const bw = Number(lines[i].match(/BANDWIDTH=(\d+)/)?.[1] || 0);
                  const res = lines[i].match(/RESOLUTION=\d+x(\d+)/)?.[1] || "";
                  const nextLine = lines[i + 1];
                  if (nextLine && !nextLine.startsWith("#")) {
                    const rawMaster = unwrapProxyTarget(playlistUrl)?.target || playlistUrl;
                    const resolved = resolveUrl(rawMaster, nextLine);
                    variants.push({
                      bandwidth: bw,
                      res: `${res}p`,
                      url: rewrapProxyUrl(playlistUrl, resolved),
                    });
                  }
                }
              }
              if (variants.length > 0) {
                const matched =
                  variants.find((v) => v.res === item.quality) ||
                  variants.sort((a, b) => b.bandwidth - a.bandwidth)[0];
                playlistUrl = matched.url;
                playlistText = await fetch(playlistUrl, { signal: controller.signal }).then((r) => r.text());
              }
            }

            const rawMediaBase = unwrapProxyTarget(playlistUrl)?.target || playlistUrl;
            const segmentUrls = playlistText
              .split(/\r?\n/)
              .map((l) => l.trim())
              .filter((l) => l && !l.startsWith("#"))
              .map((seg) => rewrapProxyUrl(playlistUrl, resolveUrl(rawMediaBase, seg)));

            if (segmentUrls.length === 0) {
              throw new Error("No video segments found in HLS playlist.");
            }

            resumeState = {
              segmentUrls,
              buffers: [],
              nextIndex: 0,
              bytesSoFar: 0,
            };
            hlsResumeRef.current.set(item.id, resumeState);
          }

          const totalSegs = resumeState.segmentUrls.length;
          let lastTick = performance.now();
          let bytesSinceTick = 0;

          for (let i = resumeState.nextIndex; i < totalSegs; i++) {
            if (controller.signal.aborted) {
              throw new DOMException("Aborted", "AbortError");
            }
            const segRes = await fetch(resumeState.segmentUrls[i], { signal: controller.signal });
            if (!segRes.ok) throw new Error(`Segment ${i + 1} failed`);
            const buf = new Uint8Array(await segRes.arrayBuffer());

            resumeState.buffers.push(buf);
            resumeState.nextIndex = i + 1;
            resumeState.bytesSoFar += buf.byteLength;
            bytesSinceTick += buf.byteLength;

            const now = performance.now();
            const dt = (now - lastTick) / 1000;
            const speed = dt >= 0.35 ? bytesSinceTick / dt : undefined;
            if (dt >= 0.35) {
              lastTick = now;
              bytesSinceTick = 0;
            }

            const pct = Math.round(((i + 1) / totalSegs) * 100);
            updateItem(item.id, {
              progress: pct,
              downloadedBytes: resumeState.bytesSoFar,
              segmentsDone: i + 1,
              segmentsTotal: totalSegs,
              ...(speed !== undefined ? { speedBps: speed } : {}),
              statusText: `Muxing segment ${i + 1}/${totalSegs}...`,
            });
          }

          const finalName = `${baseName}.ts`;
          const blob = new Blob(resumeState.buffers as BlobPart[], { type: "video/mp2t" });
          hlsResumeRef.current.delete(item.id);
          completedBlobsRef.current.set(item.id, { blob, filename: finalName });
          triggerBlobDownload(blob, finalName);

          updateItem(item.id, {
            status: "completed",
            progress: 100,
            speedBps: 0,
            downloadedBytes: blob.size,
            totalBytes: blob.size,
            filename: finalName,
            completedAt: Date.now(),
            statusText: "Completed",
          });
        }

        // Download any attached subtitles
        if (resolvedSubtitles && resolvedSubtitles.length > 0) {
          for (let sIdx = 0; sIdx < resolvedSubtitles.length; sIdx++) {
            const sub = resolvedSubtitles[sIdx];
            try {
              const sRes = await fetch(sub.url);
              if (sRes.ok) {
                const sBlob = await sRes.blob();
                const sExt = sub.format || "vtt";
                triggerBlobDownload(sBlob, `${baseName} (${sub.srclang || sIdx + 1}).${sExt}`);
              }
            } catch {
              // Ignore individual subtitle download error
            }
          }
        }

        toast({ title: "Download complete", description: `${baseName} saved.` });
      } catch (err) {
        if ((err as { name?: string })?.name === "AbortError") {
          return;
        }
        const message = err instanceof Error ? err.message : "Download failed";
        updateItem(item.id, {
          status: "error",
          speedBps: 0,
          error: message,
          statusText: message,
        });
      } finally {
        controllersRef.current.delete(item.id);
      }
    },
    [toast, updateItem],
  );

  // Queue scheduler: automatically start queued items up to MAX_CONCURRENT
  useEffect(() => {
    const activeCount = items.filter((i) => i.status === "downloading").length;
    if (activeCount >= MAX_CONCURRENT) return;

    const queued = items.filter((i) => i.status === "queued");
    if (queued.length === 0) return;

    const slots = MAX_CONCURRENT - activeCount;
    queued.slice(0, slots).forEach((nextItem) => {
      if (!controllersRef.current.has(nextItem.id)) {
        void runDownload(nextItem);
      }
    });
  }, [items, runDownload]);

  const enqueueDownload = useCallback((input: EnqueueDownloadInput) => {
    const id = `${input.anilistId}-${input.episodeNumber}-${input.provider}-${input.mode}-${Date.now()}`;
    if (input.episodeId) {
      episodeIdMapRef.current.set(id, input.episodeId);
    }
    const newItem: DownloadItem = {
      id,
      anilistId: input.anilistId,
      animeTitle: input.animeTitle,
      episodeNumber: input.episodeNumber,
      episodeTitle: input.episodeTitle,
      thumbnail: input.thumbnail,
      provider: input.provider,
      mode: input.mode,
      quality: input.quality,
      outputFormat: input.outputFormat,
      streamUrl: input.streamUrl,
      serverName: input.serverName,
      subtitles: input.subtitles,
      status: "queued",
      progress: 0,
      downloadedBytes: 0,
      speedBps: 0,
      statusText: "Queued...",
      createdAt: Date.now(),
    };
    setItems((prev) => [newItem, ...prev]);
    return id;
  }, []);

  const enqueueBatch = useCallback((inputs: EnqueueDownloadInput[]) => {
    const created: DownloadItem[] = inputs.map((input, idx) => {
      const id = `${input.anilistId}-${input.episodeNumber}-${input.provider}-${input.mode}-${Date.now()}-${idx}`;
      if (input.episodeId) {
        episodeIdMapRef.current.set(id, input.episodeId);
      }
      return {
        id,
        anilistId: input.anilistId,
        animeTitle: input.animeTitle,
        episodeNumber: input.episodeNumber,
        episodeTitle: input.episodeTitle,
        thumbnail: input.thumbnail,
        provider: input.provider,
        mode: input.mode,
        quality: input.quality,
        outputFormat: input.outputFormat,
        streamUrl: input.streamUrl,
        serverName: input.serverName,
        subtitles: input.subtitles,
        status: "queued",
        progress: 0,
        downloadedBytes: 0,
        speedBps: 0,
        statusText: "Queued...",
        createdAt: Date.now() + idx,
      };
    });
    setItems((prev) => [...created, ...prev]);
  }, []);

  const pauseDownload = useCallback(
    (id: string) => {
      controllersRef.current.get(id)?.abort();
      controllersRef.current.delete(id);
      updateItem(id, { status: "paused", speedBps: 0, statusText: "Paused" });
    },
    [updateItem],
  );

  const resumeDownload = useCallback(
    (id: string) => {
      updateItem(id, { status: "queued", error: undefined, statusText: "Resuming..." });
    },
    [updateItem],
  );

  const cancelDownload = useCallback((id: string) => {
    controllersRef.current.get(id)?.abort();
    controllersRef.current.delete(id);
    hlsResumeRef.current.delete(id);
    completedBlobsRef.current.delete(id);
    setItems((prev) => prev.filter((item) => item.id !== id));
  }, []);

  const retryDownload = useCallback(
    (id: string) => {
      hlsResumeRef.current.delete(id);
      updateItem(id, {
        status: "queued",
        progress: 0,
        downloadedBytes: 0,
        error: undefined,
        statusText: "Retrying...",
      });
    },
    [updateItem],
  );

  const removeDownload = useCallback((id: string) => {
    controllersRef.current.get(id)?.abort();
    controllersRef.current.delete(id);
    hlsResumeRef.current.delete(id);
    completedBlobsRef.current.delete(id);
    setItems((prev) => prev.filter((item) => item.id !== id));
  }, []);

  const clearCompleted = useCallback(() => {
    setItems((prev) => {
      prev.forEach((item) => {
        if (item.status === "completed") completedBlobsRef.current.delete(item.id);
      });
      return prev.filter((item) => item.status !== "completed");
    });
  }, []);

  const pauseAll = useCallback(() => {
    itemsRef.current.forEach((item) => {
      if (item.status === "downloading" || item.status === "queued") {
        controllersRef.current.get(item.id)?.abort();
        controllersRef.current.delete(item.id);
      }
    });
    setItems((prev) =>
      prev.map((item) =>
        item.status === "downloading" || item.status === "queued"
          ? { ...item, status: "paused", speedBps: 0, statusText: "Paused" }
          : item,
      ),
    );
  }, []);

  const resumeAll = useCallback(() => {
    setItems((prev) =>
      prev.map((item) =>
        item.status === "paused" || item.status === "error"
          ? { ...item, status: "queued", error: undefined, statusText: "Queued..." }
          : item,
      ),
    );
  }, []);

  const saveCompletedFile = useCallback(
    (id: string) => {
      const cached = completedBlobsRef.current.get(id);
      if (cached) {
        triggerBlobDownload(cached.blob, cached.filename);
        return;
      }
      // If page was reloaded and blob isn't in memory, re-queue to download again
      retryDownload(id);
    },
    [retryDownload],
  );

  return (
    <DownloadManagerContext.Provider
      value={{
        items,
        widgetVisible,
        setWidgetVisible,
        enqueueDownload,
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
      }}
    >
      {children}
    </DownloadManagerContext.Provider>
  );
}

export function useDownloadManager() {
  const ctx = useContext(DownloadManagerContext);
  if (!ctx) throw new Error("useDownloadManager must be used within DownloadManagerProvider");
  return ctx;
}

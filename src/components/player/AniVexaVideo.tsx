import { useEffect, useRef } from "react";
import Hls from "hls.js";
import Artplayer from "artplayer";
import artplayerPluginHlsControl from "artplayer-plugin-hls-control";
import { MediaPlayer, MediaProvider, Track } from "@vidstack/react";
import { DefaultVideoLayout, defaultLayoutIcons } from "@vidstack/react/player/layouts/default";
import "@vidstack/react/player/styles/default/theme.css";
import "@vidstack/react/player/styles/default/layouts/video.css";
import type { AniVexaSubtitle } from "@/services/anivexaApi";
import artplayerPluginUploadSubtitle from "./artplayerPluginUploadSubtitle";

export type VideoPlayerEngine = "artplayer" | "vidstack" | "native";

export const PLAYER_ENGINES: Array<{ id: VideoPlayerEngine; label: string }> = [
  { id: "artplayer", label: "ArtPlayer" },
  { id: "vidstack", label: "Vidstack" },
  { id: "native", label: "HLS Native" },
];

const PLAYER_STORAGE_KEY = "anivexa_player_engine";

export const getPreferredPlayer = (): VideoPlayerEngine => {
  try {
    const saved = localStorage.getItem(PLAYER_STORAGE_KEY);
    if (saved === "artplayer" || saved === "vidstack" || saved === "native") {
      return saved;
    }
  } catch {
    // Ignore storage errors
  }
  return "artplayer";
};

export const setPreferredPlayer = (engine: VideoPlayerEngine) => {
  try {
    localStorage.setItem(PLAYER_STORAGE_KEY, engine);
  } catch {
    // Ignore storage errors
  }
};

const isHlsUrl = (src: string) => {
  let targetUrl = src;
  try {
    const parsed = new URL(src, window.location.origin);
    const proxiedTarget = parsed.searchParams.get("url");
    if (proxiedTarget) targetUrl = proxiedTarget;
  } catch {
    // Keep raw src
  }
  return /\.m3u8(?:$|[?#])/i.test(targetUrl);
};

interface AniVexaVideoProps {
  src: string;
  title: string;
  poster?: string;
  subtitles?: AniVexaSubtitle[];
  engine?: VideoPlayerEngine;
  autoPlay?: boolean;
  onReady?: () => void;
  onEnded?: () => void;
  onError?: () => void;
}

function ArtPlayerView({
  src,
  poster,
  subtitles,
  autoPlay,
  onReady,
  onEnded,
  onError,
}: Omit<AniVexaVideoProps, "engine" | "title">) {
  const containerRef = useRef<HTMLDivElement>(null);
  const onReadyRef = useRef(onReady);
  const onEndedRef = useRef(onEnded);
  const onErrorRef = useRef(onError);
  onReadyRef.current = onReady;
  onEndedRef.current = onEnded;
  onErrorRef.current = onError;

  useEffect(() => {
    const container = containerRef.current;
    if (!container || !src) return;

    Artplayer.LOG_VERSION = false;
    let hlsInstance: Hls | null = null;
    const hlsStream = isHlsUrl(src);
    const defaultSub = subtitles?.find((s) => s.default) || subtitles?.[0];

    const art = new Artplayer({
      container,
      url: src,
      type: hlsStream ? "m3u8" : "mp4",
      poster: poster || "",
      autoplay: Boolean(autoPlay),
      volume: 0.9,
      isLive: false,
      muted: false,
      pip: true,
      autoSize: false,
      autoMini: false,
      screenshot: true,
      setting: true,
      loop: false,
      flip: true,
      playbackRate: true,
      aspectRatio: true,
      fullscreen: true,
      fullscreenWeb: true,
      subtitleOffset: true,
      miniProgressBar: true,
      mutex: true,
      backdrop: true,
      playsInline: true,
      autoPlayback: true,
      hotkey: true,
      theme: "#91b8b1",
      ...(defaultSub
        ? {
            subtitle: {
              url: defaultSub.url,
              type: defaultSub.format || "vtt",
              encoding: "utf-8",
              escape: false,
              style: {
                color: "#ffffff",
                fontSize: "20px",
              },
            },
          }
        : {}),
      plugins: [
        artplayerPluginUploadSubtitle(),
        ...(hlsStream
          ? [
              artplayerPluginHlsControl({
                quality: {
                  control: true,
                  setting: true,
                  getName: (level: { height?: number }) =>
                    level.height ? `${level.height}p` : "Auto",
                  title: "Quality",
                  auto: "Auto",
                },
                audio: {
                  control: true,
                  setting: true,
                  getName: (track: { name?: string }) => track.name || "Default",
                  title: "Audio",
                  auto: "Auto",
                },
              }),
            ]
          : []),
      ],
      settings:
        subtitles && subtitles.length > 0
          ? [
              {
                html: "Subtitles",
                tooltip: defaultSub?.label || "Off",
                selector: [
                  { html: "Off", default: false },
                  ...subtitles.map((sub, i) => ({
                    html: sub.label || `Track ${i + 1}`,
                    url: sub.url,
                    default: sub === defaultSub,
                  })),
                ],
                onSelect(item: { url?: string; html: string }) {
                  if (!item.url) {
                    art.subtitle.show = false;
                  } else {
                    art.subtitle.switch(item.url, { name: item.html });
                    art.subtitle.show = true;
                  }
                  return item.html;
                },
              },
            ]
          : [],
      customType: {
        m3u8(video: HTMLVideoElement, url: string, artInstance: Artplayer) {
          if (Hls.isSupported()) {
            if (hlsInstance) hlsInstance.destroy();
            const hls = new Hls({
              enableWorker: true,
              maxBufferLength: 30,
              maxMaxBufferLength: 60,
            });
            hls.loadSource(url);
            hls.attachMedia(video);
            (artInstance as unknown as { hls?: Hls }).hls = hls;
            hlsInstance = hls;
            hls.on(Hls.Events.ERROR, (_event, data) => {
              if (data.fatal) onErrorRef.current?.();
            });
          } else if (video.canPlayType("application/vnd.apple.mpegurl")) {
            video.src = url;
          } else {
            onErrorRef.current?.();
          }
        },
      },
    });

    art.on("video:canplay", () => onReadyRef.current?.());
    art.on("ready", () => onReadyRef.current?.());
    art.on("video:ended", () => onEndedRef.current?.());
    art.on("error", () => onErrorRef.current?.());

    return () => {
      hlsInstance?.destroy();
      art.destroy(false);
    };
  }, [autoPlay, poster, src, subtitles]);

  return <div ref={containerRef} className="h-full w-full" />;
}

function VidstackView({
  src,
  title,
  poster,
  subtitles,
  autoPlay,
  onReady,
  onEnded,
  onError,
}: Omit<AniVexaVideoProps, "engine">) {
  const hlsStream = isHlsUrl(src);
  return (
    <MediaPlayer
      title={title}
      src={hlsStream ? { src, type: "application/x-mpegurl" } : src}
      poster={poster}
      autoPlay={Boolean(autoPlay)}
      playsInline
      crossOrigin="anonymous"
      onCanPlay={() => onReady?.()}
      onEnded={() => onEnded?.()}
      onError={() => onError?.()}
      className="h-full w-full bg-black"
    >
      <MediaProvider>
        {subtitles?.map((sub, idx) => (
          <Track
            key={`${sub.url}-${idx}`}
            src={sub.url}
            kind="subtitles"
            label={sub.label || `Subtitle ${idx + 1}`}
            lang={sub.srclang || "en"}
            default={Boolean(sub.default)}
          />
        ))}
      </MediaProvider>
      <DefaultVideoLayout icons={defaultLayoutIcons} />
    </MediaPlayer>
  );
}

function NativeHlsView({
  src,
  title,
  poster,
  subtitles,
  autoPlay,
  onReady,
  onEnded,
  onError,
}: Omit<AniVexaVideoProps, "engine">) {
  const videoRef = useRef<HTMLVideoElement>(null);
  const onReadyRef = useRef(onReady);
  const onEndedRef = useRef(onEnded);
  const onErrorRef = useRef(onError);
  onReadyRef.current = onReady;
  onEndedRef.current = onEnded;
  onErrorRef.current = onError;

  useEffect(() => {
    const video = videoRef.current;
    if (!video || !src) return;

    let hls: Hls | null = null;
    const hlsStream = isHlsUrl(src);
    const handleError = () => onErrorRef.current?.();
    const handleEnded = () => onEndedRef.current?.();
    const handleCanPlay = () => onReadyRef.current?.();

    if (hlsStream && Hls.isSupported()) {
      hls = new Hls({ enableWorker: true, maxBufferLength: 30, maxMaxBufferLength: 60 });
      hls.loadSource(src);
      hls.attachMedia(video);
      hls.on(Hls.Events.ERROR, (_event, data) => {
        if (data.fatal) onErrorRef.current?.();
      });
    } else {
      video.src = src;
      video.addEventListener("error", handleError);
    }
    video.addEventListener("canplay", handleCanPlay);
    video.addEventListener("ended", handleEnded);

    return () => {
      hls?.destroy();
      video.removeEventListener("error", handleError);
      video.removeEventListener("canplay", handleCanPlay);
      video.removeEventListener("ended", handleEnded);
      video.removeAttribute("src");
      video.load();
    };
  }, [src]);

  return (
    <video
      ref={videoRef}
      title={title}
      poster={poster}
      className="h-full w-full bg-black"
      controls
      autoPlay={Boolean(autoPlay)}
      playsInline
      crossOrigin="anonymous"
    >
      {subtitles?.map((sub, idx) => (
        <track
          key={`${sub.url}-${idx}`}
          kind="subtitles"
          src={sub.url}
          srcLang={sub.srclang || "en"}
          label={sub.label || `Subtitle ${idx + 1}`}
          default={Boolean(sub.default)}
        />
      ))}
    </video>
  );
}

export default function AniVexaVideo({
  src,
  title,
  poster,
  subtitles,
  engine = "artplayer",
  autoPlay = true,
  onReady,
  onEnded,
  onError,
}: AniVexaVideoProps) {
  if (engine === "vidstack") {
    return (
      <VidstackView
        src={src}
        title={title}
        poster={poster}
        subtitles={subtitles}
        autoPlay={autoPlay}
        onReady={onReady}
        onEnded={onEnded}
        onError={onError}
      />
    );
  }

  if (engine === "native") {
    return (
      <NativeHlsView
        src={src}
        title={title}
        poster={poster}
        subtitles={subtitles}
        autoPlay={autoPlay}
        onReady={onReady}
        onEnded={onEnded}
        onError={onError}
      />
    );
  }

  return (
    <ArtPlayerView
      src={src}
      poster={poster}
      subtitles={subtitles}
      autoPlay={autoPlay}
      onReady={onReady}
      onEnded={onEnded}
      onError={onError}
    />
  );
}

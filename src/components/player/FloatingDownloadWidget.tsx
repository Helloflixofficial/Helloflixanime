import { useNavigate } from "react-router-dom";
import { Minus, X } from "lucide-react";
import { useDownloadManager } from "@/contexts/DownloadManagerContext";
import { cn } from "@/lib/utils";

export default function FloatingDownloadWidget() {
  const navigate = useNavigate();
  const { items, widgetVisible, setWidgetVisible, cancelDownload } = useDownloadManager();

  if (!widgetVisible || items.length === 0) return null;

  const activeItem =
    items.find((i) => i.status === "downloading") ||
    items.find((i) => i.status === "queued") ||
    items.find((i) => i.status === "paused") ||
    items[0];

  if (!activeItem) return null;

  const activeCount = items.filter((i) => i.status === "downloading" || i.status === "queued").length;

  return (
    <div className="fixed bottom-20 left-3 right-3 z-50 sm:left-auto sm:right-4 md:bottom-4">
      <div
        role="button"
        tabIndex={0}
        onClick={() => {
          navigate("/downloads");
        }}
        onKeyDown={(e) => {
          if (e.key === "Enter" || e.key === " ") {
            e.preventDefault();
            navigate("/downloads");
          }
        }}
        title="Open Download Manager"
        className="flex w-full cursor-pointer items-center justify-between gap-3 rounded-2xl border border-border/60 bg-card/95 p-3 text-foreground shadow-2xl backdrop-blur-md transition hover:border-primary/60 sm:w-auto"
      >
        {activeItem.thumbnail && (
          <img
            src={activeItem.thumbnail}
            alt={activeItem.animeTitle}
            className="h-12 w-10 shrink-0 rounded-lg border border-white/10 object-cover"
          />
        )}

        <div className="min-w-0 max-w-[200px]">
          <div className="flex items-center gap-1.5">
            <span className="rounded-full bg-white/10 px-2 py-0.5 text-[10px] font-bold uppercase text-white/80">
              EPISODE {activeItem.episodeNumber}
            </span>
            <span
              className={cn(
                "rounded-full px-2 py-0.5 text-[10px] font-bold",
                activeItem.status === "downloading" && "bg-emerald-500/20 text-emerald-300",
                activeItem.status === "queued" && "bg-sky-500/20 text-sky-300",
                activeItem.status === "paused" && "bg-amber-500/20 text-amber-300",
                activeItem.status === "completed" && "bg-[#91b8b1]/20 text-[#91b8b1]",
                activeItem.status === "error" && "bg-rose-500/20 text-rose-300",
              )}
            >
              {activeItem.status === "downloading"
                ? `Muxing ${activeItem.progress}%`
                : activeItem.status === "queued"
                  ? "Queued"
                  : activeItem.status === "paused"
                    ? `Paused ${activeItem.progress}%`
                    : activeItem.status === "completed"
                      ? "Completed"
                      : "Error"}
            </span>
          </div>

          <p className="mt-1 truncate text-xs font-black uppercase tracking-tight text-white">
            {activeItem.animeTitle}
          </p>
          {activeCount > 1 && (
            <p className="text-[10px] text-white/50">+{activeCount - 1} more in queue · Click to open</p>
          )}
        </div>

        <div className="flex items-center gap-1.5 pl-1" onClick={(e) => e.stopPropagation()}>
          <button
            type="button"
            aria-label="Open Downloads"
            onClick={() => navigate("/downloads")}
            className="flex h-7 w-7 items-center justify-center rounded-full border border-white/10 bg-white/5 text-white/70 hover:bg-white/15 hover:text-white"
          >
            <Minus className="h-3.5 w-3.5" />
          </button>
          <button
            type="button"
            aria-label="Dismiss widget"
            onClick={() => {
              if (activeItem.status === "downloading") {
                cancelDownload(activeItem.id);
              }
              setWidgetVisible(false);
            }}
            className="flex h-7 w-7 items-center justify-center rounded-full border border-white/10 bg-white/5 text-white/70 hover:bg-white/15 hover:text-white"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      </div>
    </div>
  );
}

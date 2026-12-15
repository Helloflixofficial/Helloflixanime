import { memo } from "react";
import { Link } from "react-router-dom";
import { Play, Star } from "lucide-react";
import { cn } from "@/lib/utils";

interface AnimeCardProps {
  id: string;
  title: string;
  image: string;
  rating?: number;
  year?: number;
  episodes?: number;
  type?: string;
  status?: string;
  genres?: string[];
  subtitle?: string;
  className?: string;
  isDubbed?: boolean;
  linkPrefix?: string;
}

const AnimeCard = memo(({
  id,
  title,
  image,
  rating,
  episodes,
  type,
  className = "",
  linkPrefix = "/anime",
}: AnimeCardProps) => {
  return (
    <Link
      to={`${linkPrefix}/${id}`}
      className={cn("group block transition-transform duration-200 hover:-translate-y-1", className)}
    >
      <div className="relative aspect-[2/3] overflow-hidden rounded-xl bg-card border border-border/50 shadow-md transition-all duration-300 group-hover:border-primary/50">
        <img
          src={image || "/placeholder.svg"}
          alt={title}
          loading="lazy"
          decoding="async"
          width={225}
          height={338}
          className="h-full w-full object-cover transition-transform duration-500 group-hover:scale-105 group-hover:brightness-75"
          onError={(e) => {
            (e.target as HTMLImageElement).src = "/placeholder.svg";
          }}
        />

        {/* Hover Play Overlay */}
        <div className="absolute inset-0 z-10 flex items-center justify-center bg-black/25 opacity-0 transition-opacity duration-200 group-hover:opacity-100">
          <div className="flex h-10 w-10 items-center justify-center rounded-full bg-primary text-primary-foreground shadow-lg transition-transform duration-200 group-hover:scale-105">
            <Play className="ml-0.5 h-4 w-4 fill-current" />
          </div>
        </div>

        {/* Top-right Score Badge */}
        {rating !== undefined && rating > 0 && (
          <div className="absolute right-2 top-2 z-20 inline-flex items-center gap-1 rounded-md bg-background/80 px-1.5 py-0.5 text-[10px] font-bold text-amber-400 backdrop-blur-sm border border-border/50">
            <Star className="h-2.5 w-2.5 fill-amber-400 text-amber-400" />
            {rating.toFixed(1)}
          </div>
        )}
      </div>

      {/* Info Content */}
      <div className="pt-2 space-y-0.5">
        <h3 className="line-clamp-1 text-xs sm:text-[13px] font-semibold text-foreground/90 transition-colors group-hover:text-primary">
          {title}
        </h3>
        <p className="text-[11px] text-muted-foreground">
          {[type || "TV", episodes ? `${episodes} Eps` : null].filter(Boolean).join(" · ")}
        </p>
      </div>
    </Link>
  );
});

AnimeCard.displayName = "AnimeCard";

export default AnimeCard;

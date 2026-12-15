import { memo, useMemo } from "react";
import { Link } from "react-router-dom";
import { ChevronRight, LucideIcon } from "lucide-react";
import { Skeleton } from "@/components/ui/skeleton";
import AnimeCard from "./AnimeCard";
import type { AnimeBasic } from "@/types/anime";

interface AnimeSectionGridProps {
  title: string;
  subtitle?: string;
  badge?: string;
  icon: LucideIcon;
  animeList: AnimeBasic[];
  viewAllLink?: string;
  loading?: boolean;
  showRank?: boolean;
  limit?: number;
  linkPrefix?: string;
}

const AnimeSectionGrid = memo(({
  title,
  badge,
  animeList,
  viewAllLink,
  loading = false,
  limit = 16,
  linkPrefix = "/anime",
}: AnimeSectionGridProps) => {
  const displayList = useMemo(() => animeList.slice(0, limit), [animeList, limit]);

  if (loading) {
    return (
      <section className="py-4 sm:py-5">
        <div className="mx-auto max-w-[1440px] px-3 sm:px-4 md:px-6">
          <Skeleton className="mb-4 h-7 w-48" />
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6 xl:grid-cols-8">
            {Array.from({ length: Math.min(limit, 8) }).map((_, i) => (
              <Skeleton key={i} className="aspect-[2/3] w-full rounded-xl" />
            ))}
          </div>
        </div>
      </section>
    );
  }

  if (displayList.length === 0) return null;

  return (
    <section className="py-4 sm:py-5">
      <div className="mx-auto max-w-[1440px] px-3 sm:px-4 md:px-6">
        <div className="mb-4 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 min-w-0">
            <span className="h-5 w-1 shrink-0 rounded-full bg-primary" />
            <h2 className="truncate text-base sm:text-lg font-bold tracking-tight text-foreground">{title}</h2>
            {badge && (
              <span className="shrink-0 rounded bg-primary/15 px-1.5 py-0.5 text-[10px] font-bold uppercase tracking-wider text-primary border border-primary/20">
                {badge}
              </span>
            )}
          </div>
          {viewAllLink && (
            <Link
              to={viewAllLink}
              className="inline-flex shrink-0 items-center gap-0.5 text-xs font-medium text-muted-foreground transition-colors hover:text-primary"
            >
              View All
              <ChevronRight className="h-3.5 w-3.5" />
            </Link>
          )}
        </div>

        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6 xl:grid-cols-8">
          {displayList.map((anime) => {
            const hasEpisodeInfo = anime.tvInfo?.episodeInfo;
            const subCount = hasEpisodeInfo ? anime.tvInfo.episodeInfo.sub : anime.tvInfo?.sub || 0;
            const dubCount = hasEpisodeInfo ? anime.tvInfo.episodeInfo.dub : anime.tvInfo?.dub || 0;
            const totalEps = anime.tvInfo?.eps || subCount + dubCount;

            return (
              <AnimeCard
                key={anime.id}
                id={anime.id}
                title={anime.title}
                image={anime.poster}
                rating={anime.score}
                episodes={totalEps}
                type={anime.tvInfo?.showType}
                year={anime.tvInfo?.releaseDate ? Number(anime.tvInfo.releaseDate) : undefined}
                linkPrefix={linkPrefix}
              />
            );
          })}
        </div>
      </div>
    </section>
  );
});

AnimeSectionGrid.displayName = "AnimeSectionGrid";

export default AnimeSectionGrid;

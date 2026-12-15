import { useState, useEffect, useRef, useCallback } from "react";
import { Link } from "react-router-dom";
import { Play, Plus, ChevronLeft, ChevronRight, Star } from "lucide-react";
import { Skeleton } from "@/components/ui/skeleton";
import { getAniVexaHomeCatalog } from "@/services/anilistCatalog";
import type { AnimeBasic } from "@/types/anime";

interface HeroSectionProps {
  spotlights?: AnimeBasic[];
  loading?: boolean;
  watchPrefix?: string;
  detailsPrefix?: string;
}

const HeroSection = ({
  spotlights: propSpotlights,
  loading: propLoading,
  watchPrefix = "/anivexa",
  detailsPrefix = "/anime",
}: HeroSectionProps) => {
  const [fetchedSpotlights, setFetchedSpotlights] = useState<AnimeBasic[]>([]);
  const [fetchedLoading, setFetchedLoading] = useState(propSpotlights === undefined);
  const spotlights = propSpotlights ?? fetchedSpotlights;
  const loading = propLoading ?? fetchedLoading;
  const [currentSlide, setCurrentSlide] = useState(0);
  const [isAutoPlaying, setIsAutoPlaying] = useState(true);
  const touchRef = useRef<{ startX: number; startY: number } | null>(null);

  useEffect(() => {
    if (propSpotlights !== undefined) {
      setFetchedLoading(false);
      return;
    }
    getAniVexaHomeCatalog(1, 8)
      .then((data) => setFetchedSpotlights(data.trending || []))
      .catch((error) => console.error("Failed to fetch hero data:", error))
      .finally(() => setFetchedLoading(false));
  }, [propSpotlights]);

  useEffect(() => {
    if (!isAutoPlaying || spotlights.length === 0) return;
    const interval = setInterval(() => {
      setCurrentSlide((prev) => (prev + 1) % spotlights.length);
    }, 6500);
    return () => clearInterval(interval);
  }, [isAutoPlaying, spotlights.length]);

  const nextSlide = useCallback(() => {
    if (spotlights.length === 0) return;
    setCurrentSlide((prev) => (prev + 1) % spotlights.length);
    setIsAutoPlaying(false);
  }, [spotlights.length]);

  const prevSlide = useCallback(() => {
    if (spotlights.length === 0) return;
    setCurrentSlide((prev) => (prev - 1 + spotlights.length) % spotlights.length);
    setIsAutoPlaying(false);
  }, [spotlights.length]);

  const handlePointerDown = useCallback((e: React.PointerEvent) => {
    touchRef.current = { startX: e.clientX, startY: e.clientY };
  }, []);

  const handlePointerUp = useCallback(
    (e: React.PointerEvent) => {
      if (!touchRef.current) return;
      const dx = e.clientX - touchRef.current.startX;
      const dy = Math.abs(e.clientY - touchRef.current.startY);
      touchRef.current = null;
      if (Math.abs(dx) > 50 && Math.abs(dx) > dy) {
        if (dx < 0) nextSlide();
        else prevSlide();
      }
    },
    [nextSlide, prevSlide],
  );

  if (loading) {
    return (
      <section className="relative h-[380px] sm:h-[460px] md:h-[540px] w-full overflow-hidden bg-background">
        <Skeleton className="h-full w-full" />
      </section>
    );
  }

  if (spotlights.length === 0) return null;

  const anime = spotlights[currentSlide] || spotlights[0];
  const genres = anime.genres?.slice(0, 3) || [];
  const bgImage = anime.banner || anime.poster;

  return (
    <section
      className="relative h-[380px] sm:h-[460px] md:h-[540px] w-full overflow-hidden bg-background select-none"
      onPointerDown={handlePointerDown}
      onPointerUp={handlePointerUp}
    >
      {/* Full-bleed Backdrop */}
      <img
        key={anime.id}
        src={bgImage}
        alt={anime.title}
        className="absolute inset-0 h-full w-full object-cover object-center transition-opacity duration-700"
      />
      {/* Gradients matching site theme */}
      <div className="absolute inset-0 bg-gradient-to-t from-background via-background/50 to-background/25" />
      <div className="absolute inset-0 bg-gradient-to-r from-background/95 via-background/60 to-transparent" />

      {/* Content */}
      <div className="relative z-10 mx-auto flex h-full max-w-[1440px] items-end px-4 pb-6 sm:pb-10 md:px-6 md:pb-14">
        <div className="max-w-xl">
          <h1 className="line-clamp-2 text-2xl font-black tracking-tight text-foreground sm:text-4xl md:text-5xl">
            {anime.title}
          </h1>

          {/* Rating + Status */}
          <div className="mt-2.5 flex flex-wrap items-center gap-2.5 text-xs font-medium">
            {anime.score !== undefined && anime.score > 0 && (
              <span className="inline-flex items-center gap-1 text-amber-400 font-bold">
                <Star className="h-3.5 w-3.5 fill-amber-400 text-amber-400" />
                {anime.score.toFixed(1)}
              </span>
            )}
            <span className="inline-flex items-center gap-1.5 text-emerald-400">
              <span className="h-1.5 w-1.5 rounded-full bg-emerald-400" />
              {anime.ongoing ? "Currently Airing" : "Finished Airing"}
            </span>
            {anime.tvInfo?.showType && (
              <span className="text-muted-foreground">{anime.tvInfo.showType}</span>
            )}
          </div>

          {/* Genre Pills */}
          {genres.length > 0 && (
            <div className="mt-2 flex flex-wrap gap-1.5">
              {genres.map((genre) => (
                <span
                  key={genre}
                  className="rounded-md border border-border/50 bg-card/60 px-2 py-0.5 text-[11px] font-medium text-foreground/90 backdrop-blur-sm"
                >
                  {genre}
                </span>
              ))}
            </div>
          )}

          {/* Description */}
          {anime.description && (
            <p className="mt-2.5 line-clamp-2 max-w-lg text-xs leading-relaxed text-muted-foreground sm:text-sm">
              {anime.description}
            </p>
          )}

          {/* CTAs */}
          <div className="mt-4 flex flex-wrap items-center gap-2.5 sm:mt-5 sm:gap-3">
            <Link
              to={`${watchPrefix}/${anime.id}`}
              className="inline-flex h-10 items-center gap-2 rounded-full bg-primary px-5 text-xs font-bold text-primary-foreground shadow-lg transition hover:brightness-110 active:scale-95 sm:px-6 sm:text-sm"
            >
              <Play className="h-3.5 w-3.5 fill-current" />
              Watch Now
            </Link>
            <Link
              to={`${detailsPrefix}/${anime.id}`}
              title="Anime Details"
              aria-label="Anime Details"
              className="inline-flex h-10 w-10 items-center justify-center rounded-full border border-border/60 bg-card/60 text-foreground backdrop-blur-md transition hover:bg-card active:scale-95"
            >
              <Plus className="h-4 w-4" />
            </Link>
          </div>
        </div>

        {/* Slide Controls (visible on all sizes, compact on mobile) */}
        <div className="ml-auto flex items-center gap-2 sm:gap-3">
          <div className="flex items-center gap-1.5">
            {spotlights.slice(0, 6).map((item, idx) => (
              <button
                key={item.id}
                type="button"
                aria-label={`Slide ${idx + 1}`}
                onClick={() => {
                  setCurrentSlide(idx);
                  setIsAutoPlaying(false);
                }}
                className={`h-1.5 rounded-full transition-all ${
                  idx === currentSlide ? "w-5 sm:w-6 bg-primary" : "w-1.5 bg-foreground/30 hover:bg-foreground/60"
                }`}
              />
            ))}
          </div>
          <div className="hidden items-center gap-1 sm:flex">
            <button
              type="button"
              onClick={prevSlide}
              aria-label="Previous slide"
              className="flex h-8 w-8 items-center justify-center rounded-full border border-border/50 bg-card/60 text-foreground hover:bg-card"
            >
              <ChevronLeft className="h-4 w-4" />
            </button>
            <button
              type="button"
              onClick={nextSlide}
              aria-label="Next slide"
              className="flex h-8 w-8 items-center justify-center rounded-full border border-border/50 bg-card/60 text-foreground hover:bg-card"
            >
              <ChevronRight className="h-4 w-4" />
            </button>
          </div>
        </div>
      </div>
    </section>
  );
};

export default HeroSection;

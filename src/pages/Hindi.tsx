import { useEffect, useMemo, useState } from "react";
import { Film, Loader2, Search } from "lucide-react";
import { Input } from "@/components/ui/input";
import AnimeCard from "@/components/AnimeCard";
import HeroSection from "@/components/HeroSection";
import { fetchDeltaSeason, searchDeltaAnime } from "@/services/hindiApi";
import type { AnimeBasic } from "@/types/anime";

export default function Hindi() {
  const [seasonList, setSeasonList] = useState<AnimeBasic[]>([]);
  const [results, setResults] = useState<AnimeBasic[]>([]);
  const [query, setQuery] = useState("");
  const [loading, setLoading] = useState(true);
  const [searching, setSearching] = useState(false);

  useEffect(() => {
    fetchDeltaSeason()
      .then(setSeasonList)
      .catch((error) => console.error("Delta catalog failed", error))
      .finally(() => setLoading(false));
  }, []);

  useEffect(() => {
    const trimmed = query.trim();
    if (trimmed.length < 2) {
      setResults([]);
      setSearching(false);
      return;
    }
    const timer = window.setTimeout(() => {
      setSearching(true);
      searchDeltaAnime(trimmed)
        .then(setResults)
        .catch(() => setResults([]))
        .finally(() => setSearching(false));
    }, 350);
    return () => window.clearTimeout(timer);
  }, [query]);

  const items = useMemo(() => (query.trim().length >= 2 ? results : seasonList), [query, results, seasonList]);
  const spotlights = useMemo(() => (query.trim().length >= 2 ? [] : seasonList.slice(0, 8)), [query, seasonList]);

  return (
    <div className="min-h-screen overflow-x-hidden bg-background pb-10 text-foreground">
      {/* Reuses HeroSection component */}
      <HeroSection
        spotlights={spotlights}
        loading={loading}
        watchPrefix="/hindi"
        detailsPrefix="/hindi"
      />

      <div className="mx-auto max-w-[1440px] px-3 py-5 sm:px-4 md:px-6">
        <div className="mb-6 flex flex-col gap-4 rounded-2xl border border-border/50 bg-card/60 p-4 md:flex-row md:items-center md:justify-between">
          <div>
            <p className="text-[11px] font-bold uppercase tracking-[0.2em] text-primary">
              Hindi & English (Delta API)
            </p>
            <h2 className="mt-1 text-lg sm:text-xl font-bold text-foreground">
              {query.trim().length >= 2 ? `Search results for "${query}"` : "Trending & Seasonal Anime"}
            </h2>
          </div>

          <div className="relative w-full md:w-80">
            <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
            <Input
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              placeholder="Search Hindi / English anime..."
              className="h-10 border-border/50 bg-background/70 pl-9 text-foreground placeholder:text-muted-foreground"
            />
          </div>
        </div>

        {searching && (
          <div className="flex justify-center py-10">
            <Loader2 className="h-7 w-7 animate-spin text-primary" />
          </div>
        )}

        {!searching && items.length > 0 && (
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6 xl:grid-cols-8">
            {items.map((item) => (
              <AnimeCard
                key={item.id}
                id={item.id}
                title={item.title}
                image={item.poster}
                rating={item.score}
                episodes={item.tvInfo?.eps}
                type={item.tvInfo?.showType}
                linkPrefix="/hindi"
              />
            ))}
          </div>
        )}

        {!loading && !searching && items.length === 0 && (
          <div className="flex flex-col items-center py-20 text-center text-white/50">
            <Film className="mb-3 h-10 w-10 opacity-40" />
            <p>No anime found. Try searching by title above.</p>
          </div>
        )}
      </div>
    </div>
  );
}

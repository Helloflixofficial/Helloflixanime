import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Compass, Filter, Layers, Loader2, Search, SlidersHorizontal, X } from "lucide-react";
import { useSearchParams } from "react-router-dom";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import AnimeCard from "@/components/AnimeCard";
import SearchSuggestions from "@/components/SearchSuggestions";
import { useSearchSuggestions } from "@/hooks/useSearchSuggestions";
import { advancedSearchAniList, ANILIST_GENRES } from "@/services/anilistCatalog";
import { fetchDeltaSeason, searchDeltaAnime } from "@/services/hindiApi";
import type { AnimeBasic } from "@/types/anime";
import { cn } from "@/lib/utils";

type SortOption = "popular" | "rated" | "newest" | "oldest" | "az" | "za";
type ServerMode = "default" | "all";

const getYear = (item: AnimeBasic) =>
  item.tvInfo?.releaseDate?.match(/\b(?:19|20)\d{2}\b/)?.[0] || "";

const SearchPage = () => {
  const [searchParams, setSearchParams] = useSearchParams();
  const urlQuery = searchParams.get("q") || "";
  const urlGenre = searchParams.get("genre") || "all";
  const urlFormat = searchParams.get("format") || "all";
  const urlStatus = searchParams.get("status") || "all";
  const urlYear = searchParams.get("year") || "all";
  const urlSort = (searchParams.get("sort") as SortOption) || "popular";
  const urlServer = (searchParams.get("server") as ServerMode) === "all" ? "all" : "default";

  const [searchQuery, setSearchQuery] = useState(urlQuery);
  const [selectedGenre, setSelectedGenre] = useState(urlGenre);
  const [selectedFormat, setSelectedFormat] = useState(urlFormat);
  const [selectedStatus, setSelectedStatus] = useState(urlStatus);
  const [selectedYear, setSelectedYear] = useState(urlYear);
  const [sortBy, setSortBy] = useState<SortOption>(urlSort);
  const [serverMode, setServerMode] = useState<ServerMode>(urlServer);
  const [results, setResults] = useState<Array<AnimeBasic & { linkPrefix?: string }>>([]);
  const [isLoading, setIsLoading] = useState(false);
  const [showSuggestions, setShowSuggestions] = useState(false);
  const [showAdvanced, setShowAdvanced] = useState(true);
  const requestIdRef = useRef(0);
  const { suggestions, isLoading: suggestionsLoading } = useSearchSuggestions(searchQuery);

  const years = useMemo(() => {
    const currentYear = new Date().getFullYear() + 1;
    return Array.from({ length: currentYear - 1999 }, (_, index) => String(currentYear - index));
  }, []);

  useEffect(() => {
    setSearchQuery(urlQuery);
    setSelectedGenre(urlGenre);
    setSelectedFormat(urlFormat);
    setSelectedStatus(urlStatus);
    setSelectedYear(urlYear);
    setSortBy(urlSort);
    setServerMode(urlServer);
  }, [urlQuery, urlGenre, urlFormat, urlStatus, urlYear, urlSort, urlServer]);

  const updateUrl = useCallback(
    (
      query: string,
      genre: string,
      format: string,
      status: string,
      year: string,
      sort: SortOption,
      server: ServerMode,
    ) => {
      const next = new URLSearchParams();
      if (query.trim()) next.set("q", query.trim());
      if (genre !== "all") next.set("genre", genre);
      if (format !== "all") next.set("format", format);
      if (status !== "all") next.set("status", status);
      if (year !== "all") next.set("year", year);
      if (sort !== "popular") next.set("sort", sort);
      if (server !== "default") next.set("server", server);
      setSearchParams(next, { replace: true });
    },
    [setSearchParams],
  );

  const loadResults = useCallback(
    async (
      query: string,
      genre: string,
      format: string,
      status: string,
      year: string,
      sort: SortOption,
      server: ServerMode,
    ) => {
      const trimmed = query.trim();
      const requestId = ++requestIdRef.current;
      setIsLoading(true);
      try {
        const primaryPromise = advancedSearchAniList({
          query: trimmed,
          genre,
          format,
          status,
          year,
          sort,
          page: 1,
          perPage: 24,
        });

        const deltaPromise =
          server === "all"
            ? trimmed
              ? searchDeltaAnime(trimmed).catch(() => [])
              : fetchDeltaSeason().catch(() => [])
            : Promise.resolve([] as AnimeBasic[]);

        const [primaryRes, deltaRes] = await Promise.all([primaryPromise, deltaPromise]);
        if (requestId !== requestIdRef.current) return;

        const merged: Array<AnimeBasic & { linkPrefix?: string }> = primaryRes.data.map((item) => ({
          ...item,
          linkPrefix: "/anime",
        }));

        if (server === "all" && deltaRes.length > 0) {
          const seenIds = new Set(merged.map((m) => m.id));
          deltaRes.forEach((item) => {
            if (!seenIds.has(item.id)) {
              seenIds.add(item.id);
              merged.push({ ...item, linkPrefix: "/hindi" });
            }
          });
        }

        let filtered = merged;
        if (year !== "all") {
          filtered = filtered.filter((item) => !getYear(item) || getYear(item) === year);
        }

        setResults(filtered);
      } catch (error) {
        if (requestId === requestIdRef.current) {
          console.error("Search failed:", error);
          setResults([]);
        }
      } finally {
        if (requestId === requestIdRef.current) setIsLoading(false);
      }
    },
    [],
  );

  useEffect(() => {
    const timer = window.setTimeout(
      () => loadResults(searchQuery, selectedGenre, selectedFormat, selectedStatus, selectedYear, sortBy, serverMode),
      350,
    );
    return () => window.clearTimeout(timer);
  }, [loadResults, searchQuery, selectedGenre, selectedFormat, selectedStatus, selectedYear, sortBy, serverMode]);

  const handleSubmit = (event: React.FormEvent) => {
    event.preventDefault();
    setShowSuggestions(false);
    updateUrl(searchQuery, selectedGenre, selectedFormat, selectedStatus, selectedYear, sortBy, serverMode);
  };

  const applyFilter = (patch: {
    genre?: string;
    format?: string;
    status?: string;
    year?: string;
    sort?: SortOption;
    server?: ServerMode;
  }) => {
    const nextGenre = patch.genre ?? selectedGenre;
    const nextFormat = patch.format ?? selectedFormat;
    const nextStatus = patch.status ?? selectedStatus;
    const nextYear = patch.year ?? selectedYear;
    const nextSort = patch.sort ?? sortBy;
    const nextServer = patch.server ?? serverMode;

    if (patch.genre !== undefined) setSelectedGenre(patch.genre);
    if (patch.format !== undefined) setSelectedFormat(patch.format);
    if (patch.status !== undefined) setSelectedStatus(patch.status);
    if (patch.year !== undefined) setSelectedYear(patch.year);
    if (patch.sort !== undefined) setSortBy(patch.sort);
    if (patch.server !== undefined) setServerMode(patch.server);

    updateUrl(searchQuery, nextGenre, nextFormat, nextStatus, nextYear, nextSort, nextServer);
  };

  const clearFilters = () => {
    setSelectedGenre("all");
    setSelectedFormat("all");
    setSelectedStatus("all");
    setSelectedYear("all");
    setSortBy("popular");
    updateUrl(searchQuery, "all", "all", "all", "all", "popular", serverMode);
  };

  const hasFilters =
    selectedGenre !== "all" ||
    selectedFormat !== "all" ||
    selectedStatus !== "all" ||
    selectedYear !== "all" ||
    sortBy !== "popular";

  return (
    <div className="mx-auto max-w-[1440px] overflow-x-hidden px-3 py-6 sm:px-4 md:px-6">
      {/* Header + Default / All Server Switch */}
      <div className="mb-6 flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold md:text-3xl">Search Series & Anime</h1>
          <p className="mt-1 text-sm text-muted-foreground">
            Search across {serverMode === "all" ? "AniVexa + Delta (All Servers)" : "AniVexa Default Catalog"}.
          </p>
        </div>

        {/* Default vs All Server Toggle */}
        <div className="inline-flex w-fit items-center gap-1 rounded-xl border border-border/60 bg-card/70 p-1">
          <button
            type="button"
            onClick={() => applyFilter({ server: "default" })}
            className={cn(
              "inline-flex items-center gap-1.5 rounded-lg px-3.5 py-2 text-xs font-semibold transition",
              serverMode === "default"
                ? "bg-primary text-primary-foreground shadow-sm"
                : "text-muted-foreground hover:text-foreground",
            )}
          >
            <Compass className="h-3.5 w-3.5" />
            Default
          </button>
          <button
            type="button"
            onClick={() => applyFilter({ server: "all" })}
            className={cn(
              "inline-flex items-center gap-1.5 rounded-lg px-3.5 py-2 text-xs font-semibold transition",
              serverMode === "all"
                ? "bg-primary text-primary-foreground shadow-sm"
                : "text-muted-foreground hover:text-foreground",
            )}
          >
            <Layers className="h-3.5 w-3.5" />
            All Server
          </button>
        </div>
      </div>

      {/* Search Form */}
      <form onSubmit={handleSubmit} className="mb-4 flex gap-2">
        <div className="relative flex-1">
          <Search className="absolute left-3 top-1/2 z-10 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
          <Input
            type="search"
            placeholder="Search by title or AniList ID (e.g. Naruto, 212888)..."
            value={searchQuery}
            onChange={(event) => {
              setSearchQuery(event.target.value);
              setShowSuggestions(true);
            }}
            onFocus={() => setShowSuggestions(true)}
            className="h-11 rounded-xl border-border/50 bg-card/60 pl-10 pr-10 backdrop-blur-sm focus:border-primary/40 focus:ring-primary/20"
            autoFocus
          />
          {searchQuery && (
            <button
              type="button"
              aria-label="Clear search"
              onClick={() => {
                setSearchQuery("");
                setShowSuggestions(false);
                updateUrl("", selectedGenre, selectedFormat, selectedStatus, selectedYear, sortBy, serverMode);
              }}
              className="absolute right-3 top-1/2 z-10 -translate-y-1/2 text-muted-foreground transition-colors hover:text-foreground"
            >
              <X className="h-4 w-4" />
            </button>
          )}
          {showSuggestions && searchQuery.trim().length >= 2 && (
            <SearchSuggestions
              suggestions={suggestions}
              isLoading={suggestionsLoading}
              query={searchQuery}
              onSelect={() => setShowSuggestions(false)}
            />
          )}
        </div>
        <Button type="submit" className="h-11 rounded-xl px-5 sm:px-6">
          Search
        </Button>
      </form>

      {/* Advanced Options */}
      <div className="mb-6 rounded-xl border border-border/50 bg-card/50 p-3.5 shadow-sm backdrop-blur-sm">
        <div className="flex items-center justify-between">
          <button
            type="button"
            onClick={() => setShowAdvanced((v) => !v)}
            className="flex items-center gap-2 text-xs font-semibold uppercase tracking-[0.14em] text-muted-foreground hover:text-foreground"
          >
            <SlidersHorizontal className="h-3.5 w-3.5 text-primary" />
            Advanced Options
          </button>
          {hasFilters && (
            <button
              type="button"
              onClick={clearFilters}
              className="text-xs font-medium text-primary transition-colors hover:text-primary/80"
            >
              Clear filters
            </button>
          )}
        </div>

        {showAdvanced && (
          <div className="mt-3 grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-5">
            <label className="flex items-center gap-2 rounded-lg border border-border/40 bg-background/40 px-3 py-2 text-xs text-muted-foreground">
              <Filter className="h-3.5 w-3.5 shrink-0 text-primary" />
              <span className="shrink-0">Genre</span>
              <select
                value={selectedGenre}
                onChange={(e) => applyFilter({ genre: e.target.value })}
                className="min-w-0 flex-1 bg-transparent text-sm text-foreground outline-none"
              >
                <option value="all" className="bg-card">All genres</option>
                {ANILIST_GENRES.map((genre) => (
                  <option key={genre} value={genre} className="bg-card">
                    {genre}
                  </option>
                ))}
              </select>
            </label>

            <label className="flex items-center gap-2 rounded-lg border border-border/40 bg-background/40 px-3 py-2 text-xs text-muted-foreground">
              <span className="shrink-0 font-semibold text-primary">TYPE</span>
              <select
                value={selectedFormat}
                onChange={(e) => applyFilter({ format: e.target.value })}
                className="min-w-0 flex-1 bg-transparent text-sm text-foreground outline-none"
              >
                <option value="all" className="bg-card">All formats</option>
                <option value="TV" className="bg-card">TV Series</option>
                <option value="MOVIE" className="bg-card">Movie</option>
                <option value="OVA" className="bg-card">OVA</option>
                <option value="ONA" className="bg-card">ONA</option>
                <option value="SPECIAL" className="bg-card">Special</option>
                <option value="MUSIC" className="bg-card">Music</option>
              </select>
            </label>

            <label className="flex items-center gap-2 rounded-lg border border-border/40 bg-background/40 px-3 py-2 text-xs text-muted-foreground">
              <span className="shrink-0 font-semibold text-primary">STATUS</span>
              <select
                value={selectedStatus}
                onChange={(e) => applyFilter({ status: e.target.value })}
                className="min-w-0 flex-1 bg-transparent text-sm text-foreground outline-none"
              >
                <option value="all" className="bg-card">All status</option>
                <option value="RELEASING" className="bg-card">Airing</option>
                <option value="FINISHED" className="bg-card">Finished</option>
                <option value="NOT_YET_RELEASED" className="bg-card">Upcoming</option>
              </select>
            </label>

            <label className="flex items-center gap-2 rounded-lg border border-border/40 bg-background/40 px-3 py-2 text-xs text-muted-foreground">
              <span className="shrink-0 font-semibold text-primary">YEAR</span>
              <select
                value={selectedYear}
                onChange={(e) => applyFilter({ year: e.target.value })}
                className="min-w-0 flex-1 bg-transparent text-sm text-foreground outline-none"
              >
                <option value="all" className="bg-card">All years</option>
                {years.map((year) => (
                  <option key={year} value={year} className="bg-card">
                    {year}
                  </option>
                ))}
              </select>
            </label>

            <label className="flex items-center gap-2 rounded-lg border border-border/40 bg-background/40 px-3 py-2 text-xs text-muted-foreground">
              <span className="shrink-0 font-semibold text-primary">SORT</span>
              <select
                value={sortBy}
                onChange={(e) => applyFilter({ sort: e.target.value as SortOption })}
                className="min-w-0 flex-1 bg-transparent text-sm text-foreground outline-none"
              >
                <option value="popular" className="bg-card">Most Popular</option>
                <option value="rated" className="bg-card">Top Rated</option>
                <option value="newest" className="bg-card">Newest first</option>
                <option value="oldest" className="bg-card">Oldest first</option>
                <option value="az" className="bg-card">Title A-Z</option>
                <option value="za" className="bg-card">Title Z-A</option>
              </select>
            </label>
          </div>
        )}
      </div>

      {/* Quick Genre Chips */}
      <div className="mb-6 flex flex-wrap gap-1.5">
        {ANILIST_GENRES.map((genre) => (
          <button
            key={genre}
            type="button"
            onClick={() => applyFilter({ genre: selectedGenre === genre ? "all" : genre })}
            className={cn(
              "inline-flex items-center rounded-full border px-3 py-1 text-xs font-medium transition-colors",
              selectedGenre === genre
                ? "border-primary bg-primary text-primary-foreground"
                : "border-border/50 bg-card/50 text-muted-foreground hover:border-primary/40 hover:text-foreground",
            )}
          >
            {genre}
          </button>
        ))}
      </div>

      {!isLoading && (
        <p className="mb-4 text-sm text-muted-foreground">
          {results.length} result{results.length !== 1 ? "s" : ""} found
          {searchQuery.trim() ? ` for "${searchQuery.trim()}"` : ""}
        </p>
      )}

      {isLoading && (
        <div className="flex items-center justify-center py-20">
          <Loader2 className="h-8 w-8 animate-spin text-primary" />
          <span className="ml-3 text-muted-foreground">Searching...</span>
        </div>
      )}

      {!isLoading && results.length > 0 && (
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6 xl:grid-cols-8">
          {results.map((item) => (
            <AnimeCard
              key={`${item.linkPrefix || "/anime"}-${item.id}`}
              id={item.id}
              title={item.title}
              image={item.poster}
              rating={item.score}
              episodes={item.tvInfo?.eps}
              type={item.tvInfo?.showType}
              year={Number(getYear(item)) || undefined}
              linkPrefix={item.linkPrefix || "/anime"}
            />
          ))}
        </div>
      )}

      {!isLoading && results.length === 0 && (
        <div className="py-20 text-center">
          <Search className="mx-auto mb-4 h-12 w-12 text-muted-foreground/40" />
          <p className="text-lg font-medium">No series found</p>
          <p className="mt-1 text-sm text-muted-foreground">
            Try another title or adjust your advanced filters.
          </p>
        </div>
      )}
    </div>
  );
};

export default SearchPage;

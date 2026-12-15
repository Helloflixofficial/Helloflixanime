import { useState, useEffect, useMemo } from "react";
import { Link } from "react-router-dom";
import HeroSection from "@/components/HeroSection";
import AnimeSectionGrid from "@/components/AnimeSectionGrid";
import ContinueWatching from "@/components/ContinueWatching";
import { Flame, Clock, Star, TrendingUp, Sparkles, Play, Info } from "lucide-react";
import { getHomeGraphQLData } from "@/services/anilistCatalog";
import type { AnimeBasic } from "@/types/anime";
import { cn } from "@/lib/utils";

interface HomeSections {
  spotlights: AnimeBasic[];
  trending: AnimeBasic[];
  topAiring: AnimeBasic[];
  mostPopular: AnimeBasic[];
  mostFavorite: AnimeBasic[];
  latestCompleted: AnimeBasic[];
  recentlyAdded: AnimeBasic[];
}

const Index = () => {
  const [homeData, setHomeData] = useState<HomeSections | null>(null);
  const [loading, setLoading] = useState(true);
  const [discoverTab, setDiscoverTab] = useState<"popular" | "rated" | "trending">("popular");
  const [selectedDiscoverIndex, setSelectedDiscoverIndex] = useState(0);
  const [topTab, setTopTab] = useState<"ALL" | "TV" | "MOVIE">("ALL");

  useEffect(() => {
    getHomeGraphQLData()
      .then((data) => setHomeData(data))
      .catch((error) => console.error("Failed to fetch home data:", error))
      .finally(() => setLoading(false));
  }, []);

  const featuredAnime = homeData?.spotlights?.[1] || homeData?.spotlights?.[0] || homeData?.mostPopular?.[0];

  const discoverList = useMemo(() => {
    if (!homeData) return [];
    if (discoverTab === "rated") return homeData.mostFavorite.slice(0, 6);
    if (discoverTab === "trending") return homeData.trending.slice(0, 6);
    return homeData.mostPopular.slice(0, 6);
  }, [discoverTab, homeData]);

  const activeDiscover = discoverList[selectedDiscoverIndex] || discoverList[0];

  const topFiltered = useMemo(() => {
    const list = homeData?.mostFavorite || [];
    if (topTab === "ALL") return list.slice(0, 5);
    return list.filter((a) => (a.tvInfo?.showType || "").toUpperCase() === topTab).slice(0, 5);
  }, [homeData?.mostFavorite, topTab]);

  return (
    <div className="min-h-screen overflow-x-hidden bg-background pb-10 text-foreground">
      {/* 1. Hero Section */}
      <HeroSection spotlights={homeData?.spotlights} loading={loading} />

      {/* 2. Continue Watching (logged-in users) */}
      <ContinueWatching />

      {/* 3. Featured Anime Spotlight Card */}
      {featuredAnime && (
        <section className="py-5">
          <div className="mx-auto max-w-[1440px] px-4 md:px-6">
            <div className="mb-4 flex items-center gap-2.5">
              <span className="h-5 w-1 rounded-full bg-primary" />
              <h2 className="text-base sm:text-lg font-bold text-foreground">Featured Anime</h2>
              <span className="rounded bg-primary/15 px-1.5 py-0.5 text-[10px] font-bold uppercase tracking-wider text-primary border border-primary/20">
                SPOTLIGHT
              </span>
            </div>

            <div className="relative overflow-hidden rounded-2xl border border-border/50 bg-card/70">
              <img
                src={featuredAnime.banner || featuredAnime.poster}
                alt=""
                aria-hidden="true"
                className="absolute inset-0 h-full w-full object-cover opacity-30 blur-[2px]"
              />
              <div className="absolute inset-0 bg-gradient-to-r from-black/95 via-black/75 to-black/40" />
              <div className="relative flex flex-col gap-5 p-5 sm:flex-row sm:items-center sm:p-6">
                <Link to={`/anime/${featuredAnime.id}`} className="shrink-0">
                  <img
                    src={featuredAnime.poster}
                    alt={featuredAnime.title}
                    className="h-36 w-24 rounded-xl border border-white/15 object-cover shadow-xl sm:h-44 sm:w-32"
                  />
                </Link>
                <div className="min-w-0 max-w-2xl">
                  <div className="mb-2 flex flex-wrap items-center gap-2 text-[11px]">
                    {featuredAnime.score && (
                      <span className="inline-flex items-center gap-1 rounded bg-amber-500/20 px-2 py-0.5 font-bold text-amber-400">
                        <Star className="h-3 w-3 fill-amber-400" /> {featuredAnime.score.toFixed(1)}
                      </span>
                    )}
                    {featuredAnime.tvInfo?.showType && (
                      <span className="rounded bg-white/10 px-2 py-0.5 font-medium text-white/80">
                        {featuredAnime.tvInfo.showType}
                      </span>
                    )}
                    {featuredAnime.tvInfo?.eps && (
                      <span className="rounded bg-white/10 px-2 py-0.5 text-white/70">
                        {featuredAnime.tvInfo.eps} Eps
                      </span>
                    )}
                  </div>
                  <h3 className="line-clamp-1 text-xl font-black tracking-tight text-white sm:text-2xl">
                    {featuredAnime.title}
                  </h3>
                  {featuredAnime.description && (
                    <p className="mt-2 line-clamp-2 text-xs leading-relaxed text-white/65 sm:text-sm">
                      {featuredAnime.description}
                    </p>
                  )}
                  <div className="mt-4 flex items-center gap-3">
                    <Link
                      to={`/anivexa/${featuredAnime.id}`}
                      className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-primary px-4 text-xs font-bold text-primary-foreground transition hover:brightness-110"
                    >
                      <Play className="h-3.5 w-3.5 fill-current" /> Watch Now
                    </Link>
                    <Link
                      to={`/anime/${featuredAnime.id}`}
                      className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-white/15 bg-white/10 px-4 text-xs font-semibold text-white transition hover:bg-white/20"
                    >
                      <Info className="h-3.5 w-3.5" /> Details
                    </Link>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </section>
      )}

      {/* 4. Trending Now */}
      <AnimeSectionGrid
        title="Trending Now"
        badge="HOT"
        icon={TrendingUp}
        animeList={homeData?.trending || []}
        viewAllLink="/anivexa"
        loading={loading}
        limit={16}
        linkPrefix="/anime"
      />

      {/* 5. Discover Split Section */}
      {discoverList.length > 0 && activeDiscover && (
        <section className="py-5">
          <div className="mx-auto max-w-[1440px] px-4 md:px-6">
            <div className="mb-4 flex flex-col gap-3 sm:flex-row sm:flex-wrap sm:items-center sm:justify-between">
              <div>
                <div className="flex items-center gap-2.5">
                  <span className="h-5 w-1 rounded-full bg-primary" />
                  <h2 className="text-base sm:text-lg font-bold text-foreground">Discover</h2>
                </div>
                <p className="mt-0.5 text-xs text-muted-foreground">Explore curated top picks and trending titles</p>
              </div>
              <div className="flex flex-wrap items-center gap-1.5">
                {(
                  [
                    { key: "popular", label: "Most Popular" },
                    { key: "rated", label: "Top Rated" },
                    { key: "trending", label: "Trending" },
                  ] as const
                ).map((tab) => (
                  <button
                    key={tab.key}
                    type="button"
                    onClick={() => {
                      setDiscoverTab(tab.key);
                      setSelectedDiscoverIndex(0);
                    }}
                    className={cn(
                      "rounded-lg border px-3 py-1.5 text-xs font-medium transition",
                      discoverTab === tab.key
                        ? "border-primary bg-primary text-primary-foreground font-semibold"
                        : "border-border/50 bg-card/60 text-muted-foreground hover:text-foreground",
                    )}
                  >
                    {tab.label}
                  </button>
                ))}
              </div>
            </div>

            <div className="grid gap-4 lg:grid-cols-[340px_1fr]">
              {/* Left Ranked List */}
              <div className="space-y-2 rounded-2xl border border-border/50 bg-card/60 p-3">
                {discoverList.map((item, idx) => (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => setSelectedDiscoverIndex(idx)}
                    className={cn(
                      "flex w-full items-center gap-3 rounded-xl p-2 text-left transition",
                      idx === selectedDiscoverIndex
                        ? "bg-white/10 border border-white/15"
                        : "hover:bg-white/[0.04] border border-transparent",
                    )}
                  >
                    <span className="w-6 text-center text-xs font-bold text-white/45">#{idx + 1}</span>
                    <img
                      src={item.poster}
                      alt={item.title}
                      className="h-12 w-9 shrink-0 rounded-md object-cover"
                    />
                    <div className="min-w-0 flex-1">
                      <p className="line-clamp-1 text-xs font-semibold text-white">{item.title}</p>
                      <div className="mt-0.5 flex items-center gap-2 text-[11px] text-white/50">
                        {item.score && (
                          <span className="inline-flex items-center gap-0.5 text-amber-400">
                            <Star className="h-2.5 w-2.5 fill-amber-400" /> {item.score.toFixed(1)}
                          </span>
                        )}
                        <span>{item.tvInfo?.showType || "TV"}</span>
                      </div>
                    </div>
                  </button>
                ))}
              </div>

              {/* Right Featured Preview */}
              <div className="relative flex min-h-[300px] items-end overflow-hidden rounded-2xl border border-white/[0.08] bg-[#0c0c0f] p-6">
                <img
                  src={activeDiscover.banner || activeDiscover.poster}
                  alt={activeDiscover.title}
                  className="absolute inset-0 h-full w-full object-cover opacity-50"
                />
                <div className="absolute inset-0 bg-gradient-to-t from-black via-black/60 to-transparent" />
                <div className="relative z-10 max-w-xl">
                  <span className="mb-2 inline-block rounded bg-white/15 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider text-white">
                    RANK #{selectedDiscoverIndex + 1}
                  </span>
                  <h3 className="text-2xl font-black text-white sm:text-3xl">{activeDiscover.title}</h3>
                  <div className="mt-2 flex flex-wrap items-center gap-2.5 text-xs text-white/70">
                    {activeDiscover.score && (
                      <span className="inline-flex items-center gap-1 font-bold text-amber-400">
                        <Star className="h-3.5 w-3.5 fill-amber-400" /> {activeDiscover.score.toFixed(1)}
                      </span>
                    )}
                    <span>{activeDiscover.tvInfo?.showType || "TV"}</span>
                    {activeDiscover.tvInfo?.eps && <span>{activeDiscover.tvInfo.eps} Eps</span>}
                  </div>
                  {activeDiscover.description && (
                    <p className="mt-2 line-clamp-2 text-xs leading-relaxed text-white/70 sm:text-sm">
                      {activeDiscover.description}
                    </p>
                  )}
                  <div className="mt-4 flex items-center gap-3">
                    <Link
                      to={`/anivexa/${activeDiscover.id}`}
                      className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-primary px-4 text-xs font-bold text-primary-foreground transition hover:brightness-110"
                    >
                      <Play className="h-3.5 w-3.5 fill-current" /> Watch Now
                    </Link>
                    <Link
                      to={`/anime/${activeDiscover.id}`}
                      className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-white/15 bg-white/10 px-4 text-xs font-semibold text-white transition hover:bg-white/20"
                    >
                      <Info className="h-3.5 w-3.5" /> Details
                    </Link>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </section>
      )}

      {/* 6. Popular This Season */}
      <AnimeSectionGrid
        title="Popular This Season"
        badge="SEASON"
        icon={Flame}
        animeList={homeData?.topAiring || []}
        viewAllLink="/type/tv"
        loading={loading}
        limit={16}
        linkPrefix="/anime"
      />

      {/* 7. Recent Updates / Recently Added */}
      <AnimeSectionGrid
        title="Recent Updates"
        badge="NEW"
        icon={Clock}
        animeList={homeData?.recentlyAdded || []}
        viewAllLink="/recently-added"
        loading={loading}
        limit={16}
        linkPrefix="/anime"
      />

      {/* 8. Bottom 3-Column Summary Lists (Top Anime, Popular Series, Recently Completed) */}
      {!loading && homeData && (
        <section className="py-6">
          <div className="mx-auto grid max-w-[1440px] gap-4 px-4 md:grid-cols-3 md:px-6">
            {/* Top Anime */}
            <div className="rounded-2xl border border-white/[0.08] bg-[#0c0c0f] p-4">
              <div className="mb-3 flex items-center justify-between">
                <h3 className="text-sm font-bold text-white">Top Anime</h3>
                <div className="flex gap-1">
                  {(["ALL", "TV", "MOVIE"] as const).map((t) => (
                    <button
                      key={t}
                      type="button"
                      onClick={() => setTopTab(t)}
                      className={cn(
                        "rounded px-2 py-0.5 text-[10px] font-bold transition",
                        topTab === t ? "bg-white text-black" : "bg-white/5 text-white/50 hover:text-white",
                      )}
                    >
                      {t}
                    </button>
                  ))}
                </div>
              </div>
              <div className="space-y-2.5">
                {topFiltered.map((item, idx) => (
                  <Link
                    key={item.id}
                    to={`/anime/${item.id}`}
                    className="flex items-center gap-3 rounded-xl p-1.5 transition hover:bg-white/[0.04]"
                  >
                    <span className="w-4 text-xs font-bold text-amber-400">{idx + 1}</span>
                    <img src={item.poster} alt={item.title} className="h-12 w-9 rounded object-cover" />
                    <div className="min-w-0 flex-1">
                      <p className="line-clamp-1 text-xs font-semibold text-white">{item.title}</p>
                      <p className="text-[11px] text-white/45">
                        {item.score ? `★ ${item.score.toFixed(1)} · ` : ""}
                        {item.tvInfo?.showType || "TV"}
                      </p>
                    </div>
                  </Link>
                ))}
              </div>
            </div>

            {/* Popular Series */}
            <div className="rounded-2xl border border-white/[0.08] bg-[#0c0c0f] p-4">
              <div className="mb-3 flex items-center justify-between">
                <h3 className="text-sm font-bold text-white">Popular Series</h3>
                <Sparkles className="h-4 w-4 text-white/40" />
              </div>
              <div className="space-y-2.5">
                {homeData.mostPopular.slice(0, 5).map((item, idx) => (
                  <Link
                    key={item.id}
                    to={`/anime/${item.id}`}
                    className="flex items-center gap-3 rounded-xl p-1.5 transition hover:bg-white/[0.04]"
                  >
                    <span className="w-4 text-xs font-bold text-white/40">{idx + 1}</span>
                    <img src={item.poster} alt={item.title} className="h-12 w-9 rounded object-cover" />
                    <div className="min-w-0 flex-1">
                      <p className="line-clamp-1 text-xs font-semibold text-white">{item.title}</p>
                      <p className="text-[11px] text-white/45">
                        {item.tvInfo?.showType || "TV"}
                        {item.tvInfo?.eps ? ` · ${item.tvInfo.eps} Eps` : ""}
                      </p>
                    </div>
                  </Link>
                ))}
              </div>
            </div>

            {/* Recently Completed */}
            <div className="rounded-2xl border border-white/[0.08] bg-[#0c0c0f] p-4">
              <div className="mb-3 flex items-center justify-between">
                <h3 className="text-sm font-bold text-white">Recently Completed</h3>
                <Clock className="h-4 w-4 text-white/40" />
              </div>
              <div className="space-y-2.5">
                {homeData.latestCompleted.slice(0, 5).map((item, idx) => (
                  <Link
                    key={item.id}
                    to={`/anime/${item.id}`}
                    className="flex items-center gap-3 rounded-xl p-1.5 transition hover:bg-white/[0.04]"
                  >
                    <span className="w-4 text-xs font-bold text-white/40">{idx + 1}</span>
                    <img src={item.poster} alt={item.title} className="h-12 w-9 rounded object-cover" />
                    <div className="min-w-0 flex-1">
                      <p className="line-clamp-1 text-xs font-semibold text-white">{item.title}</p>
                      <p className="text-[11px] text-white/45">
                        {item.score ? `★ ${item.score.toFixed(1)} · ` : ""}
                        {item.tvInfo?.eps ? `${item.tvInfo.eps} Eps` : "Finished"}
                      </p>
                    </div>
                  </Link>
                ))}
              </div>
            </div>
          </div>
        </section>
      )}
    </div>
  );
};

export default Index;

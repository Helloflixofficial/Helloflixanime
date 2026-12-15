import { useEffect, useMemo, useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import {
  Bookmark,
  Calendar,
  Clock,
  LayoutGrid,
  List,
  Loader2,
  Play,
  Search,
  Share2,
  Star,
  ThumbsDown,
  ThumbsUp,
  Tv,
} from "lucide-react";
import { getAniVexaAnimeInfo, type AniVexaAnimeInfo } from "@/services/anilistCatalog";
import {
  getAniVexaEpisodesWithFallback,
  getAniVexaMap,
  getPreferredAudioMode,
  getPreferredProvider,
  type AniVexaEpisode,
  type AniVexaMapData,
  type AniVexaProvider,
} from "@/services/anivexaApi";
import AnimeCard from "@/components/AnimeCard";
import { cn } from "@/lib/utils";
import { useToast } from "@/hooks/use-toast";

const formatCountdown = (airingAt?: number) => {
  if (!airingAt) return null;
  const diff = Math.max(0, airingAt - Math.floor(Date.now() / 1000));
  const days = Math.floor(diff / 86400);
  const hrs = Math.floor((diff % 86400) / 3600);
  const mins = Math.floor((diff % 3600) / 60);
  const secs = diff % 60;
  return {
    days: String(days).padStart(2, "0"),
    hrs: String(hrs).padStart(2, "0"),
    mins: String(mins).padStart(2, "0"),
    secs: String(secs).padStart(2, "0"),
  };
};

export default function AnimeDetails() {
  const { id = "" } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const { toast } = useToast();

  const [info, setInfo] = useState<AniVexaAnimeInfo | null>(null);
  const [mapData, setMapData] = useState<AniVexaMapData | null>(null);
  const [episodes, setEpisodes] = useState<AniVexaEpisode[]>([]);
  const [resolvedProvider, setResolvedProvider] = useState<AniVexaProvider>(getPreferredProvider);
  const preferredAudio = getPreferredAudioMode();
  const [loading, setLoading] = useState(true);
  const [loadingEpisodes, setLoadingEpisodes] = useState(true);
  const [activeTab, setActiveTab] = useState<"overview" | "relations" | "info" | "suggestions">("overview");
  const [showFullSynopsis, setShowFullSynopsis] = useState(false);
  const [epSearch, setEpSearch] = useState("");
  const [epView, setEpView] = useState<"grid" | "list">("grid");
  const [bookmarked, setBookmarked] = useState(false);
  const [tick, setTick] = useState(0);

  useEffect(() => {
    if (!id) return;
    setLoading(true);
    setLoadingEpisodes(true);
    setInfo(null);
    setEpisodes([]);

    getAniVexaAnimeInfo(id)
      .then(setInfo)
      .catch(() => setInfo(null))
      .finally(() => setLoading(false));

    getAniVexaMap(id)
      .then(setMapData)
      .catch(() => setMapData(null));

    getAniVexaEpisodesWithFallback(id, getPreferredProvider(), preferredAudio)
      .then(({ episodes: eps, provider }) => {
        setEpisodes(eps);
        setResolvedProvider(provider);
      })
      .catch(() => setEpisodes([]))
      .finally(() => setLoadingEpisodes(false));
  }, [id]);

  useEffect(() => {
    if (!info?.details.nextAiringEpisode?.airingAt) return;
    const timer = window.setInterval(() => setTick((t) => t + 1), 1000);
    return () => window.clearInterval(timer);
  }, [info?.details.nextAiringEpisode?.airingAt]);

  const countdown = useMemo(() => {
    void tick;
    return formatCountdown(info?.details.nextAiringEpisode?.airingAt);
  }, [info?.details.nextAiringEpisode?.airingAt, tick]);

  const filteredEpisodes = useMemo(() => {
    const q = epSearch.trim().toLowerCase();
    if (!q) return episodes;
    return episodes.filter(
      (ep) => String(ep.number).includes(q) || ep.title.toLowerCase().includes(q),
    );
  }, [episodes, epSearch]);

  const handleShare = () => {
    navigator.clipboard?.writeText(window.location.href);
    toast({ title: "Link copied to clipboard" });
  };

  if (loading) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-black text-white">
        <Loader2 className="h-8 w-8 animate-spin text-white/70" />
      </div>
    );
  }

  if (!info) {
    return (
      <div className="flex min-h-screen flex-col items-center justify-center bg-black px-4 text-center text-white">
        <h1 className="text-2xl font-bold">Anime not found</h1>
        <p className="mt-2 text-sm text-white/50">Could not load details for AniList ID {id}.</p>
        <button
          type="button"
          onClick={() => navigate("/")}
          className="mt-4 rounded-lg bg-white px-4 py-2 text-xs font-bold text-black"
        >
          Back Home
        </button>
      </div>
    );
  }

  const { anime, details, related, suggestions } = info;
  const totalEps = details.episodes || episodes.length;
  const mappings = mapData?.mappings;

  return (
    <div className="min-h-screen overflow-x-hidden bg-background pb-12 text-foreground">
      {/* Top Banner */}
      <div className="relative h-52 w-full overflow-hidden sm:h-72 md:h-88">
        <img
          src={anime.banner || anime.poster}
          alt=""
          aria-hidden="true"
          className="h-full w-full object-cover opacity-55"
        />
        <div className="absolute inset-0 bg-gradient-to-t from-background via-background/60 to-background/30" />
      </div>

      {/* Main Container */}
      <div className="relative z-10 mx-auto -mt-24 max-w-[1360px] px-3 sm:-mt-32 sm:px-4 md:-mt-40 md:px-6">
        <div className="grid gap-6 lg:grid-cols-[240px_1fr]">
          {/* Left Column: Poster + Watch Now + Metadata Card */}
          <aside className="grid gap-4 sm:grid-cols-[180px_1fr] lg:grid-cols-1">
            <div className="space-y-3">
              <img
                src={anime.poster}
                alt={anime.title}
                className="mx-auto aspect-[2/3] w-40 rounded-xl border border-border/50 object-cover shadow-2xl sm:w-full"
              />

              <div className="flex gap-2">
                <Link
                  to={`/anivexa/${id}?provider=${resolvedProvider}&type=${preferredAudio}&ep=${episodes[0]?.number || 1}`}
                  className="flex h-11 flex-1 items-center justify-center gap-2 rounded-xl bg-primary text-sm font-bold text-primary-foreground shadow-lg transition hover:brightness-110"
                >
                  <Play className="h-4 w-4 fill-current" /> Watch Now
                </Link>
                <button
                  type="button"
                  aria-label="Bookmark anime"
                  onClick={() => {
                    setBookmarked((b) => !b);
                    toast({ title: bookmarked ? "Removed from watchlist" : "Added to watchlist" });
                  }}
                  className={cn(
                    "flex h-11 w-11 items-center justify-center rounded-xl border transition",
                    bookmarked
                      ? "border-primary bg-primary text-primary-foreground"
                      : "border-border/50 bg-card/70 text-foreground/80 hover:border-primary/40",
                  )}
                >
                  <Bookmark className={cn("h-4 w-4", bookmarked && "fill-current")} />
                </button>
              </div>
            </div>

            {/* Metadata Box */}
            <div className="rounded-xl border border-border/50 bg-card/60 p-4 text-xs space-y-3 self-start">
              <div>
                <div className="text-white/40">Format</div>
                <div className="mt-0.5 flex items-center gap-1.5 font-semibold text-white">
                  <Tv className="h-3.5 w-3.5 text-white/60" /> {details.format || "TV"}
                </div>
              </div>
              <div>
                <div className="text-white/40">Episodes</div>
                <div className="mt-0.5 font-semibold text-white">
                  {episodes.length || totalEps || "—"} / {totalEps || "?"}
                </div>
              </div>
              <div>
                <div className="text-white/40">Status</div>
                <div className="mt-0.5 font-semibold text-white">{details.status || "—"}</div>
              </div>
              {details.startDate && (
                <div>
                  <div className="text-white/40">Aired Dates</div>
                  <div className="mt-0.5 flex items-center gap-1.5 font-semibold text-white">
                    <Calendar className="h-3.5 w-3.5 text-white/60" />
                    {details.startDate} to {details.endDate || "?"}
                  </div>
                </div>
              )}
              {details.duration && (
                <div>
                  <div className="text-white/40">Duration</div>
                  <div className="mt-0.5 flex items-center gap-1.5 font-semibold text-white">
                    <Clock className="h-3.5 w-3.5 text-white/60" /> {details.duration} min
                  </div>
                </div>
              )}
              {details.studios.length > 0 && (
                <div>
                  <div className="text-white/40">Studios</div>
                  <div className="mt-0.5 font-semibold text-white">{details.studios.join(", ")}</div>
                </div>
              )}
              <div>
                <div className="text-white/40">Trackers</div>
                <div className="mt-1.5 flex gap-1.5">
                  <a
                    href={`https://anilist.co/anime/${id}`}
                    target="_blank"
                    rel="noreferrer"
                    className="rounded border border-white/15 bg-white/5 px-2 py-1 text-[10px] font-bold text-sky-400 hover:bg-white/10"
                  >
                    AL
                  </a>
                  {mappings?.malId && (
                    <a
                      href={`https://myanimelist.net/anime/${mappings.malId}`}
                      target="_blank"
                      rel="noreferrer"
                      className="rounded border border-white/15 bg-white/5 px-2 py-1 text-[10px] font-bold text-blue-400 hover:bg-white/10"
                    >
                      MAL
                    </a>
                  )}
                </div>
              </div>
            </div>
          </aside>

          {/* Right Column: Title, Countdown, Tabs, Synopsis, Episodes */}
          <div className="min-w-0 space-y-6 pt-2 lg:pt-14">
            {/* Title + Badges + Genres */}
            <div>
              <h1 className="text-2xl font-black tracking-tight text-white sm:text-3xl md:text-4xl">
                {anime.title}
              </h1>
              <div className="mt-3 flex flex-wrap items-center gap-2 text-xs">
                {anime.score && (
                  <span className="inline-flex items-center gap-1 rounded-md bg-amber-500/20 px-2 py-1 font-bold text-amber-400">
                    <Star className="h-3 w-3 fill-amber-400" /> {anime.score.toFixed(1)}
                  </span>
                )}
                <span className="rounded-md border border-white/10 bg-white/5 px-2.5 py-1 text-white/80">
                  {details.format || "TV"}
                </span>
                <span className="rounded-md border border-white/10 bg-white/5 px-2.5 py-1 text-white/80">
                  {details.status || "Unknown"}
                </span>
                {totalEps > 0 && (
                  <span className="rounded-md border border-white/10 bg-white/5 px-2.5 py-1 text-white/80">
                    {episodes.length || totalEps} / {totalEps} Eps
                  </span>
                )}
              </div>

              {anime.genres && anime.genres.length > 0 && (
                <div className="mt-2.5 flex flex-wrap gap-1.5">
                  {anime.genres.map((genre) => (
                    <span
                      key={genre}
                      className="rounded-md border border-white/10 bg-[#0c0c0f] px-2.5 py-1 text-[11px] text-white/75"
                    >
                      {genre}
                    </span>
                  ))}
                </div>
              )}

              <div className="mt-3 flex items-center gap-2">
                <div className="inline-flex items-center rounded-lg border border-white/10 bg-[#0c0c0f]">
                  <button type="button" className="flex items-center gap-1 px-2.5 py-1.5 text-xs text-white/70 hover:text-white">
                    <ThumbsUp className="h-3.5 w-3.5" /> 0
                  </button>
                  <span className="h-4 w-px bg-white/10" />
                  <button type="button" className="px-2.5 py-1.5 text-xs text-white/70 hover:text-white">
                    <ThumbsDown className="h-3.5 w-3.5" />
                  </button>
                </div>
                <button
                  type="button"
                  onClick={handleShare}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-white/10 bg-[#0c0c0f] px-3 py-1.5 text-xs text-white/80 hover:border-white/25"
                >
                  <Share2 className="h-3.5 w-3.5" /> Share
                </button>
              </div>
            </div>

            {/* Countdown Banner */}
            {details.nextAiringEpisode && countdown && (
              <div className="flex flex-wrap items-center justify-between gap-4 rounded-xl border border-white/[0.08] bg-[#0c0c0f] px-5 py-3.5">
                <div className="flex items-center gap-3">
                  <div className="flex h-9 w-9 items-center justify-center rounded-full border border-white/10 bg-white/5">
                    <Clock className="h-4 w-4 text-white/70" />
                  </div>
                  <div>
                    <div className="text-sm font-bold text-white">
                      Episode {details.nextAiringEpisode.episode} Airs In
                    </div>
                    <div className="text-xs text-white/45">Don't miss the upcoming release!</div>
                  </div>
                </div>
                <div className="flex items-center gap-2">
                  {(
                    [
                      { label: "DAYS", value: countdown.days },
                      { label: "HRS", value: countdown.hrs },
                      { label: "MINS", value: countdown.mins },
                      { label: "SECS", value: countdown.secs },
                    ] as const
                  ).map((box) => (
                    <div
                      key={box.label}
                      className="flex w-12 flex-col items-center rounded-lg border border-white/10 bg-black/60 py-1.5"
                    >
                      <span className="text-sm font-bold text-white">{box.value}</span>
                      <span className="text-[9px] text-white/40">{box.label}</span>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* Tabs */}
            <div className="flex flex-wrap gap-2 border-b border-white/[0.08] pb-3">
              {(
                [
                  { key: "overview", label: "Overview" },
                  { key: "relations", label: `Seasons & Relations (${related.length})` },
                  { key: "info", label: "Tags & Info" },
                  { key: "suggestions", label: `More Like This (${suggestions.length})` },
                ] as const
              ).map((tab) => (
                <button
                  key={tab.key}
                  type="button"
                  onClick={() => setActiveTab(tab.key)}
                  className={cn(
                    "rounded-lg px-3.5 py-2 text-xs font-semibold transition",
                    activeTab === tab.key
                      ? "bg-white text-black"
                      : "border border-white/10 bg-[#0c0c0f] text-white/65 hover:text-white",
                  )}
                >
                  {tab.label}
                </button>
              ))}
            </div>

            {activeTab === "overview" && (
              <>
                {/* Synopsis */}
                <section className="space-y-2">
                  <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-white/80">
                    <span>✦</span> SYNOPSIS
                  </div>
                  <p
                    className={cn(
                      "text-sm leading-relaxed text-white/70",
                      !showFullSynopsis && "line-clamp-3",
                    )}
                  >
                    {anime.description || "No synopsis available."}
                  </p>
                  {anime.description && anime.description.length > 200 && (
                    <button
                      type="button"
                      onClick={() => setShowFullSynopsis((s) => !s)}
                      className="text-xs font-bold text-white hover:underline"
                    >
                      {showFullSynopsis ? "Show Less" : "Read More"}
                    </button>
                  )}
                </section>

                {/* Episodes Section */}
                <section className="space-y-4">
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div className="flex items-center gap-2">
                      <span className="h-4 w-1 rounded-full bg-white" />
                      <h2 className="text-sm font-bold uppercase tracking-wider text-white">EPISODES</h2>
                    </div>

                    <div className="flex w-full items-center gap-2 sm:w-auto">
                      <div className="relative flex-1 sm:flex-initial">
                        <Search className="absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-muted-foreground" />
                        <input
                          value={epSearch}
                          onChange={(e) => setEpSearch(e.target.value)}
                          placeholder="Search episodes..."
                          className="h-9 w-full rounded-lg border border-border/50 bg-card/60 pl-8 pr-2.5 text-xs text-foreground placeholder:text-muted-foreground focus:border-primary focus:outline-none sm:w-44"
                        />
                      </div>
                      <div className="flex rounded-lg border border-white/10 bg-[#0c0c0f] p-0.5">
                        <button
                          type="button"
                          aria-label="Grid view"
                          onClick={() => setEpView("grid")}
                          className={cn(
                            "rounded p-1.5",
                            epView === "grid" ? "bg-white/15 text-white" : "text-white/45",
                          )}
                        >
                          <LayoutGrid className="h-3.5 w-3.5" />
                        </button>
                        <button
                          type="button"
                          aria-label="List view"
                          onClick={() => setEpView("list")}
                          className={cn(
                            "rounded p-1.5",
                            epView === "list" ? "bg-white/15 text-white" : "text-white/45",
                          )}
                        >
                          <List className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </div>
                  </div>

                  {loadingEpisodes ? (
                    <div className="flex items-center gap-2 py-8 text-xs text-white/50">
                      <Loader2 className="h-4 w-4 animate-spin" /> Loading episodes from AniVexa...
                    </div>
                  ) : filteredEpisodes.length === 0 ? (
                    <p className="py-6 text-xs text-white/50">No episodes found for this title.</p>
                  ) : epView === "grid" ? (
                    <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5">
                      {filteredEpisodes.map((ep) => (
                        <Link
                          key={`${ep.id}-${ep.number}`}
                          to={`/anivexa/${id}?provider=${resolvedProvider}&type=sub&ep=${ep.number}`}
                          className="group overflow-hidden rounded-xl border border-white/[0.08] bg-[#0c0c0f] transition hover:border-white/25"
                        >
                          <div className="relative aspect-video bg-black">
                            <img
                              src={ep.image || anime.banner || anime.poster}
                              alt={ep.title}
                              loading="lazy"
                              className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-105"
                            />
                            <span className="absolute left-2 top-2 rounded bg-black/75 px-1.5 py-0.5 text-[10px] font-bold text-white">
                              Ep {ep.number}
                            </span>
                          </div>
                          <div className="p-2.5">
                            <p className="line-clamp-1 text-xs font-semibold text-white/90 group-hover:text-white">
                              {ep.number}. {ep.title}
                            </p>
                          </div>
                        </Link>
                      ))}
                    </div>
                  ) : (
                    <div className="space-y-2">
                      {filteredEpisodes.map((ep) => (
                        <Link
                          key={`${ep.id}-${ep.number}`}
                          to={`/anivexa/${id}?provider=${resolvedProvider}&type=sub&ep=${ep.number}`}
                          className="flex items-center gap-3 rounded-xl border border-white/[0.08] bg-[#0c0c0f] p-2.5 transition hover:border-white/25"
                        >
                          <img
                            src={ep.image || anime.banner || anime.poster}
                            alt={ep.title}
                            className="h-14 w-24 shrink-0 rounded-lg object-cover"
                          />
                          <div className="min-w-0 flex-1">
                            <p className="line-clamp-1 text-xs font-semibold text-white">
                              {ep.number}. {ep.title}
                            </p>
                            {ep.description && (
                              <p className="mt-0.5 line-clamp-1 text-[11px] text-white/50">{ep.description}</p>
                            )}
                          </div>
                        </Link>
                      ))}
                    </div>
                  )}
                </section>
              </>
            )}

            {activeTab === "relations" && (
              <div className="grid grid-cols-2 gap-3 sm:grid-cols-4 md:grid-cols-5">
                {related.map((item) => (
                  <AnimeCard
                    key={item.id}
                    id={item.id}
                    title={item.title}
                    image={item.poster}
                    rating={item.score}
                    episodes={item.tvInfo?.eps}
                    type={item.category || item.tvInfo?.showType}
                    linkPrefix="/anime"
                  />
                ))}
              </div>
            )}

            {activeTab === "info" && (
              <div className="space-y-4 rounded-xl border border-white/[0.08] bg-[#0c0c0f] p-5 text-xs">
                <div>
                  <span className="text-white/45">Romaji Title:</span>{" "}
                  <span className="text-white">{details.romajiTitle || "—"}</span>
                </div>
                <div>
                  <span className="text-white/45">Native Title:</span>{" "}
                  <span className="text-white">{details.nativeTitle || "—"}</span>
                </div>
                <div>
                  <span className="text-white/45">Popularity:</span>{" "}
                  <span className="text-white">{details.popularity?.toLocaleString() || "—"}</span>
                </div>
                <div>
                  <span className="text-white/45">Favorites:</span>{" "}
                  <span className="text-white">{details.favourites?.toLocaleString() || "—"}</span>
                </div>
                {details.tags.length > 0 && (
                  <div className="flex flex-wrap gap-1.5 pt-2">
                    {details.tags.map((tag) => (
                      <span key={tag} className="rounded bg-white/5 px-2 py-1 text-[11px] text-white/70">
                        #{tag}
                      </span>
                    ))}
                  </div>
                )}
              </div>
            )}

            {activeTab === "suggestions" && (
              <div className="grid grid-cols-2 gap-3 sm:grid-cols-4 md:grid-cols-5">
                {suggestions.map((item) => (
                  <AnimeCard
                    key={item.id}
                    id={item.id}
                    title={item.title}
                    image={item.poster}
                    rating={item.score}
                    episodes={item.tvInfo?.eps}
                    type={item.tvInfo?.showType}
                    linkPrefix="/anime"
                  />
                ))}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}

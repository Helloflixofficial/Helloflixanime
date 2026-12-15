import { Link } from "react-router-dom";
import { Play, Loader2, Search } from "lucide-react";
import type { SearchResult } from "@/hooks/useSearchSuggestions";

interface Props {
  suggestions: SearchResult[];
  isLoading: boolean;
  query: string;
  onSelect: () => void;
}

const SearchSuggestions = ({ suggestions, isLoading, query, onSelect }: Props) => {
  if (query.trim().length < 2) return null;

  return (
    <div className="fixed left-3 right-3 top-16 z-[100] max-h-[70vh] overflow-y-auto rounded-2xl border border-border/60 bg-card/95 shadow-2xl backdrop-blur-xl sm:absolute sm:left-0 sm:right-0 sm:top-full sm:mt-2 sm:min-w-[360px] sm:max-h-[440px]">
      {isLoading && suggestions.length === 0 && (
        <div className="flex items-center justify-center py-8">
          <Loader2 className="h-5 w-5 animate-spin text-primary" />
          <span className="ml-2.5 text-sm text-muted-foreground">Searching...</span>
        </div>
      )}

      {!isLoading && suggestions.length === 0 && (
        <div className="flex flex-col items-center justify-center gap-1.5 py-8 px-4 text-center">
          <Search className="h-5 w-5 text-muted-foreground/50" />
          <p className="text-sm text-muted-foreground">No results found for "{query}"</p>
        </div>
      )}

      <div className="divide-y divide-border/40">
        {suggestions.map((item) => {
          const epCount = item.tvInfo?.eps || item.tvInfo?.sub || item.tvInfo?.dub;
          return (
            <Link
              key={item.id}
              to={`/anime/${item.id}`}
              onClick={onSelect}
              className="group flex items-center gap-3 px-3.5 py-2.5 transition-colors hover:bg-primary/10"
            >
              <img
                src={item.poster || "/placeholder.svg"}
                alt={item.title}
                className="h-16 w-11 shrink-0 rounded-lg border border-border/40 object-cover shadow-sm"
                loading="lazy"
                width={44}
                height={64}
              />
              <div className="min-w-0 flex-1 space-y-1">
                <p className="line-clamp-1 text-sm font-semibold text-foreground transition-colors group-hover:text-primary">
                  {item.title}
                </p>
                <div className="flex flex-wrap items-center gap-1.5 text-[11px] text-muted-foreground">
                  {item.type && (
                    <span className="whitespace-nowrap rounded bg-muted px-1.5 py-0.5 font-medium text-foreground/80">
                      {item.type}
                    </span>
                  )}
                  {epCount ? (
                    <span className="whitespace-nowrap rounded bg-primary/15 px-1.5 py-0.5 font-medium text-primary">
                      {epCount} Eps
                    </span>
                  ) : null}
                </div>
              </div>
              <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-primary/10 text-primary transition-transform group-hover:scale-105 group-hover:bg-primary group-hover:text-primary-foreground">
                <Play className="ml-0.5 h-3.5 w-3.5 fill-current" />
              </div>
            </Link>
          );
        })}
      </div>

      {suggestions.length > 0 && (
        <Link
          to={`/search?q=${encodeURIComponent(query)}`}
          onClick={onSelect}
          className="block border-t border-border/50 bg-background/40 py-3 text-center text-xs font-semibold text-primary transition-colors hover:bg-primary/10"
        >
          View all results for "{query}"
        </Link>
      )}
    </div>
  );
};

export default SearchSuggestions;

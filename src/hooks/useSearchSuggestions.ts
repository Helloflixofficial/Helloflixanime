import { useState, useEffect, useRef } from "react";
import { searchAniListCatalog } from "@/services/anilistCatalog";

export interface SearchResult {
  id: string;
  title: string;
  poster: string;
  type?: string;
  tvInfo?: {
    sub?: number;
    dub?: number;
    eps?: number;
  };
}

export const useSearchSuggestions = (query: string, delay = 400) => {
  const [suggestions, setSuggestions] = useState<SearchResult[]>([]);
  const [isLoading, setIsLoading] = useState(false);
  const abortRef = useRef<AbortController | null>(null);

  useEffect(() => {
    const trimmed = query.trim();
    if (trimmed.length < 2) {
      setSuggestions([]);
      setIsLoading(false);
      return;
    }

    setIsLoading(true);

    const timeout = setTimeout(async () => {
      abortRef.current?.abort();
      abortRef.current = new AbortController();

      try {
        const data = await searchAniListCatalog(trimmed, 1, 8, abortRef.current.signal);
        const results: SearchResult[] = (data?.data || []).slice(0, 8).map((item) => ({
          id: item.id,
          title: item.title,
          poster: item.poster,
          type: item.tvInfo?.showType,
          tvInfo: item.tvInfo,
        }));
        setSuggestions(results);
      } catch {
        // Ignore aborted or failed requests
      } finally {
        setIsLoading(false);
      }
    }, delay);

    return () => clearTimeout(timeout);
  }, [query, delay]);

  return { suggestions, isLoading };
};

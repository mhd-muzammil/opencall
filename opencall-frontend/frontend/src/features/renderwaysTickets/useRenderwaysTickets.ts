import { useEffect, useState } from "react";
import {
  getRenderwaysTicketCounts,
  getRenderwaysTickets,
  type RenderwaysTicketCounts,
  type RenderwaysTicketList,
  type RenderwaysTicketsQuery,
} from "../../lib/renderwaysTicketsApiClient";

/** How soon a new ticket shows up by itself. */
export const REFRESH_MS = 60_000;

interface Answer {
  query: RenderwaysTicketsQuery | null;
  /** From the last try that worked. */
  list: RenderwaysTicketList | null;
  /** ISO: when that was. */
  loadedAt: string | null;
  /** Why the last try failed; null when it worked. */
  error: string | null;
}

export interface RenderwaysTicketsState extends Omit<Answer, "query"> {
  counts: RenderwaysTicketCounts | null;
  isLoading: boolean;
  reload: () => void;
}

/**
 * The Renderways tickets, loaded again every minute while the browser tab is in sight.
 *
 * `query` is what the open tab shows, or null while it is closed and only its count is. The
 * list always belongs to the query asked: a new one empties it at once.
 */
export function useRenderwaysTickets(
  token: string,
  query: RenderwaysTicketsQuery | null,
): RenderwaysTicketsState {
  const [counts, setCounts] = useState<RenderwaysTicketCounts | null>(null);
  const [answer, setAnswer] = useState<Answer | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [reloads, setReloads] = useState(0);

  useEffect(() => {
    const abort = new AbortController();
    let timer: ReturnType<typeof setTimeout> | undefined;
    let isDue = false;

    async function load() {
      setIsLoading(true);
      let list: RenderwaysTicketList | null = null;
      let latest: RenderwaysTicketCounts | null = null;
      let error: string | null = null;
      try {
        list = query && (await getRenderwaysTickets(query, token, abort.signal));
        latest = list ? list.counts : await getRenderwaysTicketCounts(token, abort.signal);
      } catch (caught) {
        error = caught instanceof Error ? caught.message : "Unknown error";
      }
      if (abort.signal.aborted) {
        return;
      }
      if (latest) {
        setCounts(latest);
        setAnswer({ query, list, loadedAt: new Date().toISOString(), error: null });
      } else {
        setAnswer((last) => ({
          ...(last?.query === query ? last : { query, list: null, loadedAt: null }),
          error,
        }));
      }
      setIsLoading(false);
      timer = setTimeout(refresh, REFRESH_MS);
    }

    function refresh() {
      isDue = document.hidden;
      if (!isDue) {
        void load();
      }
    }
    const onVisibilityChange = () => {
      if (isDue) {
        refresh();
      }
    };

    void load();
    document.addEventListener("visibilitychange", onVisibilityChange);
    return () => {
      abort.abort();
      clearTimeout(timer);
      document.removeEventListener("visibilitychange", onVisibilityChange);
    };
  }, [token, query, reloads]);

  const current = answer && answer.query === query ? answer : null;
  return {
    counts,
    list: current?.list ?? null,
    loadedAt: current?.loadedAt ?? null,
    error: current?.error ?? null,
    isLoading,
    reload: () => setReloads((count) => count + 1),
  };
}

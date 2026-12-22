import { useEffect, useState } from "react";
import {
  getWiproCallCounts,
  getWiproCalls,
  type WiproCallList,
  type WiproCallsQuery,
  type WiproCounts,
  type WiproReader,
} from "../../lib/wiproCallsApiClient";

/** How soon a new call shows up by itself. */
export const REFRESH_MS = 60_000;
/** While a link code is asked for or shown: it comes within seconds and lasts minutes. */
export const LINKING_REFRESH_MS = 4_000;

/** WhatsApp is being linked, so the code or its outcome is about to change. */
export const isLinking = (reader: WiproReader | null | undefined): boolean =>
  Boolean(reader && (reader.isLinkRequested || reader.state === "linking" || reader.state === "code"));

interface Answer {
  query: WiproCallsQuery | null;
  /** From the last try that worked. */
  list: WiproCallList | null;
  /** ISO: when that was. */
  loadedAt: string | null;
  /** Why the last try failed; null when it worked. */
  error: string | null;
}

export interface WiproCallsState extends Omit<Answer, "query"> {
  counts: WiproCounts | null;
  isLoading: boolean;
  reload: () => void;
}

/**
 * The Wipro calls, loaded again every minute while the browser tab is in sight, and every few
 * seconds while WhatsApp is being linked.
 *
 * `query` is what the open tab shows, or null while it is closed and only its count is. The
 * list always belongs to the query asked: a new one empties it at once.
 */
export function useWiproCalls(token: string, query: WiproCallsQuery | null): WiproCallsState {
  const [counts, setCounts] = useState<WiproCounts | null>(null);
  const [answer, setAnswer] = useState<Answer | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [reloads, setReloads] = useState(0);

  useEffect(() => {
    const abort = new AbortController();
    let timer: ReturnType<typeof setTimeout> | undefined;
    let isDue = false;

    async function load() {
      setIsLoading(true);
      let list: WiproCallList | null = null;
      let latest: WiproCounts | null = null;
      let error: string | null = null;
      try {
        list = query && (await getWiproCalls(query, token, abort.signal));
        latest = list ? list.counts : await getWiproCallCounts(token, abort.signal);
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
      timer = setTimeout(refresh, isLinking(list?.reader) ? LINKING_REFRESH_MS : REFRESH_MS);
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

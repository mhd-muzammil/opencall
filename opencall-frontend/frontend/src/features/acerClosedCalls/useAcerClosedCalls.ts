import { useEffect, useState } from "react";
import { getAcerClosedCalls, type AcerClosedCalls } from "../../lib/acerClosedCallsApiClient";

interface Answer {
  data: AcerClosedCalls | null;
  error: string | null;
}

export interface AcerClosedCallsState extends Answer {
  /** ASP codes this login may see. No period changes them, so they stay while one loads. */
  regionCodes: readonly string[];
  reload: () => void;
}

const WAITING: Answer = { data: null, error: null };

/**
 * The closed Acer calls of a period, fetched again when the period or `reloadOn` changes.
 *
 * What comes back always belongs to the period asked for: a new period empties `data` at
 * once, so no number can stand under a period it was not counted for. `waitMs` is for dates
 * being typed, where every key press makes another period.
 */
export function useAcerClosedCalls(
  token: string,
  { from, to }: { from: string; to: string },
  waitMs: number,
  reloadOn: unknown,
): AcerClosedCallsState {
  const [answer, setAnswer] = useState<(Answer & { from: string; to: string }) | null>(null);
  const [regionCodes, setRegionCodes] = useState<readonly string[]>([]);
  const [reloads, setReloads] = useState(0);

  useEffect(() => {
    const abort = new AbortController();
    const timer = setTimeout(async () => {
      let next: Answer;
      try {
        next = { data: await getAcerClosedCalls(token, { from, to }, abort.signal), error: null };
      } catch (caught) {
        next = { data: null, error: caught instanceof Error ? caught.message : "Unknown error" };
      }
      if (abort.signal.aborted) {
        return;
      }
      setAnswer({ from, to, ...next });
      if (next.data) {
        setRegionCodes(next.data.regions.map((region) => region.code));
      }
    }, waitMs);
    return () => {
      clearTimeout(timer);
      abort.abort();
    };
  }, [token, from, to, waitMs, reloadOn, reloads]);

  const { data, error } = answer?.from === from && answer.to === to ? answer : WAITING;
  return {
    data,
    error,
    regionCodes,
    reload: () => {
      setAnswer(null);
      setReloads((count) => count + 1);
    },
  };
}

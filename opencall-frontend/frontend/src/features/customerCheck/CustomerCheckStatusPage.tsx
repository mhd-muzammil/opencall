import { useEffect, useState } from "react";
import {
  searchCustomerCheck,
  type CustomerCheckSearchResult,
} from "../../lib/customerCheckApiClient";
import { CustomerCheckCallView } from "./CustomerCheckCallView";
import { countOf, formatDay, formatMoment } from "./customerCheckFormat";
import { CallTable, LinkButton, settle, type Load } from "./customerCheckParts";

/**
 * Customer Check Status: one box to find a call by WO, Case ID, phone, name, email or serial
 * number, and one page with everything known about it. Nothing here can be changed.
 */

const TYPING_PAUSE_MS = 400;
/** The API asks for at least this many letters or digits. */
const MIN_SEARCH_LENGTH = 3;

const lettersIn = (text: string): number => text.replace(/[^\p{L}\p{N}]/gu, "").length;

export function CustomerCheckStatusPage({
  token,
  seesAllRegions,
}: Readonly<{ token: string; seesAllRegions: boolean }>) {
  const [text, setText] = useState("");
  /** What is being searched for. A new object searches again, even for the same text. */
  const [asked, setAsked] = useState<{ text: string } | null>(null);
  const [found, setFound] = useState<Load<CustomerCheckSearchResult> | null>(null);
  /** The calls opened one from another; the last one is on screen. */
  const [opened, setOpened] = useState<readonly string[]>([]);

  const wanted = lettersIn(text) >= MIN_SEARCH_LENGTH ? text.trim() : "";

  useEffect(() => {
    if (!wanted) {
      setAsked(null);
      return;
    }
    const timer = setTimeout(
      () => setAsked((current) => (current?.text === wanted ? current : { text: wanted })),
      TYPING_PAUSE_MS,
    );
    return () => clearTimeout(timer);
  }, [wanted]);

  useEffect(() => {
    setOpened([]);
    if (!asked) {
      setFound(null);
      return;
    }
    const controller = new AbortController();
    setFound({ state: "loading" });
    void settle(searchCustomerCheck(token, asked.text, controller.signal)).then((result) => {
      if (controller.signal.aborted) {
        return;
      }
      setFound(result);
      // A search with one answer is a question about that call.
      const [first, ...others] = result.state === "ready" ? result.data.results : [];
      if (first && others.length === 0) {
        setOpened([first.ticketId]);
      }
    });
    return () => controller.abort();
  }, [token, asked]);

  const current = opened.at(-1);
  const previous = opened.at(-2);
  const hasList = found?.state === "ready" && found.data.results.length > 1;

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 16, minWidth: 0 }}>
      <form
        onSubmit={(event) => {
          event.preventDefault();
          if (wanted) {
            setAsked({ text: wanted });
          }
        }}
        style={{ display: "flex", flexWrap: "wrap", gap: 10 }}
      >
        <input
          type="search"
          value={text}
          onChange={(event) => setText(event.target.value)}
          placeholder="WO, Case ID, phone, customer name, email or serial number"
          aria-label="Find a call"
          autoComplete="off"
          autoFocus
          style={{ flex: "1 1 260px", width: "auto", minHeight: 44 }}
        />
        <button type="submit" disabled={!wanted} style={{ minHeight: 44 }}>
          Search
        </button>
      </form>

      {current ? (
        <>
          {previous || hasList ? (
            <div>
              <LinkButton onClick={() => setOpened((calls) => calls.slice(0, -1))}>
                ← Back to {previous ?? "the results"}
              </LinkButton>
            </div>
          ) : null}
          <CustomerCheckCallView
            key={current}
            token={token}
            ticketId={current}
            onOpenCall={(ticketId) => setOpened((calls) => [...calls, ticketId])}
          />
        </>
      ) : found ? (
        <SearchResults
          found={found}
          text={asked?.text ?? ""}
          seesAllRegions={seesAllRegions}
          onOpen={(ticketId) => setOpened([ticketId])}
        />
      ) : (
        <p className="muted">
          {text.trim() && !wanted
            ? `Type at least ${MIN_SEARCH_LENGTH} letters or numbers.`
            : "Find a call to see whether it is open or closed, where it is waiting, and everything that happened on it."}
        </p>
      )}
    </div>
  );
}

function SearchResults({
  found,
  text,
  seesAllRegions,
  onOpen,
}: Readonly<{
  found: Load<CustomerCheckSearchResult>;
  text: string;
  seesAllRegions: boolean;
  onOpen: (ticketId: string) => void;
}>) {
  if (found.state === "loading") {
    return <p className="muted">Searching…</p>;
  }
  if (found.state === "failed") {
    return (
      <div className="adminError" role="alert">
        The search did not work. {found.message}
      </div>
    );
  }

  const { report, results, total, olderReportsSkipped } = found.data;
  if (!report) {
    return <p className="muted">There is no report to search yet.</p>;
  }
  if (results.length === 0) {
    return (
      <div>
        <p style={{ margin: "0 0 6px", fontWeight: 700 }}>
          No call found for “{text}”{seesAllRegions ? "" : " in your region"}.
        </p>
        <p className="muted" style={{ margin: 0 }}>
          {olderReportsSkipped
            ? "Older reports could not be searched in time. Please try again."
            : "Phone numbers, names and emails are looked up in the latest report. A call that is no longer in it can be found by its full WO, Case ID or serial number."}
        </p>
      </div>
    );
  }
  return (
    <>
      <p className="muted" style={{ margin: 0 }}>
        {total > results.length
          ? `Showing the first ${results.length} of ${countOf(total, "call")}. Type more to narrow it down.`
          : `${countOf(total, "call")} found.`}{" "}
        Latest report: {formatDay(report.date)}, made {formatMoment(report.madeAt)}.
      </p>
      <CallTable calls={results} matchHeading="Matched on" onOpen={onOpen} />
    </>
  );
}

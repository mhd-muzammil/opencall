import { useState, type ReactNode } from "react";

/**
 * A message as a call shows it. A sheet posted in Wipro-Bank Project is a call a row (23 Dec
 * 2026: 21 rows in one message), so a call shows its own row of it, and the whole message only
 * when asked. Any other message is shown whole, as before.
 */
export function WiproMessageText({ text, ticketId }: Readonly<{ text: string; ticketId: string }>) {
  const [isWhole, setIsWhole] = useState(false);
  const own = rowsOfCall(text, ticketId);
  if (!own) {
    return <Words>{text || "—"}</Words>;
  }
  return (
    <>
      <Words>{isWhole ? text : own.rows.join("\n")}</Words>
      <button
        type="button"
        className="ccBtn ccSm"
        style={{ marginTop: 6 }}
        aria-expanded={isWhole}
        onClick={() => setIsWhole((whole) => !whole)}
      >
        {isWhole ? "Show only this call's row" : `Show the whole message (${own.total} rows)`}
      </button>
    </>
  );
}

/** A row of a sheet has so many cells at least; a line of a form ("Ticket Id :⇥INC-…") has two. */
const MIN_CELLS = 4;

/** A line's cells: TAB separated, or two spaces or more apart when the TABs became spaces. */
const cellsOf = (line: string): string[] =>
  line
    .split(/\t| {2,}/)
    .map((cell) => cell.trim())
    .filter(Boolean);

/**
 * The rows of a sheet that are about one call: those where its number is a cell of its own.
 * null when the message is not a sheet of two rows or more, or has no row of the call: then all
 * of it is about the call.
 */
export function rowsOfCall(text: string, ticketId: string): { rows: string[]; total: number } | null {
  const wanted = ticketId.trim().toUpperCase();
  const sheetRows = text.split(/\r?\n/).filter((line) => cellsOf(line).length >= MIN_CELLS);
  if (!wanted || sheetRows.length < 2) {
    return null;
  }
  const rows = sheetRows.filter((line) => cellsOf(line).some((cell) => cell.toUpperCase() === wanted));
  return rows.length > 0 && rows.length < sheetRows.length ? { rows, total: sheetRows.length } : null;
}

/** Text as it was typed, line breaks included. */
const Words = ({ children }: Readonly<{ children: ReactNode }>) => (
  <p style={{ margin: "4px 0 0", whiteSpace: "pre-wrap", overflowWrap: "anywhere" }}>{children}</p>
);

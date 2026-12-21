import type { CSSProperties, ReactNode } from "react";
import type { CustomerCheckListItem } from "../../lib/customerCheckApiClient";
import { formatDate, formatDay, stateChip, statusSummary, type Chip } from "./customerCheckFormat";

/** The small pieces the search results and a call's details are both built from. */

/** Something being loaded from the API. */
export type Load<T> =
  | { state: "loading" }
  | { state: "failed"; message: string }
  | { state: "ready"; data: T };

/** Never rejects: a failure is something to show, like any other answer. */
export async function settle<T>(work: Promise<T>): Promise<Load<T>> {
  try {
    return { state: "ready", data: await work };
  } catch (error) {
    return { state: "failed", message: error instanceof Error ? error.message : "Unknown error" };
  }
}

export function Tag({ chip }: Readonly<{ chip: Chip }>) {
  return (
    <span className={`adminTag ${chip.tone}`} style={{ marginLeft: 0 }}>
      {chip.text}
    </span>
  );
}

/** A button that reads as a link; the app's own buttons are solid blocks. */
export function LinkButton({
  onClick,
  disabled = false,
  children,
}: Readonly<{ onClick?: (() => void) | undefined; disabled?: boolean; children: ReactNode }>) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      style={{
        minHeight: 0,
        padding: 0,
        background: "transparent",
        color: "var(--accent)",
        textAlign: "left",
      }}
    >
      {children}
    </button>
  );
}

/**
 * A table, and the only thing on the page that may scroll sideways: it does so on a screen
 * narrower than `minWidth`, below which its columns would be too thin to read.
 */
export function TableBox({
  minWidth,
  children,
}: Readonly<{ minWidth: number; children: ReactNode }>) {
  return (
    <div
      style={{
        overflowX: "auto",
        minWidth: 0,
        maxWidth: "100%",
        border: "1px solid var(--border)",
        borderRadius: 10,
      }}
    >
      <table style={{ width: "100%", minWidth, borderCollapse: "collapse", fontSize: 13 }}>
        {children}
      </table>
    </div>
  );
}

const headCell: CSSProperties = {
  padding: "10px 12px",
  textAlign: "left",
  fontSize: 11,
  fontWeight: 700,
  textTransform: "uppercase",
  color: "var(--muted)",
  background: "var(--background)",
  borderBottom: "1px solid var(--border)",
  whiteSpace: "nowrap",
};

export function TableHead({ headings }: Readonly<{ headings: readonly string[] }>) {
  return (
    <thead>
      <tr>
        {headings.map((heading) => (
          <th key={heading} style={headCell}>
            {heading}
          </th>
        ))}
      </tr>
    </thead>
  );
}

export const bodyCell: CSSProperties = {
  padding: "10px 12px",
  verticalAlign: "top",
  // The app's own table cells never wrap, which would push the last columns out of sight.
  whiteSpace: "normal",
  borderBottom: "1px solid var(--border)",
};
const oneLine: CSSProperties = { ...bodyCell, whiteSpace: "nowrap" };
const second: CSSProperties = { fontSize: 12, color: "var(--muted)" };

/** Calls to pick from: search results, or the other calls of the one on screen. */
export function CallTable({
  calls,
  matchHeading,
  onOpen,
}: Readonly<{
  calls: readonly CustomerCheckListItem[];
  matchHeading: string;
  onOpen: (ticketId: string) => void;
}>) {
  return (
    <TableBox minWidth={900}>
      <TableHead
        headings={[
          "WO / Case",
          "Status",
          "Customer",
          "Product",
          "Contact",
          "Region",
          "Created",
          matchHeading,
        ]}
      />
      <tbody>
        {calls.map((call) => (
          <tr
            key={call.ticketId}
            onClick={() => onOpen(call.ticketId)}
            style={{ cursor: "pointer" }}
          >
            <td style={oneLine}>
              {/* The keyboard's way in. Its click reaches the row, which opens the call. */}
              <LinkButton>{call.ticketId}</LinkButton>
              <div style={second}>{call.caseId}</div>
            </td>
            <td style={bodyCell}>
              <Tag chip={stateChip(call.status.state)} />
              <div style={{ ...second, marginTop: 4 }}>{statusSummary(call.status)}</div>
              {call.lastSeen ? (
                <div style={second}>Last in the report of {formatDay(call.lastSeen)}</div>
              ) : null}
            </td>
            <td style={bodyCell}>
              <strong>{call.customerName || "-"}</strong>
              {call.accountName && call.accountName !== call.customerName ? (
                <div style={second}>{call.accountName}</div>
              ) : null}
            </td>
            <td style={bodyCell}>
              {call.product || "-"}
              {call.serial ? <div style={second}>{call.serial}</div> : null}
            </td>
            <td style={oneLine}>
              {call.phone || "-"}
              {call.email ? <div style={second}>{call.email}</div> : null}
            </td>
            <td style={bodyCell}>
              {call.region || "-"}
              {call.brand === "HP" ? null : <div style={second}>{call.brand}</div>}
            </td>
            <td style={oneLine}>{formatDate(call.createdAt) || "-"}</td>
            <td style={bodyCell}>{call.matchedOn.join(", ")}</td>
          </tr>
        ))}
      </tbody>
    </TableBox>
  );
}

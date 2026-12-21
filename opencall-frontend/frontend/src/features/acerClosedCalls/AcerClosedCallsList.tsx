import { useState, type CSSProperties } from "react";
import type { AcerClosedCall } from "../../lib/acerClosedCallsApiClient";
import { formatMoment } from "../customerCheck/customerCheckFormat";
import { getRowRegionName } from "../dashboard/components/closedCalls/rowFields";
import { formatNumber } from "../dashboard/utils";
import { isCancelled } from "./acerClosedCalls";

const PAGE_SIZE = 100;

/** `.ccTable` keeps every cell on one line, which long names and sentences do not fit. */
const WRAPPED: CSSProperties = {
  whiteSpace: "normal",
  overflowWrap: "break-word",
  minWidth: 180,
  maxWidth: 320,
};

/**
 * The closed calls themselves, a page at a time. The columns stand in this order so that a
 * laptop screen shows how each call was closed without scrolling the table sideways.
 */
export function AcerClosedCallsList({
  calls,
  total,
  missing,
  emptyText,
  search,
  setSearch,
  listKey,
}: Readonly<{
  /** The period's and region's calls that match the search. */
  calls: readonly AcerClosedCall[];
  /** Every closed call of the period and region, the search left out. */
  total: number;
  /** How many of those were not sent to the page, so cannot be listed. */
  missing: number;
  /** What to say when nothing closed at all. */
  emptyText: string;
  search: string;
  setSearch: (search: string) => void;
  /** Changes with the period and the region. */
  listKey: string;
}>) {
  const searched = search.trim();

  // A page number only means something in the list it was picked in.
  const list = `${listKey}|${searched}`;
  const [picked, setPicked] = useState({ list, page: 0 });
  const pageCount = Math.max(1, Math.ceil(calls.length / PAGE_SIZE));
  const page = picked.list === list ? Math.min(picked.page, pageCount - 1) : 0;
  const start = page * PAGE_SIZE;

  return (
    <div className="ccCard">
      <div className="ccLedgerHead">
        <h2>Closed Acer calls</h2>
        <input
          type="search"
          value={search}
          onChange={(event) => setSearch(event.target.value)}
          placeholder="Search case, customer, phone, serial, engineer…"
          aria-label="Search closed Acer calls"
        />
        <span className="ccCnt">
          {searched ? (
            <>
              <b>{formatNumber(calls.length)}</b> matching of {formatNumber(total)} in period
            </>
          ) : (
            <>
              <b>{formatNumber(total)}</b> in period
            </>
          )}
        </span>
      </div>

      {missing > 0 && (
        <p className="ccSubline ccWarnText">
          The list has the last {formatNumber(total - missing)} of these {formatNumber(total)}{" "}
          calls. Pick a shorter period to list, search or export the older ones.
        </p>
      )}

      <div className="ccTbl">
        <table className="ccTable">
          <thead>
            <tr>
              <th>#</th>
              <th>Case ID</th>
              <th>ASP / Region</th>
              <th>Customer</th>
              <th>Model / Serial No</th>
              <th>Closed on / by</th>
              <th>Closing status</th>
              <th>Engineer</th>
              <th>Problem</th>
              <th>Remarks</th>
            </tr>
          </thead>
          <tbody>
            {calls.length === 0 ? (
              <tr>
                <td colSpan={10} className="ccEmpty">
                  {searched ? `No closed Acer call matches “${searched}”.` : emptyText}
                </td>
              </tr>
            ) : (
              calls.slice(start, start + PAGE_SIZE).map((call, index) => (
                <tr key={call.ticketId}>
                  <td className="ccMuted">{start + index + 1}</td>
                  <td>{call.caseId}</td>
                  <td>
                    {getRowRegionName(call.regionCode)}
                    <div className="ccSubline">{call.regionCode}</div>
                  </td>
                  <td style={WRAPPED}>
                    {call.customerName || "—"}
                    <div className="ccSubline ccInk2">
                      {[call.phone, call.altPhone].filter(Boolean).join(", ")}
                    </div>
                  </td>
                  <td>
                    {call.model || "—"}
                    <div className="ccSubline ccInk2">{call.serial}</div>
                  </td>
                  <td>
                    {formatMoment(call.closedAt)}
                    {call.closedBy && <div className="ccSubline ccInk2">by {call.closedBy}</div>}
                  </td>
                  <td>
                    <span className={`ccSt ${isCancelled(call) ? "ccCan" : "ccClosed"}`}>
                      {call.closedStatus || "Closed"}
                    </span>
                  </td>
                  <td>{call.engineer || "—"}</td>
                  <td style={WRAPPED}>{call.problem || "—"}</td>
                  <td style={WRAPPED}>{call.remarks || "—"}</td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>

      {pageCount > 1 && (
        <div className="ccPager">
          <button
            type="button"
            className="ccBtn ccSm"
            disabled={page === 0}
            onClick={() => setPicked({ list, page: page - 1 })}
          >
            Previous
          </button>
          <span>
            Page {page + 1} of {formatNumber(pageCount)} · {PAGE_SIZE} per page
          </span>
          <button
            type="button"
            className="ccBtn ccSm"
            disabled={page === pageCount - 1}
            onClick={() => setPicked({ list, page: page + 1 })}
          >
            Next
          </button>
        </div>
      )}
    </div>
  );
}

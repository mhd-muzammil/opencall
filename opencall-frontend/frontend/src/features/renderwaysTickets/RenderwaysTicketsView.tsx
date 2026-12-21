import { useEffect, useRef, useState, type CSSProperties, type Ref } from "react";
import { DebouncedSearchInput } from "../../components/DebouncedSearchInput";
import type {
  RenderwaysTicketRow,
  RenderwaysTicketsQuery,
} from "../../lib/renderwaysTicketsApiClient";
import { formatClock, formatDate } from "../customerCheck/customerCheckFormat";
import { formatNumber } from "../dashboard/utils";
import { humanize, PriorityTag, StatusTag } from "../ticketing/ticketingUi";
import { RenderwaysTicketDetails } from "./RenderwaysTicketDetails";
import { categoryName, deviceName, phoneOf, placeOf } from "./renderwaysTickets";
import type { RenderwaysTicketsState } from "./useRenderwaysTickets";

/** Every key press would otherwise be a search of its own in Renderways. */
const TYPING_PAUSE_MS = 400;

const VIEWS = [
  { view: "open", label: "Open", empty: "There is no open Renderways ticket." },
  { view: "closed", label: "Closed", empty: "No Renderways ticket has been closed yet." },
  { view: "all", label: "All", empty: "No ticket has been raised in Renderways yet." },
] as const;

/** `.ccTable` keeps every cell on one line, which long names and sentences do not fit. */
const WRAPPED: CSSProperties = {
  whiteSpace: "normal",
  overflowWrap: "break-word",
  minWidth: 110,
  maxWidth: 260,
};

const LINK: CSSProperties = { color: "var(--accent)", fontWeight: 600 };

/**
 * The Renderways Ticket tab: every ticket raised in the Renderways website and app, and the
 * details of the one that is clicked. View only.
 */
export function RenderwaysTicketsView({
  token,
  tickets,
  query,
  setQuery,
}: Readonly<{
  token: string;
  tickets: RenderwaysTicketsState;
  query: RenderwaysTicketsQuery;
  setQuery: (query: RenderwaysTicketsQuery) => void;
}>) {
  const { counts, list, loadedAt, error, isLoading, reload } = tickets;
  /** The ticket on screen, or the last one that was. */
  const [ticketId, setTicketId] = useState("");
  const [isTicketOpen, setIsTicketOpen] = useState(false);

  // Coming back from a ticket, the list stands at its row again.
  const lastOpened = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    if (!isTicketOpen) {
      lastOpened.current?.focus();
    }
  }, [isTicketOpen]);

  if (isTicketOpen) {
    return (
      <RenderwaysTicketDetails
        token={token}
        ticketId={ticketId}
        updatedAt={list?.tickets.find((ticket) => ticket.id === ticketId)?.updatedAt ?? ""}
        onBack={() => setIsTicketOpen(false)}
      />
    );
  }

  const search = query.search.trim();
  const totals = counts && { ...counts, all: counts.open + counts.closed };

  return (
    <div className="closedCalls" style={{ padding: 0 }}>
      <div className="ccCard">
        <div className="ccLedgerHead">
          <div className="ccSeg" role="group" aria-label="Tickets to show">
            {VIEWS.map(({ view, label }) => (
              <button
                key={view}
                type="button"
                aria-pressed={query.view === view}
                className={query.view === view ? "ccOn" : ""}
                onClick={() => setQuery({ ...query, view, page: 1 })}
              >
                {label} {totals && formatNumber(totals[view])}
              </button>
            ))}
          </div>
          <DebouncedSearchInput
            type="search"
            value={query.search}
            delay={TYPING_PAUSE_MS}
            onDebouncedChange={(value) => {
              // It also reports the same words again when the box is left.
              if (value !== query.search) {
                setQuery({ ...query, search: value, page: 1 });
              }
            }}
            placeholder="Search ticket no, problem, customer name or phone…"
            aria-label="Search Renderways tickets"
          />
          <span className="ccCnt">
            {list && search && `${list.tickets.length} found · `}
            {loadedAt && `Updated ${formatClock(loadedAt)} `}
            <button type="button" className="ccBtn ccSm" disabled={isLoading} onClick={reload}>
              {isLoading ? "Loading…" : "Refresh"}
            </button>
          </span>
        </div>

        <p className="ccSubline ccInk2" style={{ margin: "0 0 10px" }}>
          Tickets raised in the Renderways website and app. View only: they are assigned and
          closed in Renderways.
        </p>
        {error && (
          <p className="ccError" role="alert">
            {list ? "These tickets could not be updated." : "The Renderways tickets could not be loaded."}{" "}
            {error}
          </p>
        )}
        {list?.more && (
          <p className="ccSubline ccWarnText">
            Too many tickets match to list them all. Type more to narrow the search.
          </p>
        )}

        {list ? (
          <div className="ccTbl">
            {/* The records table's own rule would give every column the same width. */}
            <table className="ccTable" style={{ tableLayout: "auto", minWidth: "100%" }}>
              <thead>
                <tr>
                  <th>Ticket</th>
                  <th>Raised</th>
                  <th>Customer</th>
                  <th>Place</th>
                  <th>Device</th>
                  <th>Problem</th>
                  <th>Priority</th>
                  <th>Status</th>
                  <th>Technician</th>
                </tr>
              </thead>
              <tbody>
                {list.tickets.map((ticket) => (
                  <TicketRow
                    key={ticket.id}
                    ticket={ticket}
                    buttonRef={ticket.id === ticketId ? lastOpened : null}
                    onOpen={() => {
                      setTicketId(ticket.id);
                      setIsTicketOpen(true);
                    }}
                  />
                ))}
                {list.tickets.length === 0 && (
                  <tr>
                    <td colSpan={9} className="ccEmpty">
                      {search
                        ? `No ${query.view === "all" ? "" : `${query.view} `}ticket matches “${search}”. `
                        : VIEWS.find(({ view }) => view === query.view)?.empty}
                      {search && query.view !== "all" && (
                        <button
                          type="button"
                          style={LINK}
                          onClick={() => setQuery({ ...query, view: "all", page: 1 })}
                        >
                          Look in all tickets
                        </button>
                      )}
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        ) : (
          !error && (
            <div className="ccLoading" role="status">
              Loading the Renderways tickets…
            </div>
          )
        )}

        {list && list.pages > 1 && (
          <div className="ccPager">
            <button
              type="button"
              className="ccBtn ccSm"
              disabled={list.page === 1}
              onClick={() => setQuery({ ...query, page: list.page - 1 })}
            >
              Previous
            </button>
            <span>
              Page {list.page} of {formatNumber(list.pages)}
            </span>
            <button
              type="button"
              className="ccBtn ccSm"
              disabled={list.page === list.pages}
              onClick={() => setQuery({ ...query, page: list.page + 1 })}
            >
              Next
            </button>
          </div>
        )}
      </div>
    </div>
  );
}

function TicketRow({
  ticket,
  buttonRef,
  onOpen,
}: Readonly<{
  ticket: RenderwaysTicketRow;
  buttonRef: Ref<HTMLButtonElement>;
  onOpen: () => void;
}>) {
  const { device } = ticket;
  const name = deviceName(device);
  return (
    <tr className="ccClick" onClick={onOpen}>
      <td>
        {/* The keyboard's way in. Its click reaches the row, which opens the ticket. */}
        <button ref={buttonRef} type="button" style={LINK}>
          {ticket.ticketNumber}
        </button>
        <div className="ccSubline ccInk2">{humanize(ticket.serviceMode)}</div>
      </td>
      <td>
        {formatDate(ticket.createdAt)}
        <div className="ccSubline ccInk2">{formatClock(ticket.createdAt)}</div>
      </td>
      <td style={WRAPPED}>
        {ticket.customerName || "—"}
        <div className="ccSubline ccInk2">{phoneOf(ticket.customerPhone)}</div>
      </td>
      <td>{placeOf(ticket.location) || "—"}</td>
      <td style={WRAPPED}>
        {name || device.type || "—"}
        <div className="ccSubline ccInk2">
          {[name && device.type, device.serialNumber].filter(Boolean).join(" · ")}
        </div>
      </td>
      <td style={WRAPPED}>
        {ticket.subject}
        <div className="ccSubline ccInk2">{categoryName(ticket.category)}</div>
      </td>
      <td>
        <PriorityTag priority={ticket.priority} />
      </td>
      <td>
        <StatusTag status={ticket.status} />
        {ticket.isOverdue && (
          <div style={{ marginTop: 4 }}>
            <span className="adminTag bad">Overdue</span>
          </div>
        )}
      </td>
      <td style={WRAPPED}>{ticket.technicianName || "Not assigned"}</td>
    </tr>
  );
}

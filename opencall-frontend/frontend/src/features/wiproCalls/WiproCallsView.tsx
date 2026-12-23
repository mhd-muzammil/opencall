import { useEffect, useRef, useState, type CSSProperties, type Ref } from "react";
import { DebouncedSearchInput } from "../../components/DebouncedSearchInput";
import type { StatusGroup } from "../../components/RTPLStatusDropdown";
import type { DropdownEngineer } from "../../lib/api/types";
import type {
  WiproCallRow,
  WiproCallsQuery,
  WiproMessage,
} from "../../lib/wiproCallsApiClient";
import { formatClock, formatDate } from "../customerCheck/customerCheckFormat";
import { formatNumber } from "../dashboard/utils";
import type { WiproCallsState } from "./useWiproCalls";
import { WiproCallDetails } from "./WiproCallDetails";
import { WiproReaderNotice } from "./WiproReaderNotice";
import { kindName, shortText } from "./wiproCalls";

/** As the backend lists them. */
const PAGE_SIZE = 50;

/** Every key press would otherwise be a search of its own. */
const TYPING_PAUSE_MS = 400;

const VIEWS = [
  { view: "open", label: "Open", empty: "There is no open Wipro call." },
  { view: "closed", label: "Closed", empty: "No Wipro call has been closed yet." },
  { view: "all", label: "All", empty: "No call has come from the Wipro groups yet." },
  {
    view: "messages",
    label: "Other messages",
    empty: "Every message in the Wipro groups names a ticket.",
  },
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
 * The Wipro tab: the calls raised in the two Wipro WhatsApp groups, with the engineer, status
 * and remarks given to them here, and the messages that name no ticket.
 */
export function WiproCallsView({
  token,
  calls,
  query,
  setQuery,
  engineers,
  statusGroups,
}: Readonly<{
  token: string;
  calls: WiproCallsState;
  query: WiproCallsQuery;
  setQuery: (query: WiproCallsQuery) => void;
  engineers: readonly DropdownEngineer[];
  statusGroups: readonly StatusGroup[];
}>) {
  const { counts, list, loadedAt, error, isLoading, reload } = calls;
  /** The call on screen, or the last one that was. */
  const [callId, setCallId] = useState("");
  const [isCallOpen, setIsCallOpen] = useState(false);

  // Coming back from a call, the list stands at its row again.
  const lastOpened = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    if (!isCallOpen) {
      lastOpened.current?.focus();
    }
  }, [isCallOpen]);

  if (isCallOpen) {
    const row = list?.calls.find((call) => call.id === callId);
    // A call somebody worked on is kept when no message names it any more, and then the list
    // gives it no last message.
    const last: WiproMessage | null = row?.lastMessage ?? null;
    return (
      <WiproCallDetails
        token={token}
        callId={callId}
        // Loaded again when the list behind it shows that something changed.
        version={row ? `${row.messageCount} ${last?.id ?? ""} ${last?.text ?? ""}` : ""}
        engineers={engineers}
        statusGroups={statusGroups}
        onSaved={reload}
        onBack={() => setIsCallOpen(false)}
      />
    );
  }

  const search = query.search.trim();
  const totals = counts && { ...counts, all: counts.open + counts.closed };
  const isMessages = query.view === "messages";
  const found = list && (isMessages ? list.messages.length : list.calls.length);

  return (
    <div className="closedCalls" style={{ padding: 0 }}>
      <div className="ccCard">
        <div className="ccLedgerHead">
          <div className="ccSeg" role="group" aria-label="Calls to show">
            {VIEWS.map(({ view, label }) => (
              <button
                key={view}
                type="button"
                aria-pressed={query.view === view}
                className={query.view === view ? "ccOn" : ""}
                onClick={() => setQuery({ ...query, view, page: 1 })}
              >
                {label} {totals && view !== "messages" && formatNumber(totals[view])}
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
            placeholder={
              isMessages
                ? "Search the words or who wrote them…"
                : "Search ticket no, engineer, status, remarks or message…"
            }
            aria-label="Search Wipro calls"
          />
          <span className="ccCnt">
            {list &&
              search &&
              `${list.pages > 1 ? `Over ${formatNumber((list.pages - 1) * PAGE_SIZE)}` : formatNumber(found ?? 0)} found · `}
            {loadedAt && `Updated ${formatClock(loadedAt)} `}
            <button type="button" className="ccBtn ccSm" disabled={isLoading} onClick={reload}>
              {isLoading ? "Loading…" : "Refresh"}
            </button>
          </span>
        </div>

        <p className="ccSubline ccInk2" style={{ margin: "0 0 10px" }}>
          {isMessages
            ? "Messages in the Wipro groups that name no ticket number, newest first. A message about a call that has no ticket number shows up here."
            : "Calls raised in the Wipro WhatsApp groups, read by themselves. The engineer, status and remarks are kept here; a call closes only when it is closed here."}
        </p>
        {list && <WiproReaderNotice reader={list.reader} token={token} onAsked={reload} />}
        {error && (
          <p className="ccError" role="alert">
            {list ? "These calls could not be updated." : "The Wipro calls could not be loaded."}{" "}
            {error}
          </p>
        )}

        {list ? (
          <div className="ccTbl">
            {/* The records table's own rule would give every column the same width. */}
            <table className="ccTable" style={{ tableLayout: "auto", minWidth: "100%" }}>
              {isMessages ? (
                <thead>
                  <tr>
                    <th>Sent</th>
                    <th>Group</th>
                    <th>From</th>
                    <th>Message</th>
                  </tr>
                </thead>
              ) : (
                <thead>
                  <tr>
                    <th>Ticket</th>
                    <th>Raised</th>
                    <th>Customer</th>
                    <th>Address</th>
                    <th>Problem</th>
                    <th>Latest message</th>
                    <th>Engineer</th>
                    <th>Status</th>
                  </tr>
                </thead>
              )}
              <tbody>
                {isMessages
                  ? list.messages.map((message) => <MessageRow key={message.id} message={message} />)
                  : list.calls.map((call) => (
                      <CallRow
                        key={call.id}
                        call={call}
                        buttonRef={call.id === callId ? lastOpened : null}
                        onOpen={() => {
                          setCallId(call.id);
                          setIsCallOpen(true);
                        }}
                      />
                    ))}
                {found === 0 && (
                  <tr>
                    <td colSpan={isMessages ? 4 : 8} className="ccEmpty">
                      {search
                        ? `Nothing ${isMessages ? "" : query.view === "all" ? "" : `${query.view} `}matches “${search}”. `
                        : VIEWS.find(({ view }) => view === query.view)?.empty}
                      {search && (query.view === "open" || query.view === "closed") && (
                        <button
                          type="button"
                          style={LINK}
                          onClick={() => setQuery({ ...query, view: "all", page: 1 })}
                        >
                          Look in all calls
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
              Loading the Wipro calls…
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

function CallRow({
  call,
  buttonRef,
  onOpen,
}: Readonly<{ call: WiproCallRow; buttonRef: Ref<HTMLButtonElement>; onOpen: () => void }>) {
  const latest = call.lastMessage;
  return (
    <tr className="ccClick" onClick={onOpen}>
      <td>
        {/* The keyboard's way in. Its click reaches the row, which opens the call. */}
        <button ref={buttonRef} type="button" style={LINK}>
          {call.ticketId}
        </button>
        <div className="ccSubline ccInk2">{call.group}</div>
      </td>
      <td>
        {formatDate(call.raisedAt)}
        <div className="ccSubline ccInk2">
          {formatClock(call.raisedAt)}
          {call.raisedBy && ` · ${call.raisedBy}`}
        </div>
      </td>
      <td style={WRAPPED}>
        {call.customer || "—"}
        {call.phone && <div className="ccSubline ccInk2">{call.phone}</div>}
      </td>
      <td style={WRAPPED}>{shortText(call.address, 80) || "—"}</td>
      <td style={WRAPPED}>{shortText(call.problem, 100) || "—"}</td>
      <td style={WRAPPED}>
        {call.messageCount > 1 ? (
          <>
            {latest.isDeleted ? <Tag>Deleted</Tag> : messageLine(latest, 90)}
            <div className="ccSubline ccInk2">
              {latest.sender && `${latest.sender} · `}
              {formatDate(latest.sentAt)} {formatClock(latest.sentAt)} · {call.messageCount} messages
            </div>
          </>
        ) : (
          <span className="ccInk2">—</span>
        )}
      </td>
      <td style={WRAPPED}>{call.engineer || "Not assigned"}</td>
      <td style={WRAPPED}>
        {call.status || "—"}
        {call.closedAt && (
          <div style={{ marginTop: 4 }}>
            <span className="adminTag good">Closed {formatDate(call.closedAt)}</span>
          </div>
        )}
      </td>
    </tr>
  );
}

function MessageRow({ message }: Readonly<{ message: WiproMessage }>) {
  return (
    <tr>
      <td>
        {formatDate(message.sentAt)}
        <div className="ccSubline ccInk2">{formatClock(message.sentAt)}</div>
      </td>
      <td>{message.group}</td>
      <td style={WRAPPED}>{message.sender || "—"}</td>
      <td style={{ ...WRAPPED, maxWidth: 520, whiteSpace: "pre-wrap" }}>
        {message.isDeleted && <Tag>Deleted</Tag>}
        {kindName(message.kind) && <Tag>{kindName(message.kind)}</Tag>}
        {message.text}
      </td>
    </tr>
  );
}

/** "Photo: the caption", or the text. */
function messageLine(message: WiproMessage, max: number): string {
  const kind = kindName(message.kind);
  const text = shortText(message.text, max);
  return kind ? [kind, text].filter(Boolean).join(": ") : text || "—";
}

const Tag = ({ children }: Readonly<{ children: string }>) => (
  <>
    <span className="ccTag">{children}</span>{" "}
  </>
);

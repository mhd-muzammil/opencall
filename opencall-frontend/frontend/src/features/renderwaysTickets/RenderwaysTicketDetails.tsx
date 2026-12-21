import { useEffect, useState, type CSSProperties, type ReactNode } from "react";
import {
  getTicketingTicket,
  type TicketingAttachment,
  type TicketingTicket,
} from "../../lib/ticketingApiClient";
import { formatMoment } from "../customerCheck/customerCheckFormat";
import { formatMoney, humanize, PriorityTag, StatusTag } from "../ticketing/ticketingUi";
import { categoryName, deviceName, fullAddressOf, phoneOf } from "./renderwaysTickets";

/** `.closedCalls` only for its buttons: it is a page of its own, with a surface and margins. */
const PLAIN: CSSProperties = {
  display: "grid",
  gap: 14,
  padding: 0,
  background: "none",
  borderRadius: 0,
};

/** `.adminGrid`, with panels that also fit a phone. */
const PANELS: CSSProperties = {
  gridTemplateColumns: "repeat(auto-fit, minmax(min(280px, 100%), 1fr))",
};

/** Everything Renderways knows about one ticket. View only. */
export function RenderwaysTicketDetails({
  token,
  ticketId,
  updatedAt,
  onBack,
}: Readonly<{
  token: string;
  ticketId: string;
  /** The ticket is loaded again when this changes, as the list behind it does by itself. */
  updatedAt: string;
  onBack: () => void;
}>) {
  const [ticket, setTicket] = useState<TicketingTicket | null>(null);
  /** Why the last try failed. `ticket` is then from a try before it. */
  const [error, setError] = useState<string | null>(null);
  const [tries, setTries] = useState(0);

  useEffect(() => {
    let isWanted = true;
    void getTicketingTicket(token, ticketId).then(
      (loaded) => {
        if (isWanted) {
          setTicket(loaded);
          setError(null);
        }
      },
      (caught) => {
        if (isWanted) {
          setError(caught instanceof Error ? caught.message : "Unknown error");
        }
      },
    );
    return () => {
      isWanted = false;
    };
  }, [token, ticketId, updatedAt, tries]);

  return (
    <div className="closedCalls" style={PLAIN}>
      <div>
        {/* In focus, so that a ticket opened far down the list is read from its top. */}
        <button type="button" className="ccBtn ccSm" autoFocus onClick={onBack}>
          ← All tickets
        </button>
      </div>
      {error && (
        <div className="adminError" role="alert">
          {ticket ? "This ticket could not be updated." : "This ticket could not be loaded."}{" "}
          {error}{" "}
          <button type="button" className="ccBtn ccSm" onClick={() => setTries((count) => count + 1)}>
            Try again
          </button>
        </div>
      )}
      {ticket ? <Ticket ticket={ticket} /> : !error && <p className="muted">Loading the ticket…</p>}
    </div>
  );
}

function Ticket({ ticket }: Readonly<{ ticket: TicketingTicket }>) {
  const { customer, assignedTo, device, rating } = ticket;
  return (
    <>
      <div className="adminPageHeader">
        <div>
          <h2>
            {ticket.ticketNumber} · {ticket.subject}
          </h2>
          <small className="muted">
            Raised {formatMoment(ticket.createdAt)} · {categoryName(ticket.category)}
          </small>
        </div>
        <div className="adminPageActions">
          <StatusTag status={ticket.status} />
          <PriorityTag priority={ticket.priority} />
          {ticket.isOverdue && <span className="adminTag bad">Overdue</span>}
        </div>
      </div>

      <div className="adminGrid" style={PANELS}>
        <Facts
          title="Customer"
          facts={{
            Name: customer?.name,
            Phone: phoneOf(customer?.phone) && (
              <a href={`tel:${customer?.phone}`}>{customer?.phone}</a>
            ),
            Email: customer?.email,
            Company: ticket.customerCompany,
          }}
        />
        <Facts
          title="Visit"
          facts={{
            Service: humanize(ticket.serviceMode),
            Address: fullAddressOf(ticket.location),
            "Preferred time": formatMoment(ticket.preferredSlot),
            Technician: assignedTo
              ? [assignedTo.name, assignedTo.phone].filter(Boolean).join(" · ")
              : "Not assigned",
          }}
        />
        <Facts
          title="Device"
          facts={{
            Type: device?.type,
            "Brand / model": device && deviceName(device),
            "Serial no": device?.serialNumber,
            "Under warranty": device?.underWarranty ? "Yes" : "No",
          }}
        />
        <Facts
          title="Time and cost"
          facts={{
            "SLA due": formatMoment(ticket.slaDueAt),
            "First response": formatMoment(ticket.firstRespondedAt),
            Resolved: formatMoment(ticket.resolvedAt),
            Closed: formatMoment(ticket.closedAt),
            // Renderways has 0 until a figure is entered.
            Estimate: ticket.estimatedCost ? formatMoney(ticket.estimatedCost) : "",
            "Final cost": ticket.finalCost ? formatMoney(ticket.finalCost) : "",
          }}
        />
      </div>

      <div className="panel">
        <h3>Reported problem</h3>
        <Words>{ticket.description || "—"}</Words>
        <Attachments files={ticket.attachments} />
      </div>

      {(ticket.resolutionSummary || rating) && (
        <div className="panel">
          <h3>Resolution</h3>
          {ticket.resolutionSummary && <Words>{ticket.resolutionSummary}</Words>}
          {rating && (
            <Words>
              Customer rating: {rating.stars} of 5{rating.feedback && ` · “${rating.feedback}”`}
            </Words>
          )}
        </div>
      )}

      <div className="panel">
        <h3>Conversation ({ticket.comments.length})</h3>
        {ticket.comments.length === 0 && <p className="muted">No messages yet.</p>}
        {ticket.comments.map((comment) => (
          <div key={comment.id} style={{ borderTop: "1px solid var(--border)", paddingTop: 12 }}>
            <strong>{comment.author?.name ?? "Unknown"}</strong>
            {comment.author?.role && (
              <span className="adminTag neutral">{humanize(comment.author.role)}</span>
            )}
            {comment.isInternal && <span className="adminTag warn">Internal note</span>}
            <span className="muted"> {formatMoment(comment.createdAt)}</span>
            <Words>{comment.message}</Words>
            <Attachments files={comment.attachments} />
          </div>
        ))}
      </div>

      <div className="panel">
        <h3>History</h3>
        {ticket.activity.length === 0 && <p className="muted">No history yet.</p>}
        <ul style={{ margin: 0, paddingLeft: 18, display: "grid", gap: 6 }}>
          {ticket.activity.map((entry, index) => (
            <li key={index}>
              <strong>{humanize(entry.action)}</strong>{" "}
              {[entry.from, entry.to].filter(Boolean).map(humanize).join(" → ")}
              <span className="muted">
                {entry.by?.name && ` · ${entry.by.name}`} · {formatMoment(entry.at)}
              </span>
              {entry.note && <div className="muted">{entry.note}</div>}
            </li>
          ))}
        </ul>
      </div>
    </>
  );
}

function Facts({ title, facts }: Readonly<{ title: string; facts: Record<string, ReactNode> }>) {
  return (
    <div className="panel">
      <h3>{title}</h3>
      <dl className="adminDefList">
        {Object.entries(facts).map(([label, value]) => (
          <div key={label} style={{ display: "contents" }}>
            <dt>{label}</dt>
            <dd style={{ overflowWrap: "anywhere" }}>{value || "—"}</dd>
          </div>
        ))}
      </dl>
    </div>
  );
}

/** Text as it was typed, line breaks included. */
const Words = ({ children }: Readonly<{ children: ReactNode }>) => (
  <p style={{ margin: 0, whiteSpace: "pre-wrap", overflowWrap: "anywhere" }}>{children}</p>
);

function Attachments({ files }: Readonly<{ files: readonly TicketingAttachment[] }>) {
  return (
    files.length > 0 && (
      <ul style={{ margin: 0, paddingLeft: 18 }}>
        {files.map((file) => (
          <li key={file.url}>
            <a href={file.url} target="_blank" rel="noopener noreferrer">
              {file.filename || "Attachment"}
            </a>
          </li>
        ))}
      </ul>
    )
  );
}

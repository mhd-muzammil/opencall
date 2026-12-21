import { useEffect, useState, type ReactNode } from "react";
import { istTodayIso } from "@opencall/shared";
import {
  getCustomerCheckCall,
  getCustomerCheckHistory,
  type CustomerCheckCall,
  type CustomerCheckHistory,
  type CustomerCheckQuotation,
  type CustomerCheckSla,
} from "../../lib/customerCheckApiClient";
import { useLiveNow } from "../../lib/liveClock";
import {
  brandStatusName,
  countOf,
  formatClock,
  formatDay,
  formatMoment,
  groupHistory,
  historyText,
  mailChip,
  openFor,
  quotationAmount,
  quotationKind,
  quotationStageLabel,
  slaView,
  stateChip,
  statusSource,
  warrantyView,
} from "./customerCheckFormat";
import {
  bodyCell,
  CallTable,
  LinkButton,
  settle,
  TableBox,
  TableHead,
  Tag,
  type Load,
} from "./customerCheckParts";

/** Everything known about one call. Mount it with the WO as its key. */
export function CustomerCheckCallView({
  token,
  ticketId,
  onOpenCall,
}: Readonly<{ token: string; ticketId: string; onOpenCall: (ticketId: string) => void }>) {
  const [call, setCall] = useState<Load<CustomerCheckCall>>({ state: "loading" });
  const [history, setHistory] = useState<Load<CustomerCheckHistory>>({ state: "loading" });
  const [round, setRound] = useState(0);
  const [refreshing, setRefreshing] = useState(false);

  useEffect(() => {
    const controller = new AbortController();
    const { signal } = controller;
    void (async () => {
      const details = await settle(getCustomerCheckCall(token, ticketId, signal));
      if (signal.aborted) {
        return;
      }
      setCall(details);
      setRefreshing(false);
      if (details.state !== "ready") {
        return;
      }
      // After the details, not beside them: it is the slower read, and nobody should wait
      // for it to see whether the call is closed.
      const days = await settle(getCustomerCheckHistory(token, ticketId, signal));
      if (!signal.aborted) {
        setHistory(days);
      }
    })();
    return () => controller.abort();
  }, [token, ticketId, round]);

  const reload = () => {
    setRefreshing(true);
    setHistory({ state: "loading" });
    setRound((value) => value + 1);
  };

  if (call.state === "loading") {
    return <p className="muted">Loading {ticketId}…</p>;
  }
  if (call.state === "failed") {
    return (
      <div className="adminError" role="alert">
        {ticketId} could not be loaded. {call.message}{" "}
        <LinkButton onClick={reload} disabled={refreshing}>
          Try again
        </LinkButton>
      </div>
    );
  }

  const { data } = call;
  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 16, minWidth: 0 }}>
      <StatusCard call={data} refreshing={refreshing} onReload={reload} />
      <Row>
        <CustomerCard call={data} />
        <Card title="SLA">
          <Sla call={data} />
        </Card>
      </Row>
      <CallCard call={data} />
      <Card title="What happened, day by day">
        <Timeline call={data} history={history} onRetry={reload} />
      </Card>
      <Row>
        <Card title="Warranty">
          <Warranty call={data} />
        </Card>
        <Card title="Customer feedback">
          <Feedback call={data} />
        </Card>
      </Row>
      {data.quotations ? (
        <Card title="Quotations">
          <Quotations call={data} quotations={data.quotations} />
        </Card>
      ) : null}
      <Card title={withCount("Mails", data.mailTotal)}>
        <Mails call={data} />
      </Card>
      <Card title={withCount("Other calls", data.otherCallTotal)}>
        <OtherCalls call={data} onOpenCall={onOpenCall} />
      </Card>
      <p className="muted" style={{ margin: 0 }}>
        From the report of {formatDay(data.report.date)}, made {formatMoment(data.report.madeAt)}.
      </p>
    </div>
  );
}

// ---------------------------------------------------------------- layout

const withCount = (title: string, count: number): string => (count ? `${title} (${count})` : title);

function Card({ title, children }: Readonly<{ title?: string; children: ReactNode }>) {
  return (
    <section
      style={{
        display: "flex",
        flexDirection: "column",
        gap: 12,
        minWidth: 0,
        padding: 16,
        border: "1px solid var(--border)",
        borderRadius: 12,
        background: "var(--surface)",
      }}
    >
      {title ? <h4>{title}</h4> : null}
      {children}
    </section>
  );
}

/** Cards beside each other where there is room, below each other where there is not. */
function Row({ children }: Readonly<{ children: ReactNode }>) {
  return (
    <div
      style={{
        display: "grid",
        gridTemplateColumns: "repeat(auto-fit, minmax(min(100%, 340px), 1fr))",
        gap: 16,
        alignItems: "start",
      }}
    >
      {children}
    </div>
  );
}

const Quiet = ({ children }: Readonly<{ children: ReactNode }>) => (
  <p className="muted" style={{ margin: 0 }}>
    {children}
  </p>
);

const Unread = () => <Quiet>This could not be loaded just now.</Quiet>;

const Notice = ({ children }: Readonly<{ children: ReactNode }>) => (
  <p style={{ margin: 0, fontSize: 13, color: "var(--warning)" }}>{children}</p>
);

interface Fact {
  label: string;
  value: ReactNode;
  /** Shown even without a value, because its absence is worth knowing. */
  always?: boolean;
  /** Too long for one column. */
  wide?: boolean;
}

/** Labelled values. One without a value is left out. */
function Facts({ items }: Readonly<{ items: readonly Fact[] }>) {
  const shown = items.filter((item) => item.always || item.value);
  return shown.length ? (
    <div className="modalInfoGrid">
      {shown.map((item) => (
        <div
          key={item.label}
          className="modalInfoItem"
          style={item.wide ? { gridColumn: "1 / -1" } : undefined}
        >
          <span>{item.label}</span>
          <strong>{item.value || "-"}</strong>
        </div>
      ))}
    </div>
  ) : null;
}

/** Text somebody wrote, at its full width. The empty ones are left out. */
function Texts({ items }: Readonly<{ items: readonly (readonly [string, string])[] }>) {
  const shown = items.filter(([, text]) => text);
  return shown.length ? (
    <dl style={{ margin: 0, display: "grid", gap: 8, fontSize: 13 }}>
      {shown.map(([label, text]) => (
        <div key={label}>
          <dt style={{ fontWeight: 700, color: "var(--muted)" }}>{label}</dt>
          <dd style={{ margin: 0, whiteSpace: "pre-wrap", overflowWrap: "anywhere" }}>{text}</dd>
        </div>
      ))}
    </dl>
  ) : null;
}

// ---------------------------------------------------------------- the sections

type OfCall = Readonly<{ call: CustomerCheckCall }>;

const isOver = ({ status }: CustomerCheckCall): boolean =>
  status.state === "CLOSED" || status.state === "CANCELLED";

function StatusCard({
  call,
  refreshing,
  onReload,
}: OfCall & Readonly<{ refreshing: boolean; onReload: () => void }>) {
  const { status } = call;
  const source = statusSource(status.currentStatusFrom, call.brand);
  const current =
    status.currentStatus && source ? `${status.currentStatus} (${source})` : status.currentStatus;
  return (
    <Card>
      <div style={{ display: "flex", flexWrap: "wrap", gap: 12, alignItems: "flex-start" }}>
        <div style={{ flex: "1 1 260px", minWidth: 0 }}>
          <h3 style={{ fontSize: 20, overflowWrap: "anywhere" }}>
            {call.customerName || "Customer name not given"}
          </h3>
          {call.accountName && call.accountName !== call.customerName ? (
            <div className="muted">{call.accountName}</div>
          ) : null}
          <div style={{ marginTop: 6, fontSize: 14, fontWeight: 600 }}>
            {[call.ticketId, call.caseId && `Case ${call.caseId}`, call.brand, call.region]
              .filter(Boolean)
              .join(" · ")}
          </div>
        </div>
        <div style={{ textAlign: "right" }}>
          <Tag chip={stateChip(status.state)} />
          <div style={{ marginTop: 8 }}>
            <LinkButton onClick={onReload} disabled={refreshing}>
              {refreshing ? "Refreshing…" : "Refresh"}
            </LinkButton>
          </div>
        </div>
      </div>

      {isOver(call) ? (
        <>
          <Facts
            items={[
              {
                label: status.state === "CANCELLED" ? "Cancelled on" : "Closed on",
                value: formatDay(status.closedOn) || "Not received",
                always: true,
              },
              { label: "How it closed", value: status.closedAs },
              { label: "Closed by", value: status.closedBy },
              { label: "Time taken", value: openFor(status) },
              { label: "Last status before closing", value: current },
            ]}
          />
          <Texts
            items={[
              ["Closing remarks", status.closingRemarks],
              ["Failure code", status.failureCode],
              ["Resolution", status.resolution],
            ]}
          />
        </>
      ) : (
        <Facts
          items={[
            {
              label: status.state === "OPEN" ? "Waiting at" : "Last status",
              value: current || "No status yet",
            },
            {
              label: brandStatusName(call.brand),
              value: status.currentStatusFrom === "BRAND" ? "" : status.brandStatus,
            },
            {
              label: `Same ${brandStatusName(call.brand)} for`,
              value:
                status.state === "OPEN" && status.brandStatusDays
                  ? countOf(status.brandStatusDays, "day")
                  : "",
            },
            { label: "Age", value: openFor(status) },
          ]}
        />
      )}

      {status.notes.map((note) => (
        <Notice key={note}>{note}</Notice>
      ))}
      {call.unavailable.length ? (
        <div className="adminError" role="alert">
          Could not load just now: {call.unavailable.join(", ")}. The rest of the page is complete.
          Use Refresh to try again.
        </div>
      ) : null}
    </Card>
  );
}

const linkColour = { color: "var(--accent)" };

const phoneLink = (phone: string): ReactNode =>
  phone ? (
    <a href={`tel:${phone.replace(/[^\d+]/g, "")}`} style={linkColour}>
      {phone}
    </a>
  ) : (
    ""
  );

const mailLink = (address: string): ReactNode =>
  address.includes("@") ? (
    <a href={`mailto:${address}`} style={linkColour}>
      {address}
    </a>
  ) : (
    address
  );

function CustomerCard({ call: { customer } }: OfCall) {
  return (
    <Card title="Customer">
      <Facts
        items={[
          { label: "Phone", value: phoneLink(customer.phone), always: true },
          { label: "Other phone", value: phoneLink(customer.alternatePhone) },
          { label: "Location", value: customer.location, always: true },
          { label: "Customer type", value: customer.type },
          { label: "Email", value: mailLink(customer.email), always: true, wide: true },
        ]}
      />
      <Texts
        items={[
          ["Address", customer.address],
          [
            customer.city || customer.state ? "City" : "PIN code",
            [customer.city, customer.state, customer.pincode].filter(Boolean).join(", "),
          ],
        ]}
      />
    </Card>
  );
}

function Sla({ call }: OfCall) {
  if (call.sla) {
    return <RunningSla call={call} sla={call.sla} />;
  }
  if (call.unavailable.includes("SLA")) {
    return <Unread />;
  }
  if (call.brand !== "HP") {
    return <Quiet>{call.brand} calls have no FieldEZ SLA.</Quiet>;
  }
  return (
    <Quiet>
      {isOver(call)
        ? "FieldEZ keeps no SLA once a call is closed."
        : "FieldEZ has no SLA for this call."}
    </Quiet>
  );
}

/** Its own component, so that the ticking clock redraws this and nothing else. */
function RunningSla({ call, sla }: OfCall & Readonly<{ sla: CustomerCheckSla }>) {
  const now = useLiveNow();
  return (
    <>
      <div style={{ fontVariantNumeric: "tabular-nums" }}>
        <Tag chip={slaView(sla, call.status.state, new Date(now))} />
      </div>
      <Facts
        items={[
          { label: "Deadline", value: formatMoment(sla.slaEndTime) },
          { label: "SLA type", value: sla.slaPolicy },
          { label: "Read from FieldEZ", value: formatMoment(sla.fetchedAt) },
        ]}
      />
    </>
  );
}

function CallCard({ call: { call: details } }: OfCall) {
  const sameEngineer =
    details.fieldezEngineer.toLowerCase() === details.engineer.toLowerCase();
  return (
    <Card title="Call">
      <Facts
        items={[
          { label: "Product", value: details.product, always: true },
          { label: "Product line", value: details.productLine },
          { label: "Product number", value: details.productNumber },
          { label: "Serial number", value: details.serial, always: true },
          { label: "Created", value: formatMoment(details.createdAt), always: true },
          { label: "Engineer", value: details.engineer, always: true },
          { label: "Engineer in FieldEZ", value: sameEngineer ? "" : details.fieldezEngineer },
          { label: "Vendor", value: details.vendors.map((vendor) => vendor.name).join(", ") },
          { label: "Service type", value: details.serviceType },
          { label: "Segment", value: details.segment },
          { label: "Priority", value: details.priority },
          { label: "Part", value: details.part },
        ]}
      />
      <Texts
        items={[
          ["Problem", details.problem],
          ["Remarks", details.remarks],
          ["Notes", details.notes],
          ["RCA", details.rca],
          ["Remarks in FieldEZ", details.fieldezRemarks],
        ]}
      />
      {details.parts.length ? (
        <TableBox minWidth={720}>
          <TableHead
            headings={[
              "Part",
              "Part number",
              "Order number",
              "Shipment",
              "Installed",
              "AWB",
              "Expected",
            ]}
          />
          <tbody>
            {details.parts.map((part, index) => (
              <tr key={`${index}-${part.partNumber}`}>
                {[
                  part.description,
                  part.partNumber,
                  part.orderNumber,
                  part.shipmentStatus,
                  part.installedStatus,
                  part.awb,
                  formatDay(part.expectedOn),
                ].map((value, column) => (
                  <td key={column} style={bodyCell}>
                    {value || "-"}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </TableBox>
      ) : null}
    </Card>
  );
}

function Timeline({
  call,
  history,
  onRetry,
}: OfCall & Readonly<{ history: Load<CustomerCheckHistory>; onRetry: () => void }>) {
  const days = groupHistory(call.events, history.state === "ready" ? history.data.entries : []);
  return (
    <>
      {history.state === "loading" ? <Quiet>Loading the day by day changes…</Quiet> : null}
      {history.state === "failed" ? (
        <div className="adminError" role="alert">
          The day by day changes could not be loaded. {history.message}{" "}
          <LinkButton onClick={onRetry}>Try again</LinkButton>
        </div>
      ) : null}
      {history.state === "ready" && history.data.since ? (
        <Quiet>
          Status, engineer and remark changes are shown from {formatDay(history.data.since)}. The
          call is older than that.
        </Quiet>
      ) : null}
      {history.state === "ready" && days.length === 0 ? (
        <Quiet>Nothing is recorded for this call.</Quiet>
      ) : null}
      <ol style={{ listStyle: "none", margin: 0, padding: 0, fontSize: 13 }}>
        {days.map(({ day, entries }) => (
          <li
            key={day}
            style={{
              display: "flex",
              flexWrap: "wrap",
              gap: "4px 12px",
              padding: "10px 0",
              borderTop: "1px solid var(--border)",
            }}
          >
            <strong style={{ flex: "0 0 88px" }}>{formatDay(day)}</strong>
            {/* Beside the date, or below it on a phone. */}
            <ul
              style={{
                flex: "1 1 240px",
                minWidth: 0,
                listStyle: "none",
                margin: 0,
                padding: 0,
                display: "grid",
                gap: 6,
              }}
            >
              {entries.map((entry, index) => {
                const text = historyText(entry);
                return (
                  <li key={`${index}-${entry.title}`} style={{ overflowWrap: "anywhere" }}>
                    <strong>{entry.title}</strong>
                    {text ? `: ${text}` : ""}
                    {entry.at ? <span className="muted"> · {formatClock(entry.at)}</span> : null}
                  </li>
                );
              })}
            </ul>
          </li>
        ))}
      </ol>
    </>
  );
}

function Warranty({ call: { warranty, unavailable } }: OfCall) {
  if (unavailable.includes("Warranty")) {
    return <Unread />;
  }
  return (
    <>
      <div>
        <Tag chip={warrantyView(warranty, istTodayIso())} />
      </div>
      <Facts
        items={[
          { label: "Started", value: formatDay(warranty.startDate) },
          { label: "Ends", value: formatDay(warranty.endDate) },
          { label: "Checked with HP", value: formatMoment(warranty.checkedAt) },
        ]}
      />
    </>
  );
}

function Feedback({ call: { feedback, unavailable } }: OfCall) {
  if (unavailable.includes("Customer feedback")) {
    return <Unread />;
  }
  if (!feedback) {
    return <Quiet>No feedback has been taken for this call.</Quiet>;
  }
  return (
    <>
      <Facts
        items={[
          { label: "Call status", value: feedback.callStatus },
          { label: "Feedback", value: feedback.feedback },
          { label: "Taken by", value: feedback.updatedBy },
          { label: "Taken on", value: formatMoment(feedback.updatedAt) },
        ]}
      />
      <Texts items={[["Remarks", feedback.remarks]]} />
    </>
  );
}

function Quotations({
  call: { waitingQuotations, unavailable },
  quotations,
}: OfCall & Readonly<{ quotations: readonly CustomerCheckQuotation[] }>) {
  const unread = unavailable.some((part) => part.startsWith("Quotations"));
  return (
    <>
      {unread ? <Unread /> : null}
      {waitingQuotations.map((waiting) => (
        <Notice key={waiting.kind}>
          {quotationKind(waiting.kind)} quotation waiting for approval since{" "}
          {formatMoment(waiting.since)}.
        </Notice>
      ))}
      {quotations.length ? (
        <TableBox minWidth={720}>
          <TableHead headings={["Number", "Type", "Date", "Amount with GST", "Status", "Sent"]} />
          <tbody>
            {quotations.map((quotation) => (
              <tr key={quotation.number}>
                <td style={bodyCell}>
                  <strong>{quotation.number}</strong>
                  {quotation.forThisCall ? null : (
                    <div className="muted">For {quotation.orderNumber}, on the same case</div>
                  )}
                </td>
                <td style={bodyCell}>{quotationKind(quotation.kind) || "-"}</td>
                <td style={bodyCell}>{formatDay(quotation.date)}</td>
                <td style={bodyCell}>{quotationAmount(quotation)}</td>
                <td style={bodyCell}>
                  {quotationStageLabel(quotation)}
                  <div className="muted">{formatMoment(quotation.paidAt)}</div>
                </td>
                <td style={bodyCell}>
                  {formatMoment(quotation.sentAt) || "Not sent from OpenCall"}
                  <div className="muted">
                    {quotation.sentTo}
                    {quotation.sendCount > 1 ? ` (${countOf(quotation.sendCount, "time")})` : ""}
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
        </TableBox>
      ) : unread || waitingQuotations.length ? null : (
        <Quiet>No quotation has been made for this call.</Quiet>
      )}
    </>
  );
}

function Mails({ call: { mails, mailTotal, unavailable } }: OfCall) {
  if (unavailable.includes("Mails")) {
    return <Unread />;
  }
  if (mails.length === 0) {
    return <Quiet>No mail has come in for this call.</Quiet>;
  }
  return (
    <>
      {mailTotal > mails.length ? <Quiet>Showing the newest {mails.length}.</Quiet> : null}
      <ul style={{ listStyle: "none", margin: 0, padding: 0, fontSize: 13 }}>
        {mails.map((mail) => {
          const chip = mailChip(mail.escalation);
          return (
            <li
              key={mail.id}
              style={{
                padding: "10px 0",
                borderTop: "1px solid var(--border)",
                overflowWrap: "anywhere",
              }}
            >
              <div style={{ display: "flex", flexWrap: "wrap", gap: 8, alignItems: "center" }}>
                <strong>{mail.subject || "(no subject)"}</strong>
                {chip ? <Tag chip={chip} /> : null}
                {mail.isAutoReply ? <Tag chip={{ text: "Auto-reply", tone: "neutral" }} /> : null}
              </div>
              <div className="muted">
                {mail.from} · {formatMoment(mail.receivedAt)}
                {mail.repliedAt ? ` · Replied ${formatMoment(mail.repliedAt)}` : ""}
              </div>
              {mail.preview ? <div style={{ marginTop: 4 }}>{mail.preview}</div> : null}
              {mail.namesThisCall ? null : (
                <div className="muted">
                  Matched by the sender&apos;s address only. It may be about another of their
                  calls.
                </div>
              )}
            </li>
          );
        })}
      </ul>
    </>
  );
}

function OtherCalls({
  call: { otherCalls, otherCallTotal, unavailable },
  onOpenCall,
}: OfCall & Readonly<{ onOpenCall: (ticketId: string) => void }>) {
  if (unavailable.includes("Other calls")) {
    return <Unread />;
  }
  if (otherCalls.length === 0) {
    return (
      <Quiet>
        No other call in the latest report has the same case, serial number, phone or email.
      </Quiet>
    );
  }
  return (
    <>
      <Quiet>
        Calls that share something with this one. Offices and dealers use one phone or email for
        many people, so check the name.
        {otherCallTotal > otherCalls.length ? ` Showing the first ${otherCalls.length}.` : ""}
      </Quiet>
      <CallTable calls={otherCalls} matchHeading="Same" onOpen={onOpenCall} />
    </>
  );
}

"use client";

import { useState, type CSSProperties } from "react";
import { createPortal } from "react-dom";
import { createAcerCalls, saveProblems } from "../../lib/brandCallApiClient";
import {
  dismissAcerWhatsappCase,
  type AcerWhatsappCase,
  type AcerWhatsappOverview,
} from "../../lib/acerWhatsappApiClient";
import { formatClock, formatMoment } from "../customerCheck/customerCheckFormat";
import {
  ACER_GROUP,
  addLabel,
  blockingProblems,
  callInput,
  caseKey,
  caseKind,
  caseTag,
  draftOf,
  FIELDS,
  readerLine,
  regionName,
  savedCaseId,
  savedSummary,
  type CaseDraft,
  type Tone,
} from "./acerWhatsapp";

/**
 * "From WhatsApp" on the Acer tab (SUPER_ADMIN): the Acer cases posted in the WhatsApp group
 * that were not added by themselves, each to add (or reopen, or add back) or to leave, and
 * the cases that were added by themselves today.
 */

const TONES: Record<Tone, CSSProperties> = {
  good: { background: "#f0fdf4", border: "1px solid #bbf7d0", color: "#166534" },
  warn: { background: "#fffbeb", border: "1px solid #fde68a", color: "#78350f" },
  bad: { background: "#fef2f2", border: "1px solid #fecaca", color: "#991b1b" },
};
const NOTE: CSSProperties = { padding: "10px 14px", borderRadius: 10, fontSize: 13.5, lineHeight: 1.5 };
const SECTION: CSSProperties = { display: "grid", gap: 10 };
const SECTION_TITLE: CSSProperties = { margin: 0, fontSize: 15, fontWeight: 700, color: "#0f172a" };
const MUTED: CSSProperties = { color: "#64748b", fontSize: 13 };
const CARD: CSSProperties = {
  display: "grid",
  gap: 8,
  padding: "12px 14px",
  border: "1px solid #e2e8f0",
  borderRadius: 10,
  background: "#ffffff",
};
const REASON: CSSProperties = { ...TONES.warn, padding: "6px 10px", borderRadius: 8, fontSize: 13 };
const FIELD_GRID: CSSProperties = {
  display: "grid",
  gridTemplateColumns: "repeat(auto-fill, minmax(210px, 1fr))",
  gap: 8,
  marginTop: 8,
};
const LABEL: CSSProperties = { display: "grid", gap: 3, fontSize: 12, color: "#475569" };
const INPUT: CSSProperties = {
  padding: "6px 8px",
  border: "1px solid #cbd5e1",
  borderRadius: 6,
  fontSize: 13,
  color: "#0f172a",
  background: "#ffffff",
};
const SOURCE: CSSProperties = {
  margin: "8px 0 0",
  padding: 8,
  border: "1px solid #e2e8f0",
  borderRadius: 6,
  background: "#f8fafc",
  fontFamily: "ui-monospace, SFMono-Regular, Menlo, Consolas, monospace",
  fontSize: 12,
  whiteSpace: "pre-wrap",
  wordBreak: "break-word",
};
const ACTIONS: CSSProperties = { display: "flex", flexWrap: "wrap", alignItems: "center", gap: 10 };
const TABLE: CSSProperties = { width: "100%", borderCollapse: "collapse", fontSize: 13 };
const CELL: CSSProperties = { padding: "6px 8px", borderBottom: "1px solid #e2e8f0", textAlign: "left" };

export function AcerWhatsappModal({
  token,
  overview,
  error,
  isLoading,
  now,
  onClose,
  onReload,
  onCallAdded,
}: Readonly<{
  token: string;
  overview: AcerWhatsappOverview | null;
  /** The last load failed with this; the overview shown, if any, is the one before. */
  error: string | null;
  isLoading: boolean;
  now: Date;
  onClose: () => void;
  onReload: () => void;
  /** A case was added, reopened or added back, said in words for the Acer tab's notice. */
  onCallAdded: (summary: string) => void;
}>) {
  const status = overview?.isReady ? readerLine(overview.reader, now) : null;

  // Rendered on <body>: the report panel it opens from has a backdrop-filter, so a fixed
  // overlay inside it would cover only the panel, not the screen.
  return createPortal(
    <div className="modalOverlay" onClick={onClose}>
      <div
        className="modalCard"
        style={{ width: "min(1000px, 96vw)" }}
        role="dialog"
        aria-modal="true"
        aria-labelledby="acer-whatsapp-title"
        onClick={(event) => event.stopPropagation()}
      >
        <div className="modalHeader">
          <div className="modalTitleGroup">
            <span className="modalEyebrow">Acer · WhatsApp</span>
            <h2 className="modalTitle" id="acer-whatsapp-title">
              Calls from WhatsApp
            </h2>
          </div>
          <button type="button" className="modalCloseBtn" aria-label="Close" onClick={onClose}>
            ×
          </button>
        </div>

        <div className="modalBody" style={{ gap: 18 }}>
          {status ? (
            <div style={{ ...NOTE, ...TONES[status.tone] }} role="status">
              {status.text}
            </div>
          ) : null}

          <p className="acerPasteHint">
            A new case posted in “{ACER_GROUP}” becomes an Acer call by itself, with the branch picked
            from its address or pincode, and goes on today&apos;s report. A case is left below for you
            when it could not be added by itself: no branch could be picked, it was closed or deleted
            in OpenCall and then posted again, or its line could not be read well. Nothing is reopened
            by itself.
          </p>

          {error ? (
            <div className="acerPasteError" role="alert">
              <strong>Could not load the cases from WhatsApp: {error}</strong>
            </div>
          ) : null}

          {!overview ? (
            isLoading ? (
              <p style={MUTED}>Loading…</p>
            ) : null
          ) : !overview.isReady ? (
            <div style={{ ...NOTE, ...TONES.warn }} role="status">
              This is not switched on yet: the server does not have its tables. It switches on by itself
              once the server has been updated.
            </div>
          ) : (
            <>
              <section style={SECTION} aria-labelledby="acer-whatsapp-check">
                <h3 style={SECTION_TITLE} id="acer-whatsapp-check">
                  To check ({overview.toCheck.length})
                </h3>
                {overview.toCheck.length === 0 ? (
                  <p style={{ ...MUTED, margin: 0 }}>Nothing to check.</p>
                ) : (
                  overview.toCheck.map((found) => (
                    <CaseCard
                      key={caseKey(found)}
                      token={token}
                      found={found}
                      regions={overview.regions}
                      onDone={onReload}
                      onCallAdded={onCallAdded}
                    />
                  ))
                )}
              </section>

              <section style={SECTION} aria-labelledby="acer-whatsapp-added">
                <h3 style={SECTION_TITLE} id="acer-whatsapp-added">
                  Added by themselves today ({overview.addedToday.length})
                </h3>
                {overview.addedToday.length === 0 ? (
                  <p style={{ ...MUTED, margin: 0 }}>None yet today.</p>
                ) : (
                  <div style={{ overflowX: "auto" }}>
                    <table style={TABLE}>
                      <thead>
                        <tr>
                          <th style={CELL}>Case ID</th>
                          <th style={CELL}>Customer</th>
                          <th style={CELL}>Branch</th>
                          <th style={CELL}>Posted by</th>
                          <th style={CELL}>Added at</th>
                        </tr>
                      </thead>
                      <tbody>
                        {overview.addedToday.map((added) => (
                          <tr key={added.caseId}>
                            <td style={{ ...CELL, fontWeight: 700 }}>{added.caseId}</td>
                            <td style={CELL}>{added.customerName}</td>
                            <td style={CELL}>{regionName(overview.regions, added.regionCode)}</td>
                            <td style={CELL}>{added.sender || "—"}</td>
                            <td style={CELL}>{formatClock(added.addedAt)}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </section>
            </>
          )}

          <div className="modalActions">
            <button type="button" className="secondaryButton" disabled={isLoading} onClick={onReload}>
              {isLoading ? "Loading…" : "Refresh"}
            </button>
            <button type="button" className="saveBtn" onClick={onClose}>
              Close
            </button>
          </div>
        </div>
      </div>
    </div>,
    document.body,
  );
}

/** One case to check: what was read, why it waits, and the way to add it or leave it. */
function CaseCard({
  token,
  found,
  regions,
  onDone,
  onCallAdded,
}: Readonly<{
  token: string;
  found: AcerWhatsappCase;
  regions: AcerWhatsappOverview["regions"];
  onDone: () => void;
  onCallAdded: (summary: string) => void;
}>) {
  const [draft, setDraft] = useState<CaseDraft>(() => draftOf(found));
  const [busy, setBusy] = useState<"adding" | "leaving" | null>(null);
  const [isLeaving, setIsLeaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [errorList, setErrorList] = useState<string[]>([]);
  const [isTried, setIsTried] = useState(false);

  const kind = caseKind(found.existing);
  const action = addLabel(kind);
  const problems = blockingProblems(draft);
  const warnings = found.fields?.warnings ?? [];
  // "Why it waits" already says the first of them, often.
  const notes = warnings.filter((warning) => warning !== found.reason);
  const facts = [
    draft.callStatus,
    draft.model && `Model ${draft.model}`,
    draft.serialNumber && `Serial ${draft.serialNumber}`,
    draft.warrantyStatus,
  ].filter(Boolean);
  const contacts = [draft.primaryContact, draft.altContact].filter(Boolean).join(" / ");

  const add = async () => {
    setIsTried(true);
    if (problems.length > 0) return;
    setBusy("adding");
    setError(null);
    setErrorList([]);
    try {
      const result = await createAcerCalls(token, [callInput(draft)]);
      onCallAdded(savedSummary(draft.caseId.trim(), result));
      // The Case ID was put right by hand, so the call is saved under another id than the case
      // read from WhatsApp, which would then wait here for ever. Leave that case too. If that
      // fails, the call is saved all the same.
      if (savedCaseId(draft) !== found.caseId) {
        await dismissAcerWhatsappCase(token, found.caseId).catch(() => undefined);
      }
      onDone();
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Could not save the call.");
      setErrorList(saveProblems(caught));
    } finally {
      setBusy(null);
    }
  };

  const leave = async () => {
    setBusy("leaving");
    setError(null);
    setErrorList([]);
    try {
      await dismissAcerWhatsappCase(token, found.caseId);
      onDone();
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Could not leave the case.");
    } finally {
      setBusy(null);
    }
  };

  return (
    <article style={CARD} aria-label={`Case ${found.caseId}`}>
      <div style={{ display: "flex", flexWrap: "wrap", alignItems: "center", gap: 8 }}>
        <span className={`acerStatusTag ${kind}`}>{caseTag(kind)}</span>
        <strong style={{ fontSize: 15 }}>{found.caseId}</strong>
        {draft.customerName ? <span>· {draft.customerName}</span> : null}
      </div>

      <div style={REASON}>
        <strong>Why it waits: </strong>
        {found.reason}
      </div>

      <div style={MUTED}>
        Posted by {found.sender || "someone"} in “{found.group}”, {formatMoment(found.sentAt)}
      </div>

      {facts.length > 0 ? <div style={{ fontSize: 13 }}>{facts.join(" · ")}</div> : null}
      {draft.issueDescription ? (
        <div style={{ fontSize: 13 }}>
          <strong>Issue:</strong> {draft.issueDescription}
        </div>
      ) : null}
      {draft.fullAddress || draft.pincode ? (
        <div style={{ fontSize: 13 }}>
          <strong>Address:</strong> {[draft.fullAddress, draft.pincode].filter(Boolean).join(", ")}
        </div>
      ) : null}
      {contacts ? (
        <div style={{ fontSize: 13 }}>
          <strong>Contact:</strong> {contacts}
        </div>
      ) : null}
      {notes.length > 0 ? (
        <ul style={{ margin: 0, paddingLeft: 18, fontSize: 12.5, color: "#92400e" }}>
          {notes.map((note) => (
            <li key={note}>{note}</li>
          ))}
        </ul>
      ) : null}

      <details open={warnings.length > 0}>
        <summary style={{ cursor: "pointer", fontSize: 13, fontWeight: 600 }}>
          Details read from the message (change any that are wrong)
        </summary>
        <div style={FIELD_GRID}>
          {FIELDS.map(({ key, label }) => (
            <label key={key} style={LABEL}>
              {label}
              <input
                type="text"
                style={INPUT}
                value={draft[key]}
                disabled={busy !== null}
                aria-label={`${label}, case ${found.caseId}`}
                onChange={(event) => setDraft((current) => ({ ...current, [key]: event.target.value }))}
              />
            </label>
          ))}
        </div>
        {draft.sourceLine ? (
          <>
            <div style={{ ...MUTED, marginTop: 8 }}>As written in WhatsApp:</div>
            <pre style={SOURCE}>{draft.sourceLine}</pre>
          </>
        ) : null}
      </details>

      <div style={ACTIONS}>
        <label style={{ ...LABEL, gridAutoFlow: "column", alignItems: "center", gap: 8, fontSize: 13 }}>
          Branch
          <select
            style={INPUT}
            value={draft.regionCode}
            disabled={busy !== null}
            aria-label={`Branch for case ${found.caseId}`}
            onChange={(event) => setDraft((current) => ({ ...current, regionCode: event.target.value }))}
          >
            <option value="">Pick…</option>
            {regions.map((region) => (
              <option key={region.code} value={region.code}>
                {region.name}
              </option>
            ))}
          </select>
        </label>
        {found.regionCode && found.regionReason ? (
          <span style={{ ...MUTED, fontSize: 12.5 }}>
            Suggested {regionName(regions, found.regionCode)}: {found.regionReason}
          </span>
        ) : null}
      </div>

      {isLeaving ? (
        <div style={{ ...REASON, ...TONES.bad }} role="alert">
          <div style={{ marginBottom: 8 }}>
            Leave case {found.caseId}? It is not shown here again, even if it is posted again. It
            can still be added with “+ Add Acer calls”.
          </div>
          <div style={ACTIONS}>
            <button
              type="button"
              className="premiumActionBtn primary"
              disabled={busy !== null}
              onClick={() => void leave()}
            >
              {busy === "leaving" ? "Leaving…" : "Yes, leave it"}
            </button>
            <button
              type="button"
              className="premiumActionBtn secondary"
              disabled={busy !== null}
              onClick={() => setIsLeaving(false)}
            >
              Keep it
            </button>
          </div>
        </div>
      ) : (
        <div style={ACTIONS}>
          <button
            type="button"
            className="premiumActionBtn primary"
            disabled={busy !== null}
            aria-label={`${action} case ${found.caseId}`}
            onClick={() => void add()}
          >
            {busy === "adding" ? "Saving…" : action}
          </button>
          <button
            type="button"
            className="premiumActionBtn secondary"
            disabled={busy !== null}
            aria-label={`Leave case ${found.caseId}`}
            onClick={() => setIsLeaving(true)}
          >
            Leave it
          </button>
        </div>
      )}

      {isTried && problems.length > 0 ? (
        <ul className="acerPasteProblems" role="alert">
          {problems.map((problem) => (
            <li key={problem}>{problem}</li>
          ))}
        </ul>
      ) : null}

      {error ? (
        <div className="acerPasteError" role="alert">
          <strong>{error}</strong>
          {errorList.length > 0 ? (
            <ul>
              {errorList.map((problem) => (
                <li key={problem}>{problem}</li>
              ))}
            </ul>
          ) : null}
        </div>
      ) : null}
    </article>
  );
}

import { useEffect, useState, type CSSProperties, type ReactNode } from "react";
import { RTPLStatusDropdown, type StatusGroup } from "../../components/RTPLStatusDropdown";
import type { DropdownEngineer } from "../../lib/api/types";
import {
  getWiproCall,
  updateWiproCall,
  type WiproCallChange,
  type WiproCallDetails as Call,
} from "../../lib/wiproCallsApiClient";
import { formatMoment } from "../customerCheck/customerCheckFormat";
import { kindName } from "./wiproCalls";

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

const FIELD: CSSProperties = { display: "grid", gap: 4, fontSize: 13 };
const BOX: CSSProperties = { width: "100%", minHeight: 32 };

type Work = Pick<Call, "engineer" | "status" | "remarks">;
const WORK = ["engineer", "status", "remarks"] as const;

/** One Wipro call: what its messages say, and its engineer, status and remarks to change. */
export function WiproCallDetails({
  token,
  callId,
  version,
  engineers,
  statusGroups,
  onSaved,
  onBack,
}: Readonly<{
  token: string;
  callId: string;
  /** The call is loaded again when this changes, as the list behind it does by itself. */
  version: string;
  engineers: readonly DropdownEngineer[];
  statusGroups: readonly StatusGroup[];
  /** Something was changed: the list behind it is to be loaded again. */
  onSaved: () => void;
  onBack: () => void;
}>) {
  const [call, setCall] = useState<Call | null>(null);
  /** Why the last try failed. `call` is then from a try before it. */
  const [error, setError] = useState<string | null>(null);
  const [tries, setTries] = useState(0);
  /** Only what was typed or picked: the rest follows the call as it is loaded again. */
  const [draft, setDraft] = useState<Partial<Work>>({});
  const [isSaving, setIsSaving] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);
  const [savedNote, setSavedNote] = useState("");

  useEffect(() => {
    let isWanted = true;
    void getWiproCall(callId, token).then(
      (loaded) => {
        if (isWanted) {
          setCall(loaded);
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
  }, [token, callId, version, tries]);

  const changes: WiproCallChange = {};
  for (const field of WORK) {
    const value = draft[field]?.trim();
    if (call && value !== undefined && value !== call[field]) {
      changes[field] = value;
    }
  }
  const hasChanges = Object.keys(changes).length > 0;

  async function save(closed?: boolean) {
    if (!call) {
      return;
    }
    setIsSaving(true);
    setSaveError(null);
    setSavedNote("");
    try {
      const saved = await updateWiproCall(
        call.id,
        closed === undefined ? changes : { ...changes, closed },
        token,
      );
      setCall(saved);
      setDraft({});
      setSavedNote(
        closed === true ? "Closed." : closed === false ? "Opened again." : saved.closedAt && !call.closedAt ? "Saved. Its status closed the call." : "Saved.",
      );
      onSaved();
    } catch (caught) {
      setSaveError(caught instanceof Error ? caught.message : "Unknown error");
    } finally {
      setIsSaving(false);
    }
  }

  const shown = (field: keyof Work): string => draft[field] ?? call?.[field] ?? "";
  const engineer = shown("engineer");

  return (
    <div className="closedCalls" style={PLAIN}>
      <div>
        {/* In focus, so that a call opened far down the list is read from its top. */}
        <button type="button" className="ccBtn ccSm" autoFocus onClick={onBack}>
          ← All Wipro calls
        </button>
      </div>
      {error && (
        <div className="adminError" role="alert">
          {call ? "This call could not be updated." : "This call could not be loaded."} {error}{" "}
          <button type="button" className="ccBtn ccSm" onClick={() => setTries((count) => count + 1)}>
            Try again
          </button>
        </div>
      )}
      {!call ? (
        !error && <p className="muted">Loading the call…</p>
      ) : (
        <>
          <div className="adminPageHeader">
            <div>
              <h2>
                {call.ticketId}
                {call.problem && ` · ${call.problem}`}
              </h2>
              <small className="muted">
                Raised {formatMoment(call.raisedAt)}
                {call.raisedBy && ` by ${call.raisedBy}`} in {call.group}
                {call.closedAt &&
                  ` · Closed ${formatMoment(call.closedAt)}${call.closedBy && ` by ${call.closedBy}`}`}
              </small>
            </div>
            <div className="adminPageActions">
              <span className={`adminTag ${call.closedAt ? "good" : "warn"}`}>
                {call.closedAt ? "Closed" : "Open"}
              </span>
            </div>
          </div>

          <div className="adminGrid" style={PANELS}>
            <div className="panel">
              <h3>From the message</h3>
              {call.details.length === 0 ? (
                <p className="muted">The message gives nothing under a label.</p>
              ) : (
                <dl className="adminDefList">
                  {call.details.map(({ label, value }, index) => (
                    <div key={`${index} ${label}`} style={{ display: "contents" }}>
                      <dt>{label}</dt>
                      <dd style={{ overflowWrap: "anywhere", whiteSpace: "pre-wrap" }}>
                        {/^\+?[\d\s-]{10,}$/.test(value) ? (
                          <a href={`tel:${value.replace(/[\s-]/g, "")}`}>{value}</a>
                        ) : (
                          value || "—"
                        )}
                      </dd>
                    </div>
                  ))}
                </dl>
              )}
            </div>

            <div className="panel">
              <h3>Work on it</h3>
              <label style={FIELD}>
                Engineer
                <select
                  className="cellInput"
                  style={BOX}
                  value={engineer}
                  disabled={isSaving}
                  onChange={(event) => setDraft({ ...draft, engineer: event.target.value })}
                >
                  <option value="">Not assigned</option>
                  {engineers.map(({ id, engineerName }) => (
                    <option key={id} value={engineerName}>
                      {engineerName}
                    </option>
                  ))}
                  {engineer && !engineers.some(({ engineerName }) => engineerName === engineer) && (
                    <option value={engineer}>{engineer} (Inactive/Not in list)</option>
                  )}
                </select>
              </label>
              <div style={FIELD}>
                <span>Status</span>
                <RTPLStatusDropdown
                  value={shown("status")}
                  manualEntryRequiredLabel="Choose a status"
                  groups={statusGroups}
                  onChange={(status) => setDraft({ ...draft, status })}
                />
                <span className="ccHint">A closing status closes the call too.</span>
              </div>
              <label style={FIELD}>
                Remarks
                <textarea
                  className="cellInput"
                  // A textarea's own font is the typewriter one.
                  style={{ ...BOX, minHeight: 70, resize: "vertical", fontFamily: "inherit", fontSize: 13 }}
                  maxLength={2000}
                  value={shown("remarks")}
                  disabled={isSaving}
                  onChange={(event) => setDraft({ ...draft, remarks: event.target.value })}
                />
              </label>
              <div className="adminFormActions" style={{ alignItems: "center" }}>
                <button
                  type="button"
                  className="ccBtn ccPrimary"
                  disabled={isSaving || !hasChanges}
                  onClick={() => void save()}
                >
                  {isSaving ? "Saving…" : "Save"}
                </button>
                <button
                  type="button"
                  className="ccBtn"
                  disabled={isSaving}
                  onClick={() => void save(!call.closedAt)}
                >
                  {call.closedAt ? "Reopen call" : hasChanges ? "Save and close call" : "Close call"}
                </button>
                {savedNote && !hasChanges && (
                  <span className="ccHint" role="status">
                    {savedNote}
                  </span>
                )}
              </div>
              {saveError && (
                <p className="ccError" role="alert" style={{ margin: 0 }}>
                  Not saved. {saveError}
                </p>
              )}
            </div>
          </div>

          <div className="panel">
            <h3>Messages ({call.messages.length})</h3>
            {call.messages.length === 0 && <p className="muted">No message names this ticket now.</p>}
            {call.messages.map((message) => (
              <div key={message.id} style={{ borderTop: "1px solid var(--border)", paddingTop: 12 }}>
                <strong>{message.sender || "Unknown"}</strong>
                <span className="muted"> {formatMoment(message.sentAt)}</span>
                {kindName(message.kind) && (
                  <span className="adminTag neutral">{kindName(message.kind)}</span>
                )}
                {message.isDeleted && <span className="adminTag bad">Deleted in WhatsApp</span>}
                <Words>{message.text || "—"}</Words>
              </div>
            ))}
          </div>
        </>
      )}
    </div>
  );
}

/** Text as it was typed, line breaks included. */
const Words = ({ children }: Readonly<{ children: ReactNode }>) => (
  <p style={{ margin: "4px 0 0", whiteSpace: "pre-wrap", overflowWrap: "anywhere" }}>{children}</p>
);

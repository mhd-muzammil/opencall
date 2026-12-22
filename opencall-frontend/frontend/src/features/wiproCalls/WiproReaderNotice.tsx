import { useState, type CSSProperties, type FormEvent, type ReactNode } from "react";
import { requestWiproLinkCode, type WiproReader } from "../../lib/wiproCallsApiClient";
import { formatClock, formatMoment } from "../customerCheck/customerCheckFormat";
import { phoneText } from "./wiproCalls";

/** The two groups, until the reader has said which it looks for. */
const GROUPS = ["Wipro-Bank Project", "Wipro-Omega"];

const BOX: CSSProperties = {
  display: "grid",
  gap: 8,
  padding: "12px 14px",
  margin: "0 0 12px",
  borderRadius: 8,
  border: "1px solid var(--cc-line)",
  fontSize: 13,
};
const WARN: CSSProperties = { ...BOX, background: "var(--cc-warn-soft)", borderColor: "var(--cc-warn)" };
const BAD: CSSProperties = { ...BOX, background: "var(--cc-bad-soft)", borderColor: "var(--cc-bad)" };
const ASK: CSSProperties = { ...BOX, background: "var(--cc-primary-soft)", borderColor: "var(--cc-primary)" };

const CODE: CSSProperties = {
  fontSize: 30,
  fontWeight: 700,
  letterSpacing: "0.18em",
  fontFamily: "ui-monospace, SFMono-Regular, Menlo, Consolas, monospace",
};

/**
 * How the program that reads the two WhatsApp groups is doing, and, while no WhatsApp is
 * linked to it, the way to link one: a number is typed here, and the code WhatsApp gives for
 * it is shown here, to be typed on that phone.
 */
export function WiproReaderNotice({
  reader,
  token,
  onAsked,
}: Readonly<{
  reader: WiproReader;
  token: string;
  /** A code has been asked for: the list is to be loaded again. */
  onAsked: () => void;
}>) {
  const groups = reader.groups.length ? reader.groups.map(({ name }) => name) : GROUPS;
  const missing = reader.groups.filter(({ isFound }) => !isFound).map(({ name }) => name);
  const asking = reader.isLinkRequested || reader.state === "linking";

  if (reader.state === "never") {
    return (
      <div style={WARN} role="status">
        <strong>The WhatsApp reader has not been started yet.</strong>
        <span>
          Once it runs on the server, the calls written in {groupNames(groups)} show up here by
          themselves.
        </span>
      </div>
    );
  }
  if (reader.state === "silent") {
    return (
      <div style={BAD} role="alert">
        <strong>The WhatsApp reader has stopped.</strong>
        <span>
          It last reported {formatMoment(reader.reportedAt)}. New messages do not come in until it
          runs again.
        </span>
      </div>
    );
  }
  if (asking) {
    return (
      <div style={ASK} role="status">
        <strong>Asking WhatsApp for a link code for {phoneText(reader.linkPhone)}…</strong>
        <span>It shows up here in a few seconds.</span>
      </div>
    );
  }
  if (reader.state === "code" && reader.linkCode) {
    return (
      <div style={ASK} role="status">
        <strong>Type this code on the phone of {phoneText(reader.linkPhone)}:</strong>
        <span style={CODE} aria-label={`Link code ${reader.linkCode.split("").join(" ")}`}>
          {reader.linkCode}
        </span>
        <ol style={{ margin: 0, paddingLeft: 20 }}>
          <li>Open WhatsApp on that phone.</li>
          <li>On Android tap Menu ⋮ · On iPhone tap Settings.</li>
          <li>Tap Linked devices, then Link device.</li>
          <li>Tap “Link with phone number instead” and type this code.</li>
        </ol>
        <span className="ccHint">
          WhatsApp changes the code by itself every few minutes: type the one shown here.
        </span>
        <LinkForm token={token} onAsked={onAsked} label="Use another number" folded />
      </div>
    );
  }
  if (reader.state === "not_linked" || reader.state === "code") {
    return (
      <div style={WARN}>
        <strong>No WhatsApp is linked yet.</strong>
        <span>
          Type the WhatsApp number that is in {groupNames(groups)}, and get a code to link it with.
          The reader only reads those groups: it sends nothing and marks nothing as read.
        </span>
        {reader.detail && (
          <span className="ccError" role="alert" style={{ margin: 0 }}>
            {reader.detail}
          </span>
        )}
        <LinkForm token={token} onAsked={onAsked} label="Get link code" />
      </div>
    );
  }
  if (reader.state === "starting") {
    return (
      <div style={BOX} role="status">
        <strong>The WhatsApp reader is opening WhatsApp Web…</strong>
      </div>
    );
  }
  if (reader.state === "problem") {
    return (
      <div style={BAD} role="alert">
        <strong>The WhatsApp reader has a problem.</strong>
        <span>{reader.detail || "It tries again by itself."}</span>
      </div>
    );
  }
  // Linked.
  if (missing.length) {
    return (
      <div style={WARN} role="alert">
        <strong>
          The linked WhatsApp {phoneText(reader.phone)} is not in {groupNames(missing)}.
        </strong>
        <span>
          Add that number to the group, or link a number that is in it. The other calls still
          come in.
        </span>
        <LinkForm token={token} onAsked={onAsked} label="Link another number" folded />
      </div>
    );
  }
  return (
    <p className="ccSubline ccInk2" style={{ margin: "0 0 10px" }}>
      Read from WhatsApp {phoneText(reader.phone)}
      {reader.reportedAt && `, last at ${formatClock(reader.reportedAt)}`}.
    </p>
  );
}

const groupNames = (names: readonly string[]): ReactNode =>
  names.map((name, index) => (
    <span key={name}>
      {index > 0 && (index === names.length - 1 ? " and " : ", ")}“{name}”
    </span>
  ));

/** A number box and its button; `folded` keeps them behind that button until it is clicked. */
function LinkForm({
  token,
  onAsked,
  label,
  folded = false,
}: Readonly<{ token: string; onAsked: () => void; label: string; folded?: boolean }>) {
  const [isShown, setIsShown] = useState(!folded);
  const [phone, setPhone] = useState("");
  const [isSending, setIsSending] = useState(false);
  const [error, setError] = useState<string | null>(null);

  if (!isShown) {
    return (
      <div>
        <button type="button" className="ccBtn ccSm" onClick={() => setIsShown(true)}>
          {label}
        </button>
      </div>
    );
  }

  async function ask(event: FormEvent) {
    event.preventDefault();
    setIsSending(true);
    setError(null);
    try {
      await requestWiproLinkCode(phone, token);
      setPhone("");
      onAsked();
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Unknown error");
    } finally {
      setIsSending(false);
    }
  }

  return (
    <form onSubmit={(event) => void ask(event)} style={{ display: "flex", gap: 8, flexWrap: "wrap", alignItems: "center" }}>
      <input
        type="tel"
        className="cellInput"
        inputMode="tel"
        autoComplete="off"
        // A folded form is opened to be typed in.
        autoFocus={folded}
        required
        value={phone}
        onChange={(event) => setPhone(event.target.value)}
        placeholder="98765 43210"
        aria-label="WhatsApp number"
        style={{ width: 190, minHeight: 32 }}
      />
      <button type="submit" className="ccBtn ccPrimary" disabled={isSending || !phone.trim()}>
        {isSending ? "Asking…" : folded ? "Get link code" : label}
      </button>
      {error && (
        <span className="ccError" role="alert" style={{ margin: 0, flexBasis: "100%" }}>
          {error}
        </span>
      )}
    </form>
  );
}

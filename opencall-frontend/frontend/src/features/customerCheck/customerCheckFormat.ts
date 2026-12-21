import type { Quotation } from "../../lib/quotationApiClient";
import { formatMoney } from "../../lib/quotationFormat";
import { quotationStage } from "../../lib/quotationStage";
import { slaBucket, slaSecondsLeft } from "../../lib/fieldezSlaApiClient";
import { formatCountdown } from "../dashboard/components/SlaCell";
import type {
  CallState,
  CurrentStatusFrom,
  CustomerCheckCall,
  CustomerCheckQuotation,
  CustomerCheckSla,
  CustomerCheckWarranty,
  HistoryEntry,
} from "../../lib/customerCheckApiClient";

/** The wording and ordering of the Customer Check Status page, apart from its layout. */

/** The colours `.adminTag` has. */
export type Tone = "good" | "warn" | "bad" | "neutral";

export interface Chip {
  text: string;
  tone: Tone;
}

const INDIA = "Asia/Kolkata";

/** "2026-12-09" -> "09 Dec 2026". */
export function formatDay(day: string | null): string {
  const date = new Date(`${day ?? ""}T00:00:00Z`);
  return Number.isNaN(date.getTime())
    ? ""
    : date.toLocaleDateString("en-IN", {
        timeZone: "UTC",
        day: "2-digit",
        month: "short",
        year: "numeric",
      });
}

/** An instant as "09 Dec 2026, 9:12 am", in Indian time. */
export function formatMoment(iso: string | null): string {
  const date = new Date(iso ?? "");
  return Number.isNaN(date.getTime())
    ? ""
    : date.toLocaleString("en-IN", {
        timeZone: INDIA,
        day: "2-digit",
        month: "short",
        year: "numeric",
        hour: "numeric",
        minute: "2-digit",
        hour12: true,
      });
}

/** The Indian calendar day an instant falls on, as "09 Dec 2026". */
export function formatDate(iso: string | null): string {
  const date = new Date(iso ?? "");
  return Number.isNaN(date.getTime())
    ? ""
    : formatDay(date.toLocaleDateString("en-CA", { timeZone: INDIA }));
}

export function formatClock(iso: string): string {
  return new Date(iso).toLocaleTimeString("en-IN", {
    timeZone: INDIA,
    hour: "numeric",
    minute: "2-digit",
    hour12: true,
  });
}

export function countOf(count: number, noun: string): string {
  return `${count} ${noun}${count === 1 ? "" : "s"}`;
}

const STATE_CHIPS: Record<CallState, Chip> = {
  OPEN: { text: "Open", tone: "warn" },
  CLOSED: { text: "Closed", tone: "good" },
  CANCELLED: { text: "Cancelled", tone: "bad" },
  NOT_LISTED: { text: "Not in latest report", tone: "neutral" },
};

export function stateChip(state: CallState): Chip {
  return STATE_CHIPS[state];
}

/** What the brand's own status is called: HP calls live in FieldEZ, others in their portal. */
export function brandStatusName(brand: string): string {
  return brand === "HP" ? "FieldEZ status" : `${brand} portal status`;
}

/** Whose word the current status is. */
export function statusSource(from: CurrentStatusFrom, brand: string): string {
  switch (from) {
    case "EVENING":
      return "our Evening status";
    case "MORNING":
      return "our Morning status";
    case "BRAND":
      return brandStatusName(brand);
    case "":
      return "";
  }
}

/** The second line of a status: when it closed, or what it is waiting at. */
export function statusSummary(status: {
  state: CallState;
  closedOn: string | null;
  closedAs: string;
  currentStatus: string;
}): string {
  if (status.state === "CLOSED" || status.state === "CANCELLED") {
    return [formatDay(status.closedOn) || "Closing date not received", status.closedAs]
      .filter(Boolean)
      .join(" · ");
  }
  return status.currentStatus || "No status yet";
}

/** How long the call has been, or was, open. */
export function openFor(status: CustomerCheckCall["status"]): string {
  if (status.daysOpen === null) {
    return "";
  }
  const days = status.daysOpen === 0 ? "the same day" : countOf(status.daysOpen, "day");
  if (status.state === "OPEN") {
    return status.daysOpen === 0 ? "Created today" : `Open for ${days}`;
  }
  const verb = status.state === "CANCELLED" ? "Cancelled" : "Closed";
  return status.daysOpen === 0 ? `${verb} ${days}` : `${verb} after ${days}`;
}

export function slaView(sla: CustomerCheckSla, state: CallState, now: Date): Chip {
  if (state !== "OPEN") {
    // The countdown would go on running for a call nobody is working on.
    return { text: sla.slaStatus || "No longer counting", tone: "neutral" };
  }
  const bucket = slaBucket(sla, now);
  const seconds = slaSecondsLeft(sla.slaEndTime, now);
  if (bucket === "none") {
    return { text: "No SLA in FieldEZ", tone: "neutral" };
  }
  if (bucket === "breached") {
    return {
      text: seconds === null ? "SLA missed" : `SLA missed, over by ${formatCountdown(seconds)}`,
      tone: "bad",
    };
  }
  return {
    text: seconds === null ? "Within SLA" : `Within SLA, ${formatCountdown(seconds)} left`,
    tone: "good",
  };
}

export function warrantyView(warranty: CustomerCheckWarranty, today: string): Chip {
  switch (warranty.state) {
    case "IN_WARRANTY": {
      const left = Math.round((Date.parse(warranty.endDate ?? "") - Date.parse(today)) / 86_400_000);
      return {
        text: `In warranty until ${formatDay(warranty.endDate)}${left > 0 ? ` (${countOf(left, "day")} left)` : ""}`,
        tone: "good",
      };
    }
    case "EXPIRED":
      return { text: `Expired on ${formatDay(warranty.endDate)}`, tone: "bad" };
    case "NOT_FOUND":
      return { text: "HP has no warranty dates for this serial number", tone: "neutral" };
    case "NOT_CHECKED":
      return { text: "Not checked with HP yet", tone: "neutral" };
    case "NO_SERIAL":
      return { text: "No serial number on this call", tone: "neutral" };
    case null:
      return { text: warranty.text || "Not known", tone: "neutral" };
  }
}

/** The amount with both taxes, as the Quotations page shows it. */
export function quotationAmount(quotation: CustomerCheckQuotation): string {
  const tax = (quotation.sgstPercent + quotation.cgstPercent) / 100;
  return `₹${formatMoney(quotation.baseAmount * (1 + tax))}`;
}

/** The Quotations page's own word for where a quotation has got to. */
export function quotationStageLabel(quotation: CustomerCheckQuotation): string {
  const { paymentStatus, sentAt, replySeenAt, paymentSignal } = quotation;
  return quotationStage({ paymentStatus, sentAt, replySeenAt, paymentSignal } as Quotation).label;
}

export function quotationKind(kind: string | null): string {
  return kind === "VISIT" ? "Visit" : kind === "PART" ? "Part" : "";
}

/** How urgent a mail reads, in the Customer Emails page's words. Null for an ordinary one. */
export function mailChip(escalation: string): Chip | null {
  switch (escalation) {
    case "HIGH":
      return { text: "Escalation", tone: "bad" };
    case "WATCH":
      return { text: "Needs a look", tone: "warn" };
    default:
      return null;
  }
}

export interface HistoryDay {
  day: string;
  entries: HistoryEntry[];
}

/**
 * Both halves of the history as one, the newest day first. Within a day: what has a time, in
 * order, then what is only known to have happened that day.
 */
export function groupHistory(
  events: readonly HistoryEntry[],
  changes: readonly HistoryEntry[],
): HistoryDay[] {
  const days = new Map<string, HistoryEntry[]>();
  for (const entry of [...changes, ...events]) {
    const entries = days.get(entry.day);
    if (entries) {
      entries.push(entry);
    } else {
      days.set(entry.day, [entry]);
    }
  }
  const timeOf = (entry: HistoryEntry): number =>
    entry.at ? Date.parse(entry.at) : Number.MAX_SAFE_INTEGER;
  return [...days]
    .sort(([a], [b]) => b.localeCompare(a))
    .map(([day, entries]) => ({
      day,
      entries: entries.sort((a, b) => timeOf(a) - timeOf(b)),
    }));
}

/** What a history line says after its title. */
export function historyText(entry: HistoryEntry): string {
  if (entry.from && entry.to) {
    return `${entry.from} → ${entry.to}`;
  }
  if (entry.from) {
    return `${entry.from} → removed`;
  }
  return entry.to || entry.detail;
}

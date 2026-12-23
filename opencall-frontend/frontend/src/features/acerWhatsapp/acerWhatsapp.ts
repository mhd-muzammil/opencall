import type { AcerCallFields, CreateAcerCallsResult } from "../../lib/brandCallApiClient";
import type { AcerWhatsappCase, AcerWhatsappOverview } from "../../lib/acerWhatsappApiClient";
import { formatMoment } from "../customerCheck/customerCheckFormat";

/** The wording and the rules of the "From WhatsApp" button on the Acer tab, apart from its layout. */

/** The group read, until the reader has said which it reads. */
export const ACER_GROUP = "Renderways- Acer";

/** The reader reports every half minute while it reads: longer than this, and it has stopped. */
export const READER_SILENCE_MS = 15 * 60 * 1000;

/** The fields of a call, in Acer's column order, as "+ Add Acer calls" shows them. */
export const FIELDS: ReadonlyArray<{ key: keyof AcerCallFields; label: string }> = [
  { key: "caseId", label: "Case ID" },
  { key: "customerName", label: "Customer Name" },
  { key: "callStatus", label: "Call Status" },
  { key: "serviceType", label: "Service Type" },
  { key: "model", label: "Model" },
  { key: "productCategory", label: "Product Category" },
  { key: "serialNumber", label: "Serial Number" },
  { key: "issueDescription", label: "Issue Description" },
  { key: "warrantyStatus", label: "Warranty Status" },
  { key: "fullAddress", label: "Full Address" },
  { key: "pincode", label: "Pincode" },
  { key: "altContact", label: "Alt Contact" },
  { key: "primaryContact", label: "Primary Contact" },
];

/** What a case to check is, against what is in OpenCall. */
export type CaseKind = "new" | "closed" | "deleted";

export function caseKind(existing: AcerWhatsappCase["existing"]): CaseKind {
  if (!existing) return "new";
  if (existing.deletedAt) return "deleted";
  return existing.closedAt ? "closed" : "new";
}

/** The short tag beside the case. Its class is `acerStatusTag <kind>`. */
export function caseTag(kind: CaseKind): string {
  switch (kind) {
    case "closed":
      return "Closed in OpenCall";
    case "deleted":
      return "Deleted in OpenCall";
    default:
      return "New case";
  }
}

/** The button that saves it, saying what saving does. */
export function addLabel(kind: CaseKind): string {
  switch (kind) {
    case "closed":
      return "Reopen";
    case "deleted":
      return "Add back";
    default:
      return "Add";
  }
}

export type Tone = "good" | "warn" | "bad";

/** How the reading of the group is doing, in one sentence. */
export function readerLine(reader: AcerWhatsappOverview["reader"], now: Date): { tone: Tone; text: string } {
  if (!reader) {
    return {
      tone: "warn",
      text: `The group “${ACER_GROUP}” has not been read yet. Once the WhatsApp reader reads it, new cases posted there are added by themselves.`,
    };
  }
  const names = reader.groups.map(({ name }) => `“${name}”`).join(", ") || `“${ACER_GROUP}”`;
  const missing = reader.groups.filter(({ isFound }) => !isFound).map(({ name }) => `“${name}”`);
  const readAt = formatMoment(reader.readAt);
  if (now.getTime() - new Date(reader.readAt).getTime() > READER_SILENCE_MS) {
    return {
      tone: "bad",
      text: `${names} was last read ${readAt}. New cases do not come in until the WhatsApp reader reads again: the Wipro tab shows how it is doing.`,
    };
  }
  if (missing.length > 0) {
    return {
      tone: "bad",
      text: `The linked WhatsApp is not in ${missing.join(", ")}, so no cases are read from it. Last looked ${readAt}.`,
    };
  }
  return { tone: "good", text: `Reading ${names}. Last read ${readAt}.` };
}

/** A case, as the person may change it before adding it. */
export interface CaseDraft extends AcerCallFields {
  regionCode: string;
  sourceLine: string;
}

export function draftOf(found: AcerWhatsappCase): CaseDraft {
  const fields = Object.fromEntries(
    FIELDS.map(({ key }) => [key, String(found.fields?.[key] ?? "")]),
  ) as unknown as AcerCallFields;
  return {
    ...fields,
    caseId: fields.caseId || found.caseId,
    regionCode: found.regionCode ?? "",
    sourceLine: String(found.fields?.sourceLine ?? ""),
  };
}

/**
 * The key of a case's card. An edited WhatsApp message keeps its time but is read again, so the
 * key also holds what was read: a case read again gets a new card, with its details as they read now.
 */
export function caseKey(found: AcerWhatsappCase): string {
  const { caseId, sentAt, reason, regionCode, regionReason, fields } = found;
  return JSON.stringify([caseId, sentAt, reason, regionCode, regionReason, fields]);
}

/** What still stops the case being added. The server checks the same again. */
export function blockingProblems(draft: CaseDraft): string[] {
  const problems: string[] = [];
  const caseId = draft.caseId.trim();
  if (!caseId) problems.push("Case ID is missing.");
  else if (!/^[A-Za-z0-9][A-Za-z0-9/_-]*$/.test(caseId)) {
    problems.push("Case ID may only hold letters, digits, -, _ and /.");
  }
  if (!draft.customerName.trim()) problems.push("Customer Name is missing.");
  if (!draft.regionCode) problems.push("Pick the branch.");
  return problems;
}

/** What createAcerCalls is sent for the case. */
export function callInput(draft: CaseDraft): AcerCallFields & { regionCode: string; sourceLine: string } {
  return {
    caseId: draft.caseId.trim(),
    customerName: draft.customerName,
    callStatus: draft.callStatus,
    serviceType: draft.serviceType,
    model: draft.model,
    productCategory: draft.productCategory,
    serialNumber: draft.serialNumber,
    issueDescription: draft.issueDescription,
    warrantyStatus: draft.warrantyStatus,
    fullAddress: draft.fullAddress,
    pincode: draft.pincode,
    altContact: draft.altContact,
    primaryContact: draft.primaryContact,
    regionCode: draft.regionCode,
    sourceLine: draft.sourceLine,
  };
}

/** The Case ID the call is saved under: the server keeps it trimmed and in capitals. */
export function savedCaseId(draft: CaseDraft): string {
  return callInput(draft).caseId.toUpperCase();
}

/** What the save did, for the notice on the Acer tab. */
export function savedSummary(caseId: string, result: CreateAcerCallsResult): string {
  if (result.reopened.length > 0) return `Acer case ${caseId} reopened`;
  if (result.created.length > 0) return `Acer case ${caseId} added`;
  return `Acer case ${caseId} is already open`;
}

export function regionName(regions: AcerWhatsappOverview["regions"], code: string): string {
  return regions.find((region) => region.code === code)?.name ?? (code || "No branch");
}

/** The badge on the button: the cases waiting for a person. */
export function waitingCount(overview: AcerWhatsappOverview | null): number {
  return overview?.isReady ? overview.toCheck.length : 0;
}

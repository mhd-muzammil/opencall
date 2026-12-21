import { WEB_API_BASE_URL } from "./api/webApiClient";
import { readJson } from "./api/http";

/**
 * Customer Check Status client. Read only.
 *
 * The types mirror what the backend's customerCheckService returns; they are declared here
 * for the same reason renewalApiClient declares its own.
 */

/** NOT_LISTED: missing from the newest report, and nothing says it was closed. */
export type CallState = "OPEN" | "CLOSED" | "CANCELLED" | "NOT_LISTED";

export interface CustomerCheckReport {
  /** YYYY-MM-DD. */
  date: string;
  /** ISO. */
  madeAt: string;
}

export interface CustomerCheckListItem {
  ticketId: string;
  caseId: string;
  brand: string;
  region: string;
  customerName: string;
  accountName: string;
  phone: string;
  email: string;
  product: string;
  serial: string;
  createdAt: string | null;
  status: {
    state: CallState;
    closedOn: string | null;
    closedAs: string;
    currentStatus: string;
    currentStatusFrom: CurrentStatusFrom;
  };
  matchedOn: string[];
  /** YYYY-MM-DD of the last report that had the call; null when it is in the newest one. */
  lastSeen: string | null;
}

/** BRAND: the status where the brand keeps its calls, FieldEZ for HP and its portal for Acer. */
export type CurrentStatusFrom = "EVENING" | "MORNING" | "BRAND" | "";

export interface CustomerCheckSearchResult {
  /** Null when no report exists yet. */
  report: CustomerCheckReport | null;
  results: CustomerCheckListItem[];
  /** Every match; `results` holds the first ones. */
  total: number;
  olderReportsSkipped: boolean;
}

export interface CustomerCheckPart {
  description: string;
  partNumber: string;
  orderNumber: string;
  shipmentStatus: string;
  installedStatus: string;
  awb: string;
  expectedOn: string | null;
}

export interface CustomerCheckSla {
  slaStatus: string;
  slaPolicy: string;
  slaEndTime: string | null;
  fetchedAt: string;
}

export interface CustomerCheckWarranty {
  /** Null for an Acer call, and when it could not be read. */
  state: "IN_WARRANTY" | "EXPIRED" | "NOT_FOUND" | "NOT_CHECKED" | "NO_SERIAL" | null;
  startDate: string | null;
  endDate: string | null;
  checkedAt: string | null;
  /** The Acer portal's own words. */
  text: string;
}

export interface CustomerCheckFeedback {
  callStatus: string;
  feedback: string;
  remarks: string;
  updatedBy: string;
  updatedAt: string;
}

export interface CustomerCheckQuotation {
  number: string;
  kind: string | null;
  date: string;
  orderNumber: string;
  baseAmount: number;
  sgstPercent: number;
  cgstPercent: number;
  createdAt: string;
  sentAt: string | null;
  sentTo: string;
  sendCount: number;
  replySeenAt: string | null;
  paymentSignal: string;
  paymentStatus: string;
  paidAt: string | null;
  /** False when it was made for another WO of the same case. */
  forThisCall: boolean;
}

export interface CustomerCheckMail {
  id: string;
  from: string;
  subject: string;
  preview: string;
  receivedAt: string;
  repliedAt: string | null;
  escalation: string;
  isAutoReply: boolean;
  /** False when only the sender's address ties the mail to this call. */
  namesThisCall: boolean;
}

export type HistoryKind =
  | "CREATED"
  | "BRAND_STATUS"
  | "STATUS"
  | "ENGINEER"
  | "PART"
  | "REGION"
  | "REMARK"
  | "VENDOR"
  | "MAIL"
  | "QUOTATION"
  | "FEEDBACK"
  | "CLOSED"
  | "REOPENED";

export interface HistoryEntry {
  /** YYYY-MM-DD, IST. */
  day: string;
  /** ISO, when the moment is known; null when only the day is. */
  at: string | null;
  kind: HistoryKind;
  title: string;
  /** Empty for the first value seen. */
  from: string;
  /** Empty when it was removed. */
  to: string;
  detail: string;
}

export interface CustomerCheckCall {
  ticketId: string;
  caseId: string;
  brand: string;
  region: string;
  customerName: string;
  accountName: string;
  report: CustomerCheckReport & { newest: boolean };
  status: {
    state: CallState;
    closedOn: string | null;
    closedAs: string;
    closedBy: string;
    closingRemarks: string;
    failureCode: string;
    resolution: string;
    currentStatus: string;
    currentStatusFrom: CurrentStatusFrom;
    notes: string[];
    brandStatus: string;
    /** Days `brandStatus` has not moved. */
    brandStatusDays: number | null;
    daysOpen: number | null;
  };
  customer: {
    type: string;
    phone: string;
    alternatePhone: string;
    email: string;
    location: string;
    address: string;
    city: string;
    state: string;
    pincode: string;
  };
  call: {
    createdAt: string | null;
    product: string;
    productLine: string;
    productNumber: string;
    serial: string;
    problem: string;
    serviceType: string;
    segment: string;
    priority: string;
    engineer: string;
    fieldezEngineer: string;
    fieldezRemarks: string;
    part: string;
    parts: CustomerCheckPart[];
    remarks: string;
    notes: string;
    rca: string;
    vendors: { name: string; assignedAt: string }[];
  };
  sla: CustomerCheckSla | null;
  warranty: CustomerCheckWarranty;
  feedback: CustomerCheckFeedback | null;
  /** Null when this login may not see quotations. */
  quotations: CustomerCheckQuotation[] | null;
  waitingQuotations: { kind: string; since: string }[];
  mails: CustomerCheckMail[];
  mailTotal: number;
  otherCalls: CustomerCheckListItem[];
  otherCallTotal: number;
  events: HistoryEntry[];
  /** Parts of the page that could not be read this time. */
  unavailable: string[];
}

export interface CustomerCheckHistory {
  entries: HistoryEntry[];
  /** The earliest day read, when the call goes back further than that. */
  since: string | null;
}

async function get<T>(
  token: string,
  path: string,
  params: Record<string, string>,
  signal: AbortSignal,
): Promise<T> {
  const response = await fetch(
    `${WEB_API_BASE_URL}/api/v1/customer-check/${path}?${new URLSearchParams(params)}`,
    { headers: { Authorization: `Bearer ${token}` }, cache: "no-store", signal },
  );
  return readJson<T>(response);
}

export function searchCustomerCheck(
  token: string,
  text: string,
  signal: AbortSignal,
): Promise<CustomerCheckSearchResult> {
  return get(token, "search", { q: text }, signal);
}

export function getCustomerCheckCall(
  token: string,
  ticketId: string,
  signal: AbortSignal,
): Promise<CustomerCheckCall> {
  return get(token, "call", { ticketId }, signal);
}

/** The slower part of a call: what changed from day to day. */
export function getCustomerCheckHistory(
  token: string,
  ticketId: string,
  signal: AbortSignal,
): Promise<CustomerCheckHistory> {
  return get(token, "history", { ticketId }, signal);
}

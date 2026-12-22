import { WEB_API_BASE_URL } from "./api/webApiClient";
import { readJson } from "./api/http";

/**
 * The Wipro tab of the Open Call Report: the calls raised in the two Wipro WhatsApp groups,
 * which a reader program of their own keeps in the database, and the work done on them here.
 * SUPER_ADMIN only.
 *
 * The types mirror what the backend's services/wiproCalls/wiproCallService.ts returns.
 */

export interface WiproMessage {
  id: string;
  group: string;
  sender: string;
  /** WhatsApp's name for it: "chat" is text, others are "image", "document", "ptt"… */
  kind: string;
  text: string;
  /** ISO. */
  sentAt: string;
  isDeleted: boolean;
}

export interface WiproCall {
  id: string;
  ticketId: string;
  group: string;
  /** ISO: when the first message about it was sent. */
  raisedAt: string;
  raisedBy: string;
  problem: string;
  customer: string;
  phone: string;
  address: string;
  engineer: string;
  status: string;
  remarks: string;
  /** ISO; null while the call is open. */
  closedAt: string | null;
  closedBy: string;
}

export interface WiproCallRow extends WiproCall {
  messageCount: number;
  lastMessage: WiproMessage;
}

export interface WiproDetail {
  label: string;
  value: string;
}

export interface WiproCallDetails extends WiproCall {
  /** What the message says, label by label. */
  details: WiproDetail[];
  /** Everything written about the call, the oldest first. */
  messages: WiproMessage[];
}

export interface WiproGroupState {
  name: string;
  /** Whether the linked number is in a group of this name. */
  isFound: boolean;
}

export type WiproReaderState =
  /** It has not been started yet. */
  | "never"
  /** It no longer reports. */
  | "silent"
  | "starting"
  | "not_linked"
  | "linking"
  | "code"
  | "linked"
  | "problem";

export interface WiproReader {
  state: WiproReaderState;
  detail: string;
  /** The number that is linked. */
  phone: string;
  groups: WiproGroupState[];
  reportedAt: string | null;
  /** "ABCD-EFGH" while WhatsApp shows one. */
  linkCode: string | null;
  /** The number the last code was asked for. */
  linkPhone: string;
  /** A code was asked for, and the reader has not taken it up yet. */
  isLinkRequested: boolean;
}

export interface WiproCounts {
  open: number;
  closed: number;
}

export interface WiproCallList {
  counts: WiproCounts;
  reader: WiproReader;
  /** The newest first. Empty in the "messages" view. */
  calls: WiproCallRow[];
  /** Messages that name no ticket, in the "messages" view. */
  messages: WiproMessage[];
  /** Not the page asked for when the list has become shorter than that. */
  page: number;
  pages: number;
}

export interface WiproCallsQuery {
  view: "open" | "closed" | "all" | "messages";
  /** Ticket no, engineer, status, remarks, or a message's words or sender. */
  search: string;
  page: number;
}

/** Only what is to change. `closed` true closes the call, false opens it again. */
export interface WiproCallChange {
  engineer?: string;
  status?: string;
  remarks?: string;
  closed?: boolean;
}

async function send<T>(
  path: string,
  token: string,
  { method = "GET", body, signal }: { method?: string; body?: unknown; signal?: AbortSignal } = {},
): Promise<T> {
  const response = await fetch(`${WEB_API_BASE_URL}/api/v1/wipro-calls${path}`, {
    method,
    headers: {
      Authorization: `Bearer ${token}`,
      ...(body !== undefined && { "Content-Type": "application/json" }),
    },
    ...(body !== undefined && { body: JSON.stringify(body) }),
    cache: "no-store",
    ...(signal && { signal }),
  });
  return readJson<T>(response);
}

export function getWiproCalls(
  { view, search, page }: WiproCallsQuery,
  token: string,
  signal: AbortSignal,
): Promise<WiproCallList> {
  return send(`?${new URLSearchParams({ view, search, page: String(page) })}`, token, { signal });
}

export function getWiproCallCounts(token: string, signal: AbortSignal): Promise<WiproCounts> {
  return send("/counts", token, { signal });
}

export function getWiproCall(id: string, token: string): Promise<WiproCallDetails> {
  return send(`/${encodeURIComponent(id)}`, token);
}

export function updateWiproCall(
  id: string,
  change: WiproCallChange,
  token: string,
): Promise<WiproCallDetails> {
  return send(`/${encodeURIComponent(id)}`, token, { method: "PATCH", body: change });
}

/** Has the reader ask WhatsApp for a link code for `phone`; it shows up in the list's reader. */
export function requestWiproLinkCode(phone: string, token: string): Promise<WiproReader> {
  return send("/link-code", token, { method: "POST", body: { phone } });
}

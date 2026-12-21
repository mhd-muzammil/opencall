import { WEB_API_BASE_URL } from "./api/webApiClient";
import { readJson } from "./api/http";

/**
 * The Renderways Ticket tab of the Open Call Report: the tickets raised in the Renderways
 * website and app, read live. Read only, SUPER_ADMIN only. The details of one ticket come
 * from ticketingApiClient.
 *
 * The types mirror what the backend's services/renderwaysTickets returns.
 */

export interface RenderwaysTicketRow {
  id: string;
  ticketNumber: string;
  subject: string;
  category: string;
  serviceMode: string;
  priority: string;
  status: string;
  isOverdue: boolean;
  /** ISO. */
  createdAt: string;
  updatedAt: string;
  customerName: string;
  customerPhone: string;
  technicianName: string;
  device: { type: string; brand: string; model: string; serialNumber: string };
  location: { line1: string; city: string; pincode: string };
}

export interface RenderwaysTicketCounts {
  open: number;
  closed: number;
}

export interface RenderwaysTicketList {
  counts: RenderwaysTicketCounts;
  /** The newest first. */
  tickets: RenderwaysTicketRow[];
  /** Not the page asked for when the list has become shorter than that. */
  page: number;
  pages: number;
  /** A search found more than it lists. */
  more: boolean;
}

export interface RenderwaysTicketsQuery {
  view: "open" | "closed" | "all";
  /** Ticket number, problem, or the customer's name, phone, email or company. */
  search: string;
  page: number;
}

async function get<T>(path: string, token: string, signal: AbortSignal): Promise<T> {
  const response = await fetch(`${WEB_API_BASE_URL}/api/v1/renderways-tickets${path}`, {
    headers: { Authorization: `Bearer ${token}` },
    cache: "no-store",
    signal,
  });
  return readJson<T>(response);
}

export function getRenderwaysTickets(
  { view, search, page }: RenderwaysTicketsQuery,
  token: string,
  signal: AbortSignal,
): Promise<RenderwaysTicketList> {
  return get(`?${new URLSearchParams({ view, search, page: String(page) })}`, token, signal);
}

export function getRenderwaysTicketCounts(
  token: string,
  signal: AbortSignal,
): Promise<RenderwaysTicketCounts> {
  return get("/counts", token, signal);
}

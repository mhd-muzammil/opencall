import { WEB_API_BASE_URL } from "./api/webApiClient";
import { readJson } from "./api/http";

/**
 * AMC / Warranty Renewal Pipeline client.
 *
 * Types are declared here rather than imported from `@opencall/shared` because the
 * frontend's copy of the shared package does not carry them (same reason
 * `partsCatalogApiClient` and `quotationApiClient` declare their own). They mirror
 * `shared/src/types/renewal.ts` on the API side, which re-validates everything anyway.
 */

export type RenewalLeadStatus =
  | "New"
  | "Contacted"
  | "Quoted"
  | "Won"
  | "Lost"
  | "Not Interested";

export const RENEWAL_LEAD_STATUSES: readonly RenewalLeadStatus[] = [
  "New",
  "Contacted",
  "Quoted",
  "Won",
  "Lost",
  "Not Interested",
];

export type RenewalWindow =
  | "EXPIRING_30"
  | "EXPIRING_60"
  | "EXPIRING_90"
  | "EXPIRED"
  | "LATER"
  | "PENDING"
  | "ALL";

export type RenewalContactFilter = "ALL" | "HAS" | "NONE";
export type RenewalWarrantyState = "DATED" | "QUEUED" | "NOT_FOUND" | "PENDING";
export type RenewalLeadSource = "RAW" | "WARRANTY" | "BOTH";

export interface RenewalLeadRow {
  serial: string;
  startDate: string | null;
  /** null while the HP lookup is pending (older API builds always send a date). */
  endDate: string | null;
  daysLeft: number | null;
  warrantyState?: RenewalWarrantyState;
  productNumber: string | null;
  customerName: string;
  accountName: string;
  contact: string;
  customerMail: string;
  product: string;
  workLocation: string;
  regionName: string;
  ticketId: string;
  lastSeenDate: string | null;
  status: RenewalLeadStatus;
  owner: string;
  remarks: string;
  updatedAt: string | null;
  // Added with the HP raw data; optional so an older API build still renders.
  source?: RenewalLeadSource;
  segment?: string;
  coverageAtLastCall?: string;
  customerType?: string;
  city?: string;
  pincode?: string;
  rawCallCount?: number;
  latestRawCall?: string | null;
  hasContact?: boolean;
  contactSource?: string;
  readyToPitch?: boolean;
  contactName?: string;
  contactPhone?: string;
  contactEmail?: string;
}

export interface RenewalPipelineSummary {
  total: number;
  expiring30: number;
  expiring60: number;
  expiring90: number;
  expired: number;
  later?: number;
  pending?: number;
  readyToPitch?: number;
  noContact?: number;
  byStatus: Record<RenewalLeadStatus, number>;
}

export interface RenewalDataFreshness {
  rawCalls: number;
  rawSyncedAt: string | null;
  rawGeneratedAt: string | null;
  indexBuiltAt: string | null;
  lastError: string;
}

export interface RenewalPipelineResponse {
  rows: RenewalLeadRow[];
  summary: RenewalPipelineSummary;
  available: boolean;
  matching?: number;
  offset?: number;
  limit?: number;
  freshness?: RenewalDataFreshness | null;
  facets?: { segments: string[]; coverages: string[] };
}

export interface SaveRenewalLeadResponse {
  serial: string;
  status: RenewalLeadStatus;
  owner: string;
  remarks: string;
  contactName?: string;
  contactPhone?: string;
  contactEmail?: string;
  updatedAt: string;
}

export interface RenewalQuery {
  window?: RenewalWindow;
  status?: RenewalLeadStatus | "ALL";
  search?: string;
  contact?: RenewalContactFilter;
  segment?: string;
  coverage?: string;
  /** ASP work-location code. */
  region?: string;
  readyOnly?: boolean;
  offset?: number;
  limit?: number;
  /** Everything matching (for the CSV export). */
  exportAll?: boolean;
}

export interface RenewalRawSyncResult {
  changed: boolean;
  totalRows: number;
  imported: number;
  skippedNoSerial: number;
  repairedLayout: number;
  index: { mode: string; serials: number; withContact: number; ms: number } | null;
}

function authHeaders(token: string): HeadersInit {
  return { Authorization: `Bearer ${token}` };
}

/** The query string for a pipeline read — also the client-side cache key. */
export function renewalQueryString(params: RenewalQuery): string {
  const qs = new URLSearchParams();
  if (params.window) qs.set("window", params.window);
  if (params.status && params.status !== "ALL") qs.set("status", params.status);
  if (params.search) qs.set("search", params.search);
  if (params.contact && params.contact !== "ALL") qs.set("contact", params.contact);
  if (params.segment) qs.set("segment", params.segment);
  if (params.coverage) qs.set("coverage", params.coverage);
  if (params.region) qs.set("region", params.region);
  if (params.readyOnly) qs.set("ready", "1");
  if (params.offset) qs.set("offset", String(params.offset));
  if (params.limit) qs.set("limit", String(params.limit));
  if (params.exportAll) qs.set("export", "1");
  return qs.toString();
}

export async function getRenewalPipeline(
  token: string,
  params: RenewalQuery = {},
  signal?: AbortSignal,
): Promise<RenewalPipelineResponse> {
  const qs = renewalQueryString(params);
  const response = await fetch(
    `${WEB_API_BASE_URL}/api/v1/renewal/leads${qs ? `?${qs}` : ""}`,
    { headers: authHeaders(token), cache: "no-store", ...(signal ? { signal } : {}) },
  );
  return readJson<RenewalPipelineResponse>(response);
}

export async function saveRenewalLead(
  token: string,
  input: {
    serial: string;
    status: RenewalLeadStatus;
    owner: string;
    remarks: string;
    contactName?: string;
    contactPhone?: string;
    contactEmail?: string;
  },
): Promise<SaveRenewalLeadResponse> {
  const response = await fetch(`${WEB_API_BASE_URL}/api/v1/renewal/leads`, {
    method: "PUT",
    headers: { ...authHeaders(token), "Content-Type": "application/json" },
    body: JSON.stringify(input),
  });
  return readJson<SaveRenewalLeadResponse>(response);
}

/** SUPER_ADMIN: fetch the HP raw data now and rebuild the pipeline. */
export async function syncRenewalRawData(token: string): Promise<RenewalRawSyncResult> {
  const response = await fetch(`${WEB_API_BASE_URL}/api/v1/renewal/sync-raw`, {
    method: "POST",
    headers: authHeaders(token),
  });
  return readJson<RenewalRawSyncResult>(response);
}

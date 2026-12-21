import { WEB_API_BASE_URL } from "./api/webApiClient";
import { readJson } from "./api/http";

/**
 * The closed Acer calls of a period, for the Acer tab of the Closed Calls page. Read only.
 *
 * The types mirror what the backend's acerClosedCallsService returns.
 */

export interface AcerClosedCall {
  caseId: string;
  ticketId: string;
  /** ASP code. */
  regionCode: string;
  customerName: string;
  phone: string;
  altPhone: string;
  address: string;
  pincode: string;
  model: string;
  productCategory: string;
  serial: string;
  problem: string;
  warrantyStatus: string;
  serviceType: string;
  /** ISO: when the call was entered in OpenCall. */
  enteredAt: string;
  /** ISO. */
  closedAt: string;
  closedStatus: string;
  closedBy: string;
  engineer: string;
  remarks: string;
}

export interface AcerClosedRegion {
  /** ASP code. */
  code: string;
  closed: number;
  cancelled: number;
}

export interface AcerClosedCalls {
  /** Every closed call of the period, by region, the regions without one included. */
  regions: AcerClosedRegion[];
  /** YYYY-MM-DD of the first closing ever; null when nothing has closed yet. */
  firstClosedOn: string | null;
  /** The last one closed first. A very long period can have more calls than are sent. */
  calls: AcerClosedCall[];
}

/** The days are YYYY-MM-DD and both included; "" leaves that end open. */
export async function getAcerClosedCalls(
  token: string,
  period: { from: string; to: string },
  signal: AbortSignal,
): Promise<AcerClosedCalls> {
  const response = await fetch(
    `${WEB_API_BASE_URL}/api/v1/acer-closed-calls?${new URLSearchParams(period)}`,
    { headers: { Authorization: `Bearer ${token}` }, cache: "no-store", signal },
  );
  return readJson<AcerClosedCalls>(response);
}

import { WEB_API_BASE_URL } from "./api/webApiClient";
import { readJson } from "./api/http";
import type { AcerCallFields } from "./brandCallApiClient";

/**
 * Acer calls read from the WhatsApp group "Renderways- Acer" (backend: /api/v1/acer-whatsapp).
 * A new case posted there becomes an Acer call by itself; the ones it could not add by
 * itself wait here for a person, who adds them through the usual createAcerCalls, or leaves
 * them. SUPER_ADMIN only.
 *
 * The types mirror what the backend's services/acerWhatsapp/acerWhatsappService.ts returns.
 */

/** The call as read from its line in the message, as "+ Add Acer calls" reads a line. */
export interface AcerWhatsappFields extends AcerCallFields {
  sourceLine: string;
  warnings: string[];
}

/** A case that was not added by itself. */
export interface AcerWhatsappCase {
  caseId: string;
  group: string;
  sender: string;
  /** ISO: when the message was sent. */
  sentAt: string;
  /** Why it was not added by itself. */
  reason: string;
  /** The branch suggested for it; "" when none could be picked. */
  regionCode: string;
  regionReason: string;
  fields: AcerWhatsappFields;
  /** The call it already is in OpenCall, closed or deleted; null for a new case. */
  existing: { createdAt: string; closedAt: string | null; deletedAt: string | null } | null;
}

/** A case added by itself today. */
export interface AcerWhatsappAdded {
  caseId: string;
  customerName: string;
  regionCode: string;
  sender: string;
  sentAt: string;
  addedAt: string;
}

export interface AcerWhatsappOverview {
  /** False until the server has the tables for it. */
  isReady: boolean;
  /** The newest first. */
  toCheck: AcerWhatsappCase[];
  /** Added by themselves today (India time), the newest first. */
  addedToday: AcerWhatsappAdded[];
  /** What the WhatsApp reader last said about the group; null before it has read it once. */
  reader: { groups: { name: string; isFound: boolean }[]; readAt: string } | null;
  regions: { code: string; name: string }[];
}

function headers(token: string, hasBody: boolean): HeadersInit {
  return {
    Authorization: `Bearer ${token}`,
    ...(hasBody && { "Content-Type": "application/json" }),
  };
}

export async function getAcerWhatsapp(token: string, signal?: AbortSignal): Promise<AcerWhatsappOverview> {
  const response = await fetch(`${WEB_API_BASE_URL}/api/v1/acer-whatsapp`, {
    headers: headers(token, false),
    cache: "no-store",
    ...(signal && { signal }),
  });
  return readJson<AcerWhatsappOverview>(response);
}

/** Leaves a case: it is not shown again, even when it is posted again. */
export async function dismissAcerWhatsappCase(token: string, caseId: string): Promise<{ caseId: string }> {
  const response = await fetch(`${WEB_API_BASE_URL}/api/v1/acer-whatsapp/dismiss`, {
    method: "POST",
    headers: headers(token, true),
    body: JSON.stringify({ caseId }),
    cache: "no-store",
  });
  return readJson<{ caseId: string }>(response);
}

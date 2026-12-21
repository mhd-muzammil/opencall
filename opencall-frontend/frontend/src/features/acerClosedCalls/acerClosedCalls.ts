import { classifyFlexClosureOutcome } from "@opencall/shared";
import type { AcerClosedCall, AcerClosedRegion } from "../../lib/acerClosedCallsApiClient";
import { formatIstStamp } from "../dashboard/components/closedCalls/closedCallsExport";
import { getRowRegionName } from "../dashboard/components/closedCalls/rowFields";
import {
  formatDateKey,
  formatRangeLabel,
  type ClosedCallsPeriod,
} from "../dashboard/utils/closedCallsPeriod";

/** The Acer tab of the Closed Calls page, apart from its layout. */

export type AcerPeriod = Pick<
  ClosedCallsPeriod,
  "periodPreset" | "dateLo" | "dateHi" | "billCycle"
>;

/** What an Acer call counts as closed by; HP's calls have FieldEZ's file to say it. */
export const CLOSED_RULE =
  "Acer sends no closing file, so a call counts as closed from the moment our team sets a closed status on it.";

/** The period in words. */
export function periodLabel({ periodPreset, dateLo, dateHi, billCycle }: AcerPeriod): string {
  if (periodPreset === "today") {
    return `Today (${formatDateKey(dateLo)})`;
  }
  if (periodPreset === "cycle") {
    return `${billCycle.monthLabel} cycle (${billCycle.label})`;
  }
  return formatRangeLabel(dateLo, dateHi, formatDateKey, "All dates");
}

/** Every closed call of these regions, the cancelled ones included. */
export function closedTotal(regions: readonly AcerClosedRegion[]): number {
  return regions.reduce((sum, region) => sum + region.closed + region.cancelled, 0);
}

/** These ASP codes in the order the HP tab has them; the ones it does not show go last. */
export function inHpOrder(codes: readonly string[], hpCodes: readonly string[]): string[] {
  const place = (code: string) =>
    hpCodes.includes(code) ? hpCodes.indexOf(code) : hpCodes.length;
  return [...codes].sort((a, b) => place(a) - place(b));
}

export function isCancelled(call: AcerClosedCall): boolean {
  return classifyFlexClosureOutcome(call.closedStatus) === "cancelled";
}

/** True when the call has every word of the search somewhere. */
export function matchesSearch(call: AcerClosedCall, search: string): boolean {
  const text = [
    call.ticketId,
    call.regionCode,
    getRowRegionName(call.regionCode),
    call.customerName,
    call.phone,
    call.altPhone,
    call.address,
    call.pincode,
    call.model,
    call.productCategory,
    call.serial,
    call.problem,
    call.warrantyStatus,
    call.serviceType,
    call.engineer,
    call.closedStatus,
    call.closedBy,
    call.remarks,
  ]
    .join(" ")
    .toLowerCase();
  return search
    .toLowerCase()
    .split(/\s+/)
    .every((word) => text.includes(word));
}

/** "21-12-2026" and "17:42" in Indian time. */
function dayAndTime(iso: string): { day: string; time: string } {
  const [day = "", time = ""] = formatIstStamp(new Date(iso)).split(" ");
  return { day, time };
}

/** The Excel sheet's rows: everything known about each call, also what the page leaves out. */
export function excelRows(calls: readonly AcerClosedCall[]): Record<string, string>[] {
  return calls.map((call) => {
    const closed = dayAndTime(call.closedAt);
    return {
      "Case ID": call.caseId,
      "Ticket ID": call.ticketId,
      "ASP Code": call.regionCode,
      Region: getRowRegionName(call.regionCode),
      "Customer Name": call.customerName,
      "Primary Contact": call.phone,
      "Alt Contact": call.altPhone,
      "Full Address": call.address,
      Pincode: call.pincode,
      Model: call.model,
      "Product Category": call.productCategory,
      "Serial Number": call.serial,
      "Issue Description": call.problem,
      "Warranty Status": call.warrantyStatus,
      "Service Type": call.serviceType,
      Engineer: call.engineer,
      "Entered On": dayAndTime(call.enteredAt).day,
      "Closed Date": closed.day,
      "Closed Time": closed.time,
      "Closing Status": call.closedStatus,
      "Closed By": call.closedBy,
      Remarks: call.remarks,
    };
  });
}

export interface ExcelScope {
  period: AcerPeriod;
  /** ASP code, or "" for every region. */
  region: string;
  search: string;
  /** How many calls the file holds. */
  rowCount: number;
  /** Closed calls of the period that were not sent to this page, so are not in the file. */
  missing: number;
  madeAt: Date;
}

/** The first sheet: what the file covers, so that it still says so a month later. */
export function scopeSheet(scope: ExcelScope): (string | number)[][] {
  const { period, region, search, rowCount, missing, madeAt } = scope;
  return [
    ["Acer closed calls"],
    [],
    ["Generated", formatIstStamp(madeAt)],
    ["Period", periodLabel(period)],
    ["Region", region ? `${getRowRegionName(region)} (${region})` : "All regions"],
    ["Search filter", search.trim() || "(none)"],
    ["Calls in this file", rowCount],
    ...(missing > 0
      ? [["Not complete", `${missing} older closed calls of this period are not in this file`]]
      : []),
    [],
    ["Note", CLOSED_RULE],
  ];
}

/** Named after the period it covers, not the day it was downloaded, like the HP file. */
export function excelFileName({ period, region, search }: ExcelScope): string {
  const { dateLo, dateHi } = period;
  const days =
    dateLo && dateHi
      ? dateLo === dateHi
        ? dateLo
        : `${dateLo}_to_${dateHi}`
      : dateLo
        ? `from_${dateLo}`
        : dateHi
          ? `upto_${dateHi}`
          : "all-dates";
  return `Acer_Closed_Calls_${region || "ALL"}_${days}${search.trim() ? "_filtered" : ""}.xlsx`;
}

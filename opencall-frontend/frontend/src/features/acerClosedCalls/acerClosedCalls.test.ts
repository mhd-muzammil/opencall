import { describe, expect, it } from "vitest";
import type { AcerClosedCall } from "../../lib/acerClosedCallsApiClient";
import { billCycleFor } from "../dashboard/utils/billCycle";
import {
  closedTotal,
  excelFileName,
  excelRows,
  isCancelled,
  matchesSearch,
  periodLabel,
  scopeSheet,
  type AcerPeriod,
  type ExcelScope,
} from "./acerClosedCalls";

const CALL: AcerClosedCall = {
  caseId: "1877563C",
  ticketId: "ACER-1877563C",
  regionCode: "ASPS01465",
  customerName: "33080210401 SALEM GHSS Omalur",
  phone: "9000011111",
  altPhone: "9000022222",
  address: "Main Road, Omalur",
  pincode: "636455",
  model: "TravelMate P214",
  productCategory: "Notebook",
  serial: "NXVPQSI00Z1",
  problem: "No display",
  warrantyStatus: "In Warranty",
  serviceType: "Onsite",
  enteredAt: "2026-12-10T05:00:00+00:00",
  closedAt: "2026-12-20T19:05:00+00:00",
  closedStatus: "Case-closed",
  closedBy: "divya",
  engineer: "Suresh M",
  remarks: "Panel replaced",
};

const CYCLE = billCycleFor("2026-12-21");
const period = (overrides: Partial<AcerPeriod>): AcerPeriod => ({
  periodPreset: "custom",
  dateLo: "",
  dateHi: "",
  billCycle: CYCLE,
  ...overrides,
});
const TODAY = period({ periodPreset: "today", dateLo: "2026-12-21", dateHi: "2026-12-21" });
const THIS_CYCLE = period({
  periodPreset: "cycle",
  dateLo: CYCLE.fromIso,
  dateHi: CYCLE.toIso,
});
const ALL = period({ periodPreset: "all" });

describe("periodLabel", () => {
  it("says which days are counted", () => {
    expect(periodLabel(TODAY)).toBe("Today (21-12-2026)");
    expect(periodLabel(THIS_CYCLE)).toBe("Dec 2026 cycle (25 Nov – 24 Dec)");
    expect(periodLabel(ALL)).toBe("All dates");
    expect(periodLabel(period({ dateLo: "2026-12-01", dateHi: "2026-12-20" }))).toBe(
      "01-12-2026 → 20-12-2026",
    );
    expect(periodLabel(period({ dateLo: "2026-12-01" }))).toBe("01-12-2026 onwards");
  });
});

describe("counts", () => {
  it("counts the cancelled calls among the closed ones", () => {
    expect(
      closedTotal([
        { code: "A", closed: 3, cancelled: 1 },
        { code: "B", closed: 0, cancelled: 2 },
      ]),
    ).toBe(6);
    expect(closedTotal([])).toBe(0);
  });

  it("tells a cancelled call by its closing status", () => {
    const withStatus = (closedStatus: string) => isCancelled({ ...CALL, closedStatus });
    expect(withStatus("Closed-cancellation")).toBe(true);
    expect(withStatus("Case-closed")).toBe(false);
    expect(withStatus("OTP")).toBe(false);
  });
});

describe("matchesSearch", () => {
  it.each([
    "1877563c",
    "ACER-1877563C",
    "omalur",
    "9000022222",
    "nxvpqsi00z1",
    "suresh",
    "salem",
    "display",
    "ghss  SURESH",
    "",
  ])("finds the call by %j", (search) => {
    expect(matchesSearch(CALL, search)).toBe(true);
  });

  it("needs every word", () => {
    expect(matchesSearch(CALL, "omalur prakash")).toBe(false);
  });

  it("does not match the closing time, which every call of the period shares", () => {
    expect(matchesSearch(CALL, "2026-12-20")).toBe(false);
  });
});

describe("the Excel file", () => {
  const scope: ExcelScope = {
    period: THIS_CYCLE,
    region: "",
    search: "",
    rowCount: 12,
    missing: 0,
    madeAt: new Date("2026-12-21T12:00:00Z"),
  };

  it("has the closing day and time in Indian time", () => {
    const [row] = excelRows([CALL]);
    // 19:05 UTC on the 20th is already the 21st in India.
    expect(row).toMatchObject({
      "Case ID": "1877563C",
      Region: "SALEM",
      "Entered On": "10-12-2026",
      "Closed Date": "21-12-2026",
      "Closed Time": "00:35",
      "Closing Status": "Case-closed",
      "Closed By": "divya",
      Engineer: "Suresh M",
      Remarks: "Panel replaced",
    });
  });

  it("is named after its period", () => {
    const name = (overrides: Partial<ExcelScope>) => excelFileName({ ...scope, ...overrides });
    expect(name({})).toBe("Acer_Closed_Calls_ALL_2026-11-25_to_2026-12-24.xlsx");
    expect(name({ period: TODAY, region: "ASPS01465" })).toBe(
      "Acer_Closed_Calls_ASPS01465_2026-12-21.xlsx",
    );
    expect(name({ period: ALL, search: " ravi " })).toBe(
      "Acer_Closed_Calls_ALL_all-dates_filtered.xlsx",
    );
    expect(name({ period: period({ dateLo: "2026-12-01" }) })).toBe(
      "Acer_Closed_Calls_ALL_from_2026-12-01.xlsx",
    );
    expect(name({ period: period({ dateHi: "2026-12-01" }) })).toBe(
      "Acer_Closed_Calls_ALL_upto_2026-12-01.xlsx",
    );
  });

  it("says what it covers", () => {
    const sheet = scopeSheet({ ...scope, region: "ASPS01465", search: " ravi " });
    expect(sheet).toContainEqual(["Generated", "21-12-2026 17:30 IST"]);
    expect(sheet).toContainEqual(["Period", "Dec 2026 cycle (25 Nov – 24 Dec)"]);
    expect(sheet).toContainEqual(["Region", "SALEM (ASPS01465)"]);
    expect(sheet).toContainEqual(["Search filter", "ravi"]);
    expect(sheet).toContainEqual(["Calls in this file", 12]);
    expect(sheet.flat()).not.toContain("Not complete");
  });

  it("says when calls of the period are missing from it", () => {
    const sheet = scopeSheet({ ...scope, missing: 40 });
    expect(sheet.find(([label]) => label === "Not complete")?.[1]).toContain("40 older");
  });
});

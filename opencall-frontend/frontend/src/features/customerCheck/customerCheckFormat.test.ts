import { describe, expect, it } from "vitest";
import type {
  CustomerCheckCall,
  CustomerCheckQuotation,
  CustomerCheckSla,
  CustomerCheckWarranty,
  HistoryEntry,
} from "../../lib/customerCheckApiClient";
import {
  countOf,
  formatDate,
  formatDay,
  formatMoment,
  groupHistory,
  historyText,
  mailChip,
  openFor,
  quotationAmount,
  quotationStageLabel,
  slaView,
  statusSource,
  statusSummary,
  warrantyView,
} from "./customerCheckFormat";

describe("dates", () => {
  it("shows a day as it is stored, whatever this computer's time zone", () => {
    expect(formatDay("2026-12-09")).toBe("09 Dec 2026");
  });

  it("shows a moment in Indian time", () => {
    expect(formatMoment("2026-12-09T20:00:00Z")).toMatch(/^10 Dec 2026, 1:30 am$/i);
    expect(formatDate("2026-12-09T20:00:00Z")).toBe("10 Dec 2026");
  });

  it("shows nothing for a missing or broken date", () => {
    expect([formatDay(null), formatDay("soon"), formatMoment(null), formatDate("soon")]).toEqual([
      "",
      "",
      "",
      "",
    ]);
  });

  it("counts one and many", () => {
    expect([countOf(1, "day"), countOf(2, "day"), countOf(0, "call")]).toEqual([
      "1 day",
      "2 days",
      "0 calls",
    ]);
  });
});

describe("statusSummary", () => {
  const status = { closedOn: null, closedAs: "", currentStatus: "" };

  it("says when and how a call closed", () => {
    expect(
      statusSummary({ ...status, state: "CLOSED", closedOn: "2026-12-09", closedAs: "WO Closed" }),
    ).toBe("09 Dec 2026 · WO Closed");
  });

  it("does not leave a missing closing date blank", () => {
    expect(statusSummary({ ...status, state: "CLOSED" })).toBe("Closing date not received");
  });

  it("says what an open call waits at", () => {
    expect(statusSummary({ ...status, state: "OPEN", currentStatus: "Part Pending" })).toBe(
      "Part Pending",
    );
    expect(statusSummary({ ...status, state: "OPEN" })).toBe("No status yet");
  });
});

describe("statusSource", () => {
  it("says whose word a status is, and does not call an Acer status FieldEZ's", () => {
    expect([
      statusSource("EVENING", "HP"),
      statusSource("MORNING", "Acer"),
      statusSource("BRAND", "HP"),
      statusSource("BRAND", "Acer"),
      statusSource("", "HP"),
    ]).toEqual([
      "our Evening status",
      "our Morning status",
      "FieldEZ status",
      "Acer portal status",
      "",
    ]);
  });
});

describe("openFor", () => {
  const age = (state: CustomerCheckCall["status"]["state"], daysOpen: number | null) =>
    openFor({ state, daysOpen } as CustomerCheckCall["status"]);

  it("words the age by the state", () => {
    expect([age("OPEN", 0), age("OPEN", 1), age("OPEN", 12)]).toEqual([
      "Created today",
      "Open for 1 day",
      "Open for 12 days",
    ]);
    expect([age("CLOSED", 0), age("CLOSED", 6), age("CANCELLED", 2)]).toEqual([
      "Closed the same day",
      "Closed after 6 days",
      "Cancelled after 2 days",
    ]);
    expect(age("NOT_LISTED", null)).toBe("");
  });
});

describe("slaView", () => {
  const now = new Date("2026-12-21T06:00:00Z");
  const sla = (slaEndTime: string | null, slaStatus = "Within SLA"): CustomerCheckSla => ({
    slaEndTime,
    slaStatus,
    slaPolicy: "Commercial",
    fetchedAt: "2026-12-21T05:45:00Z",
  });

  it("counts down to the deadline", () => {
    expect(slaView(sla("2026-12-21T07:00:05Z"), "OPEN", now)).toEqual({
      text: "Within SLA, 1h 00m 05s left",
      tone: "good",
    });
  });

  it("goes by the clock, not by what FieldEZ said fifteen minutes ago", () => {
    expect(slaView(sla("2026-12-21T05:59:00Z"), "OPEN", now)).toEqual({
      text: "SLA missed, over by 1m 00s",
      tone: "bad",
    });
  });

  it("never calls a call without an SLA within it", () => {
    expect(slaView(sla(null, ""), "OPEN", now).text).toBe("No SLA in FieldEZ");
  });

  it("stops counting for a call that is over", () => {
    expect(slaView(sla("2026-12-20T05:59:00Z", "SLA Breached"), "CLOSED", now)).toEqual({
      text: "SLA Breached",
      tone: "neutral",
    });
  });
});

describe("warrantyView", () => {
  const view = (warranty: Partial<CustomerCheckWarranty>) =>
    warrantyView(
      { state: null, startDate: null, endDate: null, checkedAt: null, text: "", ...warranty },
      "2026-12-21",
    );

  it("says how long is left, or when it ended", () => {
    expect(view({ state: "IN_WARRANTY", endDate: "2026-12-31" })).toEqual({
      text: "In warranty until 31 Dec 2026 (10 days left)",
      tone: "good",
    });
    expect(view({ state: "IN_WARRANTY", endDate: "2026-12-21" }).text).toBe(
      "In warranty until 21 Dec 2026",
    );
    expect(view({ state: "EXPIRED", endDate: "2026-12-20" }).text).toBe("Expired on 20 Dec 2026");
  });

  it("tells not checked apart from not found and from no serial number", () => {
    const texts = (["NOT_CHECKED", "NOT_FOUND", "NO_SERIAL"] as const).map(
      (state) => view({ state }).text,
    );
    expect(new Set(texts).size).toBe(3);
  });

  it("gives the Acer portal's own words", () => {
    expect(view({ text: "Out Of Warranty" }).text).toBe("Out Of Warranty");
    expect(view({}).text).toBe("Not known");
  });
});

describe("quotations", () => {
  const quotation = (overrides: Partial<CustomerCheckQuotation> = {}): CustomerCheckQuotation => ({
    number: "Q-1",
    kind: "PART",
    date: "2026-12-14",
    orderNumber: "WO-1",
    baseAmount: 8450,
    sgstPercent: 9,
    cgstPercent: 9,
    createdAt: "2026-12-14T05:00:00Z",
    sentAt: null,
    sentTo: "",
    sendCount: 0,
    replySeenAt: null,
    paymentSignal: "",
    paymentStatus: "PENDING",
    paidAt: null,
    forThisCall: true,
    ...overrides,
  });

  it("adds both taxes", () => {
    expect(quotationAmount(quotation())).toBe("₹9,971.00");
  });

  it("uses the Quotations page's words", () => {
    const sentAt = "2026-12-14T05:00:00Z";
    expect(
      [
        quotation(),
        quotation({ sentAt, replySeenAt: sentAt }),
        quotation({ sentAt, paymentStatus: "PAID" }),
        quotation({ sentAt, paymentStatus: "DECLINED" }),
      ].map(quotationStageLabel),
    ).toEqual(["Created", "Replied", "Paid", "Rejected"]);
  });
});

describe("mailChip", () => {
  it("marks only the mails that need somebody", () => {
    expect([mailChip("HIGH")?.text, mailChip("WATCH")?.text, mailChip("NONE")]).toEqual([
      "Escalation",
      "Needs a look",
      null,
    ]);
  });
});

describe("the history", () => {
  const entry = (overrides: Partial<HistoryEntry>): HistoryEntry => ({
    day: "2026-12-10",
    at: null,
    kind: "STATUS",
    title: "x",
    from: "",
    to: "",
    detail: "",
    ...overrides,
  });

  it("puts the newest day first and, within a day, the timed entries first and in order", () => {
    const events = [
      entry({ title: "Call created", day: "2026-12-09", at: "2026-12-09T05:00:00Z" }),
      entry({ title: "Reply sent", at: "2026-12-10T09:00:00Z" }),
      entry({ title: "Mail received", at: "2026-12-10T05:00:00Z" }),
      entry({ title: "Call closed" }),
    ];
    const changes = [entry({ title: "Engineer" })];
    expect(
      groupHistory(events, changes).map((day) => [day.day, day.entries.map((item) => item.title)]),
    ).toEqual([
      ["2026-12-10", ["Mail received", "Reply sent", "Engineer", "Call closed"]],
      ["2026-12-09", ["Call created"]],
    ]);
  });

  it("says what changed into what", () => {
    expect(historyText(entry({ from: "Suresh", to: "Prakash" }))).toBe("Suresh → Prakash");
    expect(historyText(entry({ from: "Suresh" }))).toBe("Suresh → removed");
    expect(historyText(entry({ to: "Suresh" }))).toBe("Suresh");
    expect(historyText(entry({ detail: "Q-1" }))).toBe("Q-1");
  });
});

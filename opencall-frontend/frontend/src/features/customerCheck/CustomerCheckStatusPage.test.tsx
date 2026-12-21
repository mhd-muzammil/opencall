// @vitest-environment jsdom
import { act, createElement } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type {
  CustomerCheckCall,
  CustomerCheckListItem,
  HistoryEntry,
} from "../../lib/customerCheckApiClient";
import { CustomerCheckStatusPage } from "./CustomerCheckStatusPage";

/** The page, mounted, with only the network faked. */

type Reply = { status: number; body: unknown } | Promise<{ status: number; body: unknown }>;
const ok = (data: unknown) => ({ status: 200, body: { data } });
const failure = (status: number, message: string) => ({ status, body: { error: { message } } });

const REPORT = { date: "2026-12-21", madeAt: "2026-12-21T06:15:00+00:00" };

function item(ticketId: string, overrides: Partial<CustomerCheckListItem> = {}): CustomerCheckListItem {
  return {
    ticketId,
    caseId: "5160011111",
    brand: "HP",
    region: "Salem",
    customerName: "Ravi Kumar",
    accountName: "Kumar Textiles",
    phone: "9876543210",
    email: "ravi@example.test",
    product: "LaserJet",
    serial: "CND1",
    createdAt: "2026-12-09T05:00:00+00:00",
    status: {
      state: "OPEN",
      closedOn: null,
      closedAs: "",
      currentStatus: "Part Pending",
      currentStatusFrom: "EVENING",
    },
    matchedOn: ["Phone"],
    lastSeen: null,
    ...overrides,
  };
}

const results = (items: CustomerCheckListItem[], total = items.length) =>
  ok({ report: REPORT, results: items, total, olderReportsSkipped: false });

function callOf(ticketId: string, overrides: Partial<CustomerCheckCall> = {}): CustomerCheckCall {
  return {
    ticketId,
    caseId: "5160011111",
    brand: "HP",
    region: "Salem",
    customerName: `Customer of ${ticketId}`,
    accountName: "Kumar Textiles",
    report: { ...REPORT, newest: true },
    status: {
      state: "OPEN",
      closedOn: null,
      closedAs: "",
      closedBy: "",
      closingRemarks: "",
      failureCode: "",
      resolution: "",
      currentStatus: "Part Pending",
      currentStatusFrom: "EVENING",
      notes: [],
      brandStatus: "Partner Parts Hold",
      brandStatusDays: 3,
      daysOpen: 12,
    },
    customer: {
      type: "Commercial",
      phone: "+91 98765 43210",
      alternatePhone: "",
      email: "ravi@example.test",
      location: "Salem",
      address: "14/2, Second Agraharam",
      city: "Salem",
      state: "Tamil Nadu",
      pincode: "636002",
    },
    call: {
      createdAt: "2026-12-09T05:00:00+00:00",
      product: "LaserJet",
      productLine: "",
      productNumber: "",
      serial: "CND1",
      problem: "Fuser error",
      serviceType: "",
      segment: "",
      priority: "",
      engineer: "Suresh",
      fieldezEngineer: "SURESH",
      fieldezRemarks: "",
      part: "",
      parts: [],
      remarks: "",
      notes: "",
      rca: "",
      vendors: [],
    },
    sla: null,
    warranty: { state: "NOT_CHECKED", startDate: null, endDate: null, checkedAt: null, text: "" },
    feedback: null,
    quotations: [],
    waitingQuotations: [],
    mails: [],
    mailTotal: 0,
    otherCalls: [],
    otherCallTotal: 0,
    events: [],
    unavailable: [],
    ...overrides,
  };
}

const change = (title: string, to: string): HistoryEntry => ({
  day: "2026-12-10",
  at: null,
  kind: "STATUS",
  title,
  from: "",
  to,
  detail: "",
});

let container: HTMLDivElement;
let root: Root;
/** Every request, as "path?query". */
let asked: string[];
let answer: (path: string, params: URLSearchParams) => Reply;

beforeEach(() => {
  (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
  vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout"] });
  asked = [];
  answer = () => ok({ entries: [], since: null });
  vi.stubGlobal(
    "fetch",
    vi.fn(async (input: string, init?: RequestInit) => {
      expect(new Headers(init?.headers).get("authorization")).toBe("Bearer tok");
      expect(init?.method ?? "GET").toBe("GET");
      const url = new URL(input, "http://localhost");
      const path = url.pathname.split("/customer-check/")[1] ?? url.pathname;
      asked.push(`${path}?${url.searchParams}`);
      const { status, body } = await answer(path, url.searchParams);
      init?.signal?.throwIfAborted();
      return new Response(JSON.stringify(body), { status });
    }),
  );
  container = document.createElement("div");
  document.body.append(container);
  root = createRoot(container);
});

afterEach(() => {
  act(() => root.unmount());
  container.remove();
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

const text = (): string => container.textContent ?? "";
/** Lets the pending answers arrive. */
const settleAll = () =>
  act(async () => {
    for (let turn = 0; turn < 30; turn += 1) {
      await Promise.resolve();
    }
    await new Promise((resolve) => setImmediate(resolve));
  });

async function mount(seesAllRegions = true): Promise<void> {
  await act(async () => {
    root.render(createElement(CustomerCheckStatusPage, { token: "tok", seesAllRegions }));
  });
}

async function type(value: string): Promise<void> {
  const input = container.querySelector("input");
  await act(async () => {
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")?.set?.call(input, value);
    input?.dispatchEvent(new Event("input", { bubbles: true }));
  });
}

async function pause(ms = 400): Promise<void> {
  await act(async () => {
    vi.advanceTimersByTime(ms);
  });
  await settleAll();
}

async function search(value: string): Promise<void> {
  await type(value);
  await pause();
}

async function click(label: string): Promise<void> {
  const button = Array.from(container.querySelectorAll("button")).find((element) =>
    element.textContent?.includes(label),
  );
  if (!button) {
    throw new Error(`no button "${label}" in: ${text()}`);
  }
  await act(async () => {
    button.click();
  });
  await settleAll();
}

describe("searching", () => {
  it("waits for a pause in the typing and for enough to search for", async () => {
    await mount();
    await type("ra");
    await pause();
    expect(asked).toEqual([]);
    expect(text()).toContain("Type at least 3");

    answer = () => results([]);
    await type("rav");
    await pause(200);
    await type("ravi ");
    await pause(200);
    expect(asked).toEqual([]);
    await pause(200);
    expect(asked).toEqual(["search?q=ravi"]);
  });

  it("lists the calls with their status and opens the one that is picked", async () => {
    answer = (path, params) =>
      path === "search"
        ? results([
            item("WO-1"),
            item("WO-2", {
              status: {
                state: "CLOSED",
                closedOn: "2026-12-10",
                closedAs: "WO Closed",
                currentStatus: "",
                currentStatusFrom: "",
              },
            }),
          ])
        : path === "call"
          ? ok(callOf(params.get("ticketId") ?? ""))
          : ok({ entries: [], since: null });
    await mount();
    await search("9876543210");
    expect(text()).toContain("2 calls found.");
    expect(text()).toContain("10 Dec 2026 · WO Closed");
    expect(asked).toHaveLength(1);

    await click("WO-2");
    expect(asked.slice(1)).toEqual(["call?ticketId=WO-2", "history?ticketId=WO-2"]);
    expect(text()).toContain("Customer of WO-2");

    await click("Back to the results");
    expect(text()).toContain("2 calls found.");
  });

  it("opens the call at once when only one matches", async () => {
    answer = (path, params) =>
      path === "search"
        ? results([item("WO-1")])
        : path === "call"
          ? ok(callOf(params.get("ticketId") ?? ""))
          : ok({ entries: [], since: null });
    await mount();
    await search("WO-1234");
    expect(text()).toContain("Customer of WO-1");
    expect(text()).not.toContain("Back to");
  });

  it("says when the list is only the first part", async () => {
    answer = () => results([item("WO-1"), item("WO-2")], 75);
    await mount();
    await search("bank");
    expect(text()).toContain("Showing the first 2 of 75 calls.");
  });

  it("tells a region admin that only their region was searched", async () => {
    answer = () => results([]);
    await mount(false);
    await search("WO-999");
    expect(text()).toContain("No call found for “WO-999” in your region.");
  });

  it("shows why a search failed, and searches again on Enter", async () => {
    answer = () => failure(503, "This is taking too long right now.");
    await mount();
    await search("ravi");
    expect(text()).toContain("This is taking too long right now.");

    answer = () => results([item("WO-1"), item("WO-2")]);
    await act(async () => {
      container
        .querySelector("form")
        ?.dispatchEvent(new Event("submit", { bubbles: true, cancelable: true }));
    });
    await settleAll();
    expect(text()).toContain("2 calls found.");
  });

  it("ignores the answer to an older search that arrives late", async () => {
    let answerFirst: (reply: { status: number; body: unknown }) => void = () => {};
    answer = (_path, params) =>
      params.get("q") === "first"
        ? new Promise((resolve) => {
            answerFirst = resolve;
          })
        : results([item("WO-7"), item("WO-8")]);
    await mount();
    await search("first");
    await search("second");
    expect(text()).toContain("WO-7");
    answerFirst(results([item("WO-1"), item("WO-2")]));
    await settleAll();
    expect(text()).toContain("WO-7");
    expect(text()).not.toContain("WO-1");
  });
});

describe("one call", () => {
  /** Opens a single call with these details. */
  async function open(call: CustomerCheckCall, history: Reply = ok({ entries: [], since: null })) {
    answer = (path) =>
      path === "search" ? results([item(call.ticketId)]) : path === "call" ? ok(call) : history;
    await mount();
    await search(call.ticketId.padEnd(6, "0"));
  }

  it("shows whether it is open and where it is waiting", async () => {
    await open(callOf("WO-1"));
    expect(text()).toContain("Waiting atPart Pending (our Evening status)");
    expect(text()).toContain("FieldEZ statusPartner Parts Hold");
    expect(text()).toContain("AgeOpen for 12 days");
    // The same engineer in capitals is not a second engineer.
    expect(text()).not.toContain("Engineer in FieldEZ");
    expect(container.querySelector('a[href="tel:+919876543210"]')).not.toBeNull();
  });

  it("does not call an Acer call's portal status a FieldEZ status", async () => {
    const call = callOf("ACER-1", { brand: "Acer" });
    const brandStatus = "Awaiting Onsite Visit";
    await open({ ...call, status: { ...call.status, brandStatus } });
    expect(text()).toContain("Acer portal statusAwaiting Onsite Visit");
    expect(text()).toContain("Acer calls have no FieldEZ SLA.");
    expect(text()).not.toContain("FieldEZ status");
  });

  it("says so when nobody has given a status yet", async () => {
    const call = callOf("WO-1");
    await open({
      ...call,
      status: { ...call.status, currentStatus: "", currentStatusFrom: "", brandStatus: "" },
    });
    expect(text()).toContain("Waiting atNo status yet");
  });

  it("shows when, how and why it closed", async () => {
    const call = callOf("WO-1");
    await open({
      ...call,
      status: {
        ...call.status,
        state: "CLOSED",
        closedOn: "2026-12-15",
        closedAs: "WO Closed",
        closingRemarks: "Fuser replaced",
        daysOpen: 6,
      },
    });
    expect(text()).toContain("Closed on15 Dec 2026");
    expect(text()).toContain("Closing remarksFuser replaced");
    expect(text()).toContain("Closed after 6 days");
    expect(text()).toContain("FieldEZ keeps no SLA once a call is closed.");
    expect(text()).not.toContain("Waiting at");
  });

  it("shows the status before the slower history has arrived", async () => {
    let finish: (reply: { status: number; body: unknown }) => void = () => {};
    await open(callOf("WO-1"), new Promise((resolve) => (finish = resolve)));
    expect(text()).toContain("Waiting atPart Pending");
    expect(text()).toContain("Loading the day by day changes");
    finish(ok({ entries: [change("Engineer", "Suresh")], since: "2026-12-10" }));
    await settleAll();
    expect(text()).toContain("Engineer: Suresh");
    expect(text()).toContain("are shown from 10 Dec 2026");
  });

  it("keeps the details when only the history fails", async () => {
    await open(callOf("WO-1"), failure(503, "Took too long."));
    expect(text()).toContain("Customer of WO-1");
    expect(text()).toContain("The day by day changes could not be loaded. Took too long.");
  });

  it("names what could not be read instead of saying there is none", async () => {
    await open(callOf("WO-1", { unavailable: ["Mails", "Warranty"] }));
    expect(text()).toContain("Could not load just now: Mails, Warranty.");
    expect(text()).not.toContain("No mail has come in");
    expect(text()).not.toContain("Not checked with HP yet");
    expect(text()).toContain("No quotation has been made for this call.");
  });

  it("leaves quotations out for a login that may not see them, and does not say there are none", async () => {
    await open(callOf("WO-1", { quotations: null }));
    expect(text()).toContain("Customer of WO-1");
    expect(text()).not.toMatch(/quotation/i);
  });

  it("warns that a mail matched only by its sender may be about another call", async () => {
    const mail = {
      id: "m-1",
      from: "Ravi",
      subject: "Printer",
      preview: "Still not working",
      receivedAt: "2026-12-15T05:00:00Z",
      repliedAt: null,
      escalation: "HIGH",
      isAutoReply: false,
      namesThisCall: false,
    };
    await open(callOf("WO-1", { mails: [mail], mailTotal: 1 }));
    expect(text()).toContain("Mails (1)");
    expect(text()).toContain("Escalation");
    expect(text()).toContain("It may be about another of their calls.");
  });

  it("shows what a customer wrote as text, not as a page", async () => {
    const call = callOf("WO-1");
    await open({ ...call, call: { ...call.call, remarks: "<img src=x onerror=alert(1)>" } });
    expect(text()).toContain("<img src=x onerror=alert(1)>");
    expect(container.querySelector("img")).toBeNull();
  });

  it("opens another call of the customer and comes back", async () => {
    answer = (path, params) => {
      const ticketId = params.get("ticketId") ?? "";
      return path === "search"
        ? results([item("WO-1")])
        : path === "call"
          ? ok(
              callOf(ticketId, {
                otherCalls: ticketId === "WO-1" ? [item("WO-2", { matchedOn: ["Serial No"] })] : [],
                otherCallTotal: ticketId === "WO-1" ? 1 : 0,
              }),
            )
          : ok({ entries: [], since: null });
    };
    await mount();
    await search("WO-1000");
    await click("WO-2");
    expect(text()).toContain("Customer of WO-2");
    await click("Back to WO-1");
    expect(text()).toContain("Customer of WO-1");
  });

  it("can be read again, and tries again after a failure", async () => {
    answer = (path) =>
      path === "search" ? results([item("WO-1")]) : failure(500, "Something broke.");
    await mount();
    await search("WO-1000");
    expect(text()).toContain("WO-1 could not be loaded. Something broke.");

    answer = (path) => (path === "call" ? ok(callOf("WO-1")) : ok({ entries: [], since: null }));
    await click("Try again");
    expect(text()).toContain("Customer of WO-1");

    asked = [];
    await click("Refresh");
    expect(asked).toEqual(["call?ticketId=WO-1", "history?ticketId=WO-1"]);
  });
});

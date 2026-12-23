// @vitest-environment jsdom
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { AcerWhatsappCase, AcerWhatsappOverview } from "../../lib/acerWhatsappApiClient";
import { AcerWhatsappButton, REFRESH_MS } from "./AcerWhatsappButton";

/** The "From WhatsApp" button and its window, mounted, with only the network faked. */

const REGIONS = [
  { code: "ASPS01461", name: "Chennai" },
  { code: "ASPS01463", name: "Vellore" },
  { code: "ASPS01465", name: "Salem" },
];

function found(caseId: string, overrides: Partial<AcerWhatsappCase> = {}): AcerWhatsappCase {
  return {
    caseId,
    group: "Renderways- Acer",
    sender: "Ravi Acer",
    sentAt: "2026-12-22T14:40:00.000Z",
    reason: "No branch could be picked from its address or pincode.",
    regionCode: "",
    regionReason: "",
    fields: {
      caseId,
      customerName: "GHSS PERUMBAKKAM",
      callStatus: "Awaiting Onsite Visit",
      serviceType: "On-Site",
      model: "Veriton M4670G",
      productCategory: "Desktop",
      serialNumber: "DTVXXSI00123",
      issueDescription: "No display",
      warrantyStatus: "In Warranty",
      fullAddress: "Main Road, Perumbakkam",
      pincode: "600100",
      altContact: "",
      primaryContact: "9876543210",
      sourceLine: `${caseId}\tGHSS PERUMBAKKAM\tAwaiting Onsite Visit`,
      warnings: [],
    },
    existing: null,
    ...overrides,
  };
}

const CLOSED = found("1955555C", {
  reason: "Closed on 10 Dec 2026, then posted again.",
  regionCode: "ASPS01465",
  regionReason: "SALEM in the address",
  existing: {
    createdAt: "2026-12-01T05:00:00.000Z",
    closedAt: "2026-12-10T05:00:00.000Z",
    deletedAt: null,
  },
});

const overview = (overrides: Partial<AcerWhatsappOverview> = {}): AcerWhatsappOverview => ({
  isReady: true,
  toCheck: [found("1931804C"), CLOSED],
  addedToday: [
    {
      caseId: "1963885C",
      customerName: "PUMS KANCHEEPURAM",
      regionCode: "ASPS01461",
      sender: "Ravi Acer",
      sentAt: "2026-12-22T09:00:00.000Z",
      addedAt: "2026-12-22T09:01:00.000Z",
    },
  ],
  reader: { groups: [{ name: "Renderways- Acer", isFound: true }], readAt: "2026-12-22T14:59:00.000Z" },
  regions: REGIONS,
  ...overrides,
});

type Reply = { data: unknown } | { fails: string; status?: number; details?: unknown };

let container: HTMLDivElement;
let root: Root;
/** What was asked for: "GET", "POST /brand-calls/acer", "POST /dismiss". */
let asked: string[];
/** What was sent with each POST. */
let sent: unknown[];
let answer: (asked: string, body: unknown) => Reply | Promise<Reply>;
let added: string[];

function usual(what: string): Reply {
  if (what === "POST /brand-calls/acer") return { data: { created: [{}], reopened: [], skippedExisting: [] } };
  if (what === "POST /dismiss") return { data: { caseId: "1931804C" } };
  return { data: overview() };
}

beforeEach(() => {
  (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
  vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout", "setInterval", "clearInterval", "Date"] });
  vi.setSystemTime(new Date("2026-12-22T15:00:00Z"));
  asked = [];
  sent = [];
  added = [];
  answer = usual;
  vi.stubGlobal(
    "fetch",
    vi.fn(async (input: string, init?: RequestInit) => {
      expect(new Headers(init?.headers).get("authorization")).toBe("Bearer tok");
      const method = init?.method ?? "GET";
      const body: unknown = typeof init?.body === "string" ? JSON.parse(init.body) : undefined;
      const { pathname } = new URL(input, "http://localhost");
      const what =
        pathname === "/api/v1/acer-whatsapp"
          ? method
          : pathname === "/api/v1/acer-whatsapp/dismiss"
            ? `${method} /dismiss`
            : `${method} ${pathname.replace("/api/v1", "")}`;
      if (body !== undefined) {
        expect(new Headers(init?.headers).get("content-type")).toBe("application/json");
        sent.push(body);
      }
      asked.push(what);
      const reply = await answer(what, body);
      init?.signal?.throwIfAborted();
      return "fails" in reply
        ? Response.json(
            { error: { message: reply.fails, ...(reply.details !== undefined && { details: reply.details }) } },
            { status: reply.status ?? 502 },
          )
        : Response.json(reply);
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
  vi.restoreAllMocks();
});

/** Lets `ms` pass and the pending answers arrive. */
const pause = (ms = 0) =>
  act(async () => {
    vi.advanceTimersByTime(ms);
    for (let turn = 0; turn < 30; turn += 1) {
      await Promise.resolve();
    }
    await new Promise((resolve) => setImmediate(resolve));
  });

async function mount(): Promise<void> {
  await act(async () =>
    root.render(<AcerWhatsappButton token="tok" onCallAdded={(summary) => added.push(summary)} />),
  );
  await pause();
}

// The window is put on <body>, so what it shows is looked for there. The button stays in `container`.
const text = (): string => document.body.textContent ?? "";
const button = (): HTMLButtonElement => container.querySelector("button")!;
const card = (caseId: string): HTMLElement => {
  const element = document.body.querySelector<HTMLElement>(`article[aria-label="Case ${caseId}"]`);
  if (!element) throw new Error(`no case ${caseId} in: ${text()}`);
  return element;
};

function find(words: string, within: ParentNode = document.body): HTMLElement {
  const element = Array.from(within.querySelectorAll<HTMLElement>("button")).find((candidate) =>
    candidate.textContent?.includes(words),
  );
  if (!element) throw new Error(`no button with "${words}" in: ${text()}`);
  return element;
}
async function click(words: string, within: ParentNode = document.body): Promise<void> {
  await act(async () => find(words, within).click());
  await pause();
}
async function fill(element: HTMLInputElement | HTMLSelectElement | null, value: string): Promise<void> {
  if (!element) throw new Error(`no such box in: ${text()}`);
  await act(async () => {
    Object.getOwnPropertyDescriptor(Object.getPrototypeOf(element), "value")?.set?.call(element, value);
    element.dispatchEvent(new Event(element instanceof HTMLSelectElement ? "change" : "input", { bubbles: true }));
  });
}
async function open(): Promise<void> {
  await mount();
  await click("From WhatsApp");
}

describe("the button", () => {
  it("says how many cases wait, and reads that again every 2 minutes", async () => {
    await mount();
    expect(asked).toEqual(["GET"]);
    expect(button().textContent).toBe("From WhatsApp2");
    expect(button().getAttribute("aria-label")).toBe("From WhatsApp, 2 to check");
    expect(document.body.querySelector("[role=dialog]")).toBeNull();

    answer = () => ({ data: overview({ toCheck: [CLOSED] }) });
    await pause(REFRESH_MS);
    expect(asked).toEqual(["GET", "GET"]);
    expect(button().getAttribute("aria-label")).toBe("From WhatsApp, 1 to check");
  });

  it("shows no number when nothing waits, or before the server is ready", async () => {
    answer = () => ({ data: overview({ toCheck: [] }) });
    await mount();
    expect(button().textContent).toBe("From WhatsApp");

    answer = () => ({ data: overview({ isReady: false, toCheck: [found("1931804C")] }) });
    await pause(REFRESH_MS);
    expect(button().textContent).toBe("From WhatsApp");
    await click("From WhatsApp");
    expect(text()).toContain("This is not switched on yet");
    expect(text()).not.toContain("To check");
  });

  it("stops asking once it is gone", async () => {
    await mount();
    act(() => root.unmount());
    root = createRoot(container);
    await pause(3 * REFRESH_MS);
    expect(asked).toEqual(["GET"]);
  });
});

describe("the window", () => {
  it("shows the reader, each case with why it waits, and those added today", async () => {
    await open();
    expect(asked).toEqual(["GET", "GET"]);
    const dialog = document.body.querySelector("[role=dialog]")!;
    expect(dialog.textContent).toContain("Reading “Renderways- Acer”. Last read 22 Dec 2026, 8:29 pm.");
    expect(dialog.textContent).toContain("To check (2)");

    const first = card("1931804C");
    expect(first.textContent).toContain("New case");
    expect(first.textContent).toContain("Why it waits: No branch could be picked from its address or pincode.");
    expect(first.textContent).toContain("Posted by Ravi Acer in “Renderways- Acer”, 22 Dec 2026, 8:10 pm");
    expect(first.textContent).toContain("Issue: No display");
    expect(first.textContent).toContain("Address: Main Road, Perumbakkam, 600100");
    expect(find("Add", first).getAttribute("aria-label")).toBe("Add case 1931804C");

    const closed = card("1955555C");
    expect(closed.textContent).toContain("Closed in OpenCall");
    expect(closed.textContent).toContain("Closed on 10 Dec 2026, then posted again.");
    expect(closed.textContent).toContain("Suggested Salem: SALEM in the address");
    expect(closed.querySelector<HTMLSelectElement>("select")!.value).toBe("ASPS01465");
    expect(find("Reopen", closed)).toBeTruthy();

    expect(dialog.textContent).toContain("Added by themselves today (1)");
    const row = document.body.querySelector("tbody tr")!.textContent;
    expect(row).toBe("1963885CPUMS KANCHEEPURAMChennaiRavi Acer2:31 pm");
  });

  it("a misread case says once what could not be read, with its details open to be checked", async () => {
    const reason = "Could not recognise the Serial Number / Warranty columns — check every field before saving.";
    const misread = found("1999999C", {
      reason,
      regionCode: "ASPS01489",
      fields: { ...found("1999999C").fields, warnings: [reason, "No primary contact number."] },
    });
    answer = () => ({ data: overview({ toCheck: [misread, found("1931804C")] }) });
    await open();
    const shown = card("1999999C");
    expect(shown.textContent?.split(reason)).toHaveLength(2);
    expect(Array.from(shown.querySelectorAll("li"), (item) => item.textContent)).toEqual(["No primary contact number."]);
    expect(shown.querySelector("details")?.open).toBe(true);
    expect(card("1931804C").querySelector("details")?.open).toBe(false);
  });

  it("a case needs a branch before it is added", async () => {
    await open();
    await click("Add", card("1931804C"));
    expect(card("1931804C").textContent).toContain("Pick the branch.");
    expect(asked).not.toContain("POST /brand-calls/acer");
  });

  it("adds a case as + Add Acer calls does, with the changes made, and the list is read again", async () => {
    await open();
    const first = card("1931804C");
    await fill(first.querySelector("select"), "ASPS01463");
    await fill(first.querySelector<HTMLInputElement>('input[aria-label="Model, case 1931804C"]'), "Veriton X");
    answer = (what) => (what === "GET" ? { data: overview({ toCheck: [CLOSED] }) } : usual(what));
    await click("Add", first);

    expect(asked).toEqual(["GET", "GET", "POST /brand-calls/acer", "GET"]);
    expect(sent).toEqual([
      {
        calls: [
          {
            caseId: "1931804C",
            customerName: "GHSS PERUMBAKKAM",
            callStatus: "Awaiting Onsite Visit",
            serviceType: "On-Site",
            model: "Veriton X",
            productCategory: "Desktop",
            serialNumber: "DTVXXSI00123",
            issueDescription: "No display",
            warrantyStatus: "In Warranty",
            fullAddress: "Main Road, Perumbakkam",
            pincode: "600100",
            altContact: "",
            primaryContact: "9876543210",
            regionCode: "ASPS01463",
            sourceLine: "1931804C\tGHSS PERUMBAKKAM\tAwaiting Onsite Visit",
          },
        ],
      },
    ]);
    expect(added).toEqual(["Acer case 1931804C added"]);
    expect(document.body.querySelector('article[aria-label="Case 1931804C"]')).toBeNull();
    expect(text()).toContain("To check (1)");
    expect(button().getAttribute("aria-label")).toBe("From WhatsApp, 1 to check");
  });

  it("reopens a closed case with its suggested branch", async () => {
    await open();
    answer = (what) =>
      what === "POST /brand-calls/acer"
        ? { data: { created: [], reopened: [{}], skippedExisting: [] } }
        : usual(what);
    await click("Reopen", card("1955555C"));
    expect((sent[0] as { calls: { caseId: string; regionCode: string }[] }).calls).toMatchObject([
      { caseId: "1955555C", regionCode: "ASPS01465" },
    ]);
    expect(added).toEqual(["Acer case 1955555C reopened"]);
  });

  it("a refused save says why, and nothing is said to the page", async () => {
    await open();
    answer = (what) =>
      what === "POST /brand-calls/acer"
        ? {
            fails: "Nothing was saved.",
            status: 422,
            details: { problems: ["Case 1955555C: Customer Name is missing."] },
          }
        : usual(what);
    await click("Reopen", card("1955555C"));
    const closed = card("1955555C");
    expect(closed.textContent).toContain("Nothing was saved.");
    expect(closed.textContent).toContain("Case 1955555C: Customer Name is missing.");
    expect(added).toEqual([]);
  });

  it("leaves a case only once it is said twice", async () => {
    await open();
    const first = card("1931804C");
    await click("Leave it", first);
    expect(asked).not.toContain("POST /dismiss");
    expect(first.textContent).toContain("It is not shown here again, even if it is posted again.");

    await click("Keep it", first);
    expect(first.textContent).not.toContain("It is not shown here again");

    await click("Leave it", first);
    answer = (what) => (what === "GET" ? { data: overview({ toCheck: [CLOSED] }) } : usual(what));
    await click("Yes, leave it", first);
    expect(asked).toEqual(["GET", "GET", "POST /dismiss", "GET"]);
    expect(sent).toEqual([{ caseId: "1931804C" }]);
    expect(document.body.querySelector('article[aria-label="Case 1931804C"]')).toBeNull();
    expect(added).toEqual([]);
  });

  it("a load that fails is said, and Refresh tries again", async () => {
    answer = () => ({ fails: "Request failed 502" });
    await open();
    expect(text()).toContain("Could not load the cases from WhatsApp: Request failed 502");
    expect(button().textContent).toBe("From WhatsApp");

    answer = usual;
    await click("Refresh");
    expect(text()).not.toContain("Could not load");
    expect(text()).toContain("To check (2)");
  });

  it("says when the group is not being read", async () => {
    answer = () => ({
      data: overview({ reader: { groups: [{ name: "Renderways- Acer", isFound: true }], readAt: "2026-12-22T13:00:00.000Z" } }),
    });
    await open();
    expect(text()).toContain("“Renderways- Acer” was last read 22 Dec 2026, 6:30 pm.");

    answer = () => ({ data: overview({ reader: null }) });
    await click("Refresh");
    expect(text()).toContain("“Renderways- Acer” has not been read yet.");
  });

  it("closes", async () => {
    await open();
    await click("Close");
    expect(document.body.querySelector("[role=dialog]")).toBeNull();
  });

  it("is put on <body>, so it covers the screen and not only the report panel it opens from", async () => {
    await open();
    const dialog = document.body.querySelector("[role=dialog]");
    const overlay = dialog?.parentElement;
    expect(overlay?.className).toBe("modalOverlay");
    expect(overlay?.parentElement).toBe(document.body);
    expect(button().parentElement?.contains(dialog)).toBe(false);

    // A click in it keeps it open; a click on the dim layer around it closes it.
    await act(async () => card("1931804C").click());
    expect(document.body.querySelector("[role=dialog]")).not.toBeNull();
    await act(async () => overlay?.click());
    expect(document.body.querySelector("[role=dialog]")).toBeNull();
  });
});

describe("a Case ID put right by hand", () => {
  // WhatsApp bold, as it was posted: the server refused the id, so the case waits here.
  const BOLD = found("*1931804C*");
  const caseIdBox = (caseId: string) =>
    card(caseId).querySelector<HTMLInputElement>(`input[aria-label="Case ID, case ${caseId}"]`);

  it("adds the call under the id put right, and leaves the case as it was read, so it leaves the list", async () => {
    answer = (what) => (what === "GET" ? { data: overview({ toCheck: [BOLD, CLOSED] }) } : usual(what));
    await open();
    await fill(caseIdBox("*1931804C*"), "1931804C");
    await fill(card("*1931804C*").querySelector("select"), "ASPS01463");
    answer = (what) => (what === "GET" ? { data: overview({ toCheck: [CLOSED] }) } : usual(what));
    await click("Add", card("*1931804C*"));

    expect(asked).toEqual(["GET", "GET", "POST /brand-calls/acer", "POST /dismiss", "GET"]);
    expect((sent[0] as { calls: { caseId: string }[] }).calls).toMatchObject([{ caseId: "1931804C" }]);
    expect(sent[1]).toEqual({ caseId: "*1931804C*" });
    expect(added).toEqual(["Acer case 1931804C added"]);
    expect(document.body.querySelector('article[aria-label="Case *1931804C*"]')).toBeNull();
    expect(text()).toContain("To check (1)");
  });

  it("the call is saved all the same when the case as it was read cannot be left", async () => {
    answer = (what) =>
      what === "POST /dismiss"
        ? { fails: "Unknown case.", status: 400 }
        : what === "GET"
          ? { data: overview({ toCheck: [BOLD, CLOSED] }) }
          : usual(what);
    await open();
    await fill(caseIdBox("*1931804C*"), "1931804C");
    await fill(card("*1931804C*").querySelector("select"), "ASPS01463");
    await click("Add", card("*1931804C*"));

    expect(asked).toEqual(["GET", "GET", "POST /brand-calls/acer", "POST /dismiss", "GET"]);
    expect(added).toEqual(["Acer case 1931804C added"]);
    expect(card("*1931804C*").querySelector("[role=alert]")).toBeNull();
    expect(text()).not.toContain("Unknown case.");
  });

  it("an id typed in small letters, or with spaces around it, is the same case: nothing is left", async () => {
    await open();
    await fill(caseIdBox("1931804C"), " 1931804c ");
    await fill(card("1931804C").querySelector("select"), "ASPS01463");
    await click("Add", card("1931804C"));

    expect(asked).toEqual(["GET", "GET", "POST /brand-calls/acer", "GET"]);
    expect((sent[0] as { calls: { caseId: string }[] }).calls).toMatchObject([{ caseId: "1931804c" }]);
  });
});

describe("a case read again after its WhatsApp message was edited", () => {
  const box = (label: string) =>
    card("1931804C").querySelector<HTMLInputElement>(`input[aria-label="${label}, case 1931804C"]`);

  it("is shown afresh, and is added as the message reads now", async () => {
    await open();
    await fill(box("Model"), "Veriton X");
    // Read again with nothing new: what was typed stays.
    await click("Refresh");
    expect(box("Model")?.value).toBe("Veriton X");

    // The message keeps its time when it is edited; only what was read from it changes.
    const edited = found("1931804C", {
      fields: {
        ...found("1931804C").fields,
        fullAddress: "12 Lake Road, Vellore",
        pincode: "632001",
        primaryContact: "9876500011",
      },
    });
    answer = (what) => (what === "GET" ? { data: overview({ toCheck: [edited, CLOSED] }) } : usual(what));
    await pause(REFRESH_MS);
    expect(card("1931804C").textContent).toContain("Address: 12 Lake Road, Vellore, 632001");
    expect(box("Full Address")?.value).toBe("12 Lake Road, Vellore");
    // What was typed goes too: the details start again from the message as it reads now.
    expect(box("Model")?.value).toBe("Veriton M4670G");

    await fill(card("1931804C").querySelector("select"), "ASPS01463");
    await click("Add", card("1931804C"));
    expect((sent[0] as { calls: Record<string, string>[] }).calls[0]).toMatchObject({
      fullAddress: "12 Lake Road, Vellore",
      pincode: "632001",
      primaryContact: "9876500011",
      regionCode: "ASPS01463",
    });
  });
});

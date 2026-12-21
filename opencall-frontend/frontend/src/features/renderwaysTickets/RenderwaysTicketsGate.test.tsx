// @vitest-environment jsdom
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type {
  RenderwaysTicketList,
  RenderwaysTicketRow,
} from "../../lib/renderwaysTicketsApiClient";
import type { TicketingTicket } from "../../lib/ticketingApiClient";
import { RenderwaysTicketsGate, RenderwaysTicketTab } from "./RenderwaysTicketsGate";

/** The tab around a stand-in for the HP and Acer tabs, mounted, with only the network faked. */

function row(number: number, overrides: Partial<RenderwaysTicketRow> = {}): RenderwaysTicketRow {
  return {
    id: `t-${number}`,
    ticketNumber: `RW-2026-${String(number).padStart(4, "0")}`,
    subject: "No display",
    category: "laptop-repair",
    serviceMode: "onsite",
    priority: "urgent",
    status: "in_progress",
    isOverdue: false,
    createdAt: "2026-12-21T12:12:00.000Z",
    updatedAt: "2026-12-21T12:20:00.000Z",
    customerName: "Ravi Kumar",
    customerPhone: "+91 98765 43210",
    technicianName: "Bala Murugan",
    device: { type: "Laptop", brand: "HP", model: "Pavilion 15", serialNumber: "5CD1" },
    location: { line1: "12 Main Road", city: "Salem", pincode: "636001" },
    ...overrides,
  };
}

const list = (overrides: Partial<RenderwaysTicketList> = {}): RenderwaysTicketList => ({
  counts: { open: 1204, closed: 30 },
  tickets: [row(2), row(1)],
  page: 1,
  pages: 1,
  more: false,
  ...overrides,
});

const DETAILS: TicketingTicket = {
  ...row(2),
  customer: { id: "c-1", name: "Ravi Kumar", phone: "+91 98765 43210", email: null, role: null },
  assignedTo: { id: "u-1", name: "Bala Murugan", phone: "9111111111", email: null, role: null },
  slaDueAt: "2026-12-21T16:12:00.000Z",
  description: "Nothing on the screen\nsince morning",
  device: { type: "Laptop", brand: "HP", model: "Pavilion 15", serialNumber: "5CD1", underWarranty: true },
  location: { line1: "12 Main Road", landmark: "", city: "Salem", state: "Tamil Nadu", pincode: "636001" },
  customerCompany: "Ravi Stores",
  preferredSlot: "2026-12-22T04:30:00.000Z",
  attachments: [{ url: "https://files.test/screen.jpg", filename: "screen.jpg", mimetype: "", size: 1 }],
  comments: [
    {
      id: "m-1",
      author: { id: "u-1", name: "Bala Murugan", email: null, phone: null, role: "technician" },
      message: "Panel is to be changed",
      isInternal: true,
      attachments: [],
      createdAt: "2026-12-21T12:15:00.000Z",
    },
  ],
  activity: [
    {
      action: "assigned",
      by: { id: "u-0", name: "Admin", email: null, phone: null, role: "admin" },
      from: "open",
      to: "assigned",
      note: "Assigned to Bala",
      at: "2026-12-21T12:14:00.000Z",
    },
  ],
  estimatedCost: 0,
  finalCost: 3200,
  resolutionSummary: "",
  rating: null,
  firstRespondedAt: null,
  resolvedAt: null,
  closedAt: null,
};

type Reply = { data: unknown } | { fails: string };

let container: HTMLDivElement;
let root: Root;
/** What was asked for: "counts", the list's query, or the ticket's id. */
let asked: string[];
let answer: (asked: string) => Reply | Promise<Reply>;
let brands: string[];

const usual = (asked: string): Reply => ({
  data: asked === "counts" ? list().counts : asked.startsWith("t-") ? DETAILS : list(),
});

beforeEach(() => {
  (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
  vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout", "Date"] });
  vi.setSystemTime(new Date("2026-12-21T12:30:00Z"));
  asked = [];
  brands = [];
  answer = usual;
  vi.stubGlobal(
    "fetch",
    vi.fn(async (input: string, init?: RequestInit) => {
      expect(new Headers(init?.headers).get("authorization")).toBe("Bearer tok");
      expect(init?.method ?? "GET").toBe("GET");
      const { pathname, searchParams } = new URL(input, "http://localhost");
      const what = pathname.startsWith("/api/v1/ticketing/tickets/")
        ? String(pathname.split("/").at(-1))
        : pathname === "/api/v1/renderways-tickets/counts"
          ? "counts"
          : ["view", "search", "page"].map((name) => searchParams.get(name)).join("|");
      asked.push(what);
      const reply = await answer(what);
      init?.signal?.throwIfAborted();
      return "fails" in reply
        ? Response.json({ error: { message: reply.fails } }, { status: 502 })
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

async function mount(show = true): Promise<void> {
  await act(async () =>
    root.render(
      <RenderwaysTicketsGate
        show={show}
        token="tok"
        brandCounts={{ HP: 1185, ACER: 42 }}
        onBrand={(brand) => brands.push(brand)}
      >
        <main>
          <RenderwaysTicketTab />
          <input aria-label="HP search" />
        </main>
      </RenderwaysTicketsGate>,
    ),
  );
  await pause();
}

const text = (): string => container.textContent ?? "";
const page = (): HTMLElement | null => container.querySelector("main");
const isPageHidden = (): boolean => page()?.parentElement?.style.display === "none";
const rows = (): string[] =>
  Array.from(container.querySelectorAll("tbody tr")).map((element) => String(element.textContent));

function find(words: string, selector = "button"): HTMLElement {
  const found = Array.from(container.querySelectorAll<HTMLElement>(selector)).find((element) =>
    element.textContent?.includes(words),
  );
  if (!found) {
    throw new Error(`no ${selector} with "${words}" in: ${text()}`);
  }
  return found;
}
async function click(words: string, selector = "button"): Promise<void> {
  await act(async () => find(words, selector).click());
  await pause();
}
async function open(): Promise<void> {
  await mount();
  await click("Renderways Ticket");
}
async function type(value: string): Promise<void> {
  const box = container.querySelector<HTMLInputElement>('[aria-label="Search Renderways tickets"]');
  await act(async () => {
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")?.set?.call(box, value);
    box?.dispatchEvent(new Event("input", { bubbles: true }));
  });
}
const tabs = (): string[] =>
  Array.from(container.querySelectorAll('[aria-label="Brand"] [role=tab]')).map(
    (tab) => `${tab.textContent}${tab.getAttribute("aria-selected") === "true" ? " (open)" : ""}`,
  );

describe("without the tab", () => {
  it("the page is as it was and nothing is asked for", async () => {
    await mount(false);
    expect(container.innerHTML).toBe('<main><input aria-label="HP search"></main>');
    await pause(120_000);
    expect(asked).toEqual([]);
  });
});

describe("the closed tab", () => {
  it("counts the open tickets and leaves the page alone", async () => {
    await mount();
    expect(find("Renderways Ticket").textContent).toBe("Renderways Ticket1,204");
    expect(isPageHidden()).toBe(false);
    expect(asked).toEqual(["counts"]);
  });

  it("does not disturb the page when Renderways cannot be read", async () => {
    answer = () => ({ fails: "The Renderways API could not be reached" });
    await mount();
    expect(find("Renderways Ticket").textContent).toBe("Renderways Ticket?");
    expect(isPageHidden()).toBe(false);
    expect(text()).not.toContain("could not");
  });
});

describe("the open tab", () => {
  it("stands beside HP and Acer and keeps the page behind it", async () => {
    await mount();
    const search = container.querySelector<HTMLInputElement>('[aria-label="HP search"]');
    await click("Renderways Ticket");
    expect(tabs()).toEqual(["HP1,185", "Acer42", "Renderways Ticket1,204 (open)"]);
    expect(isPageHidden()).toBe(true);
    expect(asked).toEqual(["counts", "open||1"]);

    await click("Acer");
    expect(brands).toEqual(["ACER"]);
    expect(isPageHidden()).toBe(false);
    expect(tabs()).toEqual([]);
    expect(container.querySelector('[aria-label="HP search"]')).toBe(search);
  });

  it("lists what was raised, by whom and where it stands", async () => {
    answer = () => ({
      data: list({
        tickets: [
          row(2, { isOverdue: true }),
          row(1, {
            subject: "[deleted]",
            customerName: "Deleted customer",
            customerPhone: "deleted-65f0",
            technicianName: "",
            device: { type: "Printer", brand: "", model: "", serialNumber: "" },
            location: { line1: "", city: "Chennai", pincode: "" },
          }),
        ],
      }),
    });
    await open();
    for (const part of [
      "RW-2026-0002Onsite",
      "21 Dec 20265:42 pm",
      "Ravi Kumar+91 98765 43210",
      "Salem 636001",
      "HP Pavilion 15Laptop · 5CD1",
      "No displayLaptop repair",
      "Urgent",
      "In progressOverdue",
      "Bala Murugan",
    ]) {
      expect(rows()[0]).toContain(part);
    }
    expect(rows()[1]).toContain("Deleted customer—Printer[deleted]");
    expect(rows()[1]).toContain("Not assigned");
  });

  it("switches between open, closed and all, and never shows one under the other's name", async () => {
    await open();
    expect(find("Open", ".ccSeg button").textContent).toBe("Open 1,204");
    expect(find("Closed", ".ccSeg button").textContent).toBe("Closed 30");
    expect(find("All", ".ccSeg button").textContent).toBe("All 1,234");

    let arrive: (reply: Reply) => void = () => undefined;
    answer = () => new Promise((resolve) => (arrive = resolve));
    await click("Closed", ".ccSeg button");
    expect(find("Closed", ".ccSeg button").getAttribute("aria-pressed")).toBe("true");
    expect(asked.at(-1)).toBe("closed||1");
    expect(rows()).toEqual([]);
    expect(text()).toContain("Loading the Renderways tickets…");
    arrive({ data: list({ tickets: [row(9)] }) });
    await pause();
    expect(rows()).toHaveLength(1);
  });

  it("turns the pages", async () => {
    answer = (what) => ({ data: list({ page: Number(what.split("|")[2]), pages: 3 }) });
    await open();
    expect(find("Previous")).toHaveProperty("disabled", true);
    await click("Next");
    await click("Next");
    expect(asked.slice(-2)).toEqual(["open||2", "open||3"]);
    expect(text()).toContain("Page 3 of 3");
    expect(find("Next")).toHaveProperty("disabled", true);
    await click("Closed", ".ccSeg button");
    expect(asked.at(-1)).toBe("closed||1");
  });

  it("goes on from the page it was given when the list has become shorter", async () => {
    answer = () => ({ data: list({ page: 2, pages: 2 }) });
    await open();
    expect(text()).toContain("Page 2 of 2");
    await click("Previous");
    expect(asked.at(-1)).toBe("open||1");
  });

  it("says when there is nothing", async () => {
    answer = () => ({ data: list({ tickets: [] }) });
    await open();
    expect(text()).toContain("There is no open Renderways ticket.");
    await click("All", ".ccSeg button");
    expect(text()).toContain("No ticket has been raised in Renderways yet.");
  });
});

describe("the search", () => {
  it("waits for the typing to stop and starts at the first page", async () => {
    answer = (what) => ({ data: list({ page: Number(what.split("|")[2]), pages: 3 }) });
    await open();
    await click("Next");
    await type("ra");
    await pause(200);
    await type("ravi ");
    await pause(399);
    expect(asked).toHaveLength(3);
    await pause(1);
    expect(asked.slice(3)).toEqual(["open|ravi |1"]);
    expect(text()).toContain("2 found");
    // What was typed stays as it is, or the next word would stick to this one.
    expect(container.querySelector<HTMLInputElement>("[type=search]")?.value).toBe("ravi ");
  });

  it("is not made again, nor its rows taken away, by leaving the box", async () => {
    await open();
    await type("ravi");
    await pause(400);
    const before = asked.length;
    await act(async () => {
      container
        .querySelector("[type=search]")
        ?.dispatchEvent(new FocusEvent("focusout", { bubbles: true }));
    });
    expect(asked).toHaveLength(before);
    expect(rows()).toHaveLength(2);
  });

  it("offers to look in all tickets when the open ones have no match", async () => {
    answer = (what) => ({ data: what.startsWith("all") ? list() : list({ tickets: [] }) });
    await open();
    await type("RW-2025-0007");
    await pause(400);
    expect(text()).toContain("No open ticket matches “RW-2025-0007”.");
    await click("Look in all tickets");
    expect(asked.at(-1)).toBe("all|RW-2025-0007|1");
    expect(rows()).toHaveLength(2);
  });

  it("says when more tickets match than are listed", async () => {
    answer = () => ({ data: list({ more: true }) });
    await open();
    expect(text()).toContain("Too many tickets match to list them all.");
  });
});

describe("a new ticket", () => {
  it("shows up within a minute, on the closed tab's count and in the open tab", async () => {
    await mount();
    answer = () => ({ data: { open: 1205, closed: 30 } });
    await pause(59_999);
    expect(asked).toHaveLength(1);
    await pause(1);
    expect(find("Renderways Ticket").textContent).toBe("Renderways Ticket1,205");

    answer = usual;
    await click("Renderways Ticket");
    answer = () => ({ data: list({ tickets: [row(3), row(2), row(1)] }) });
    await pause(60_000);
    expect(rows()).toHaveLength(3);
    expect(text()).toContain("Updated 6:02 pm");
  });

  it("is not asked for while the browser tab is out of sight, but at once after it", async () => {
    const hidden = vi.spyOn(document, "hidden", "get").mockReturnValue(true);
    await mount();
    await pause(300_000);
    expect(asked).toHaveLength(1);
    hidden.mockReturnValue(false);
    act(() => void document.dispatchEvent(new Event("visibilitychange")));
    await pause();
    expect(asked).toHaveLength(2);
    act(() => void document.dispatchEvent(new Event("visibilitychange")));
    await pause();
    expect(asked).toHaveLength(2);
    await pause(60_000);
    expect(asked).toHaveLength(3);
  });

  it("can be looked for by hand", async () => {
    await open();
    answer = () => ({ data: list({ tickets: [row(3)] }) });
    await click("Refresh");
    expect(rows()).toHaveLength(1);
  });

  it("is no longer asked for once the page is left", async () => {
    await open();
    act(() => root.render(null));
    await pause(300_000);
    expect(asked).toHaveLength(2);
  });
});

describe("when Renderways cannot be read", () => {
  it("says why, and tries again by hand or by itself", async () => {
    answer = () => ({ fails: "Renderways has service access turned off." });
    await open();
    expect(find("could not be loaded", "[role=alert]").textContent).toBe(
      "The Renderways tickets could not be loaded. Renderways has service access turned off.",
    );
    answer = usual;
    await pause(60_000);
    expect(container.querySelector("[role=alert]")).toBeNull();
    expect(rows()).toHaveLength(2);
  });

  it("keeps the rows it has, with a notice", async () => {
    await open();
    answer = () => ({ fails: "The Renderways API could not be reached" });
    await click("Refresh");
    expect(rows()).toHaveLength(2);
    expect(text()).toContain("These tickets could not be updated. The Renderways API could not be reached");
    expect(tabs()[2]).toBe("Renderways Ticket1,204 (open)");
    answer = usual;
    await click("Refresh");
    expect(container.querySelector("[role=alert]")).toBeNull();
  });
});

describe("one ticket", () => {
  it("opens from its row with everything about it, and closes again", async () => {
    await open();
    await click("RW-2026-0002", "tbody tr");
    expect(asked.at(-1)).toBe("t-2");
    for (const part of [
      "RW-2026-0002 · No display",
      "Raised 21 Dec 2026, 5:42 pm · Laptop repair",
      "NameRavi Kumar",
      "Phone+91 98765 43210",
      "Email—",
      "CompanyRavi Stores",
      "Address12 Main Road, Salem, Tamil Nadu, 636001",
      "Preferred time22 Dec 2026, 10:00 am",
      "TechnicianBala Murugan · 9111111111",
      "Brand / modelHP Pavilion 15",
      "Under warrantyYes",
      "SLA due21 Dec 2026, 9:42 pm",
      "Estimate—",
      "Final cost₹3,200",
      "Nothing on the screen\nsince morning",
      "Conversation (1)",
      "Internal note 21 Dec 2026, 5:45 pmPanel is to be changed",
      "Assigned Open → Assigned · Admin · 21 Dec 2026, 5:44 pmAssigned to Bala",
    ]) {
      expect(text()).toContain(part);
    }
    expect(find("screen.jpg", "a").getAttribute("href")).toBe("https://files.test/screen.jpg");
    expect(rows()).toEqual([]);
    await click("← All tickets");
    expect(rows()).toHaveLength(2);
  });

  it("is loaded again when it has changed in Renderways, and only then", async () => {
    await open();
    await click("RW-2026-0002", "tbody tr");
    const loads = () => asked.filter((what) => what === "t-2").length;
    await pause(60_000);
    expect(loads()).toBe(1);

    answer = (what) => ({
      data:
        what === "t-2"
          ? { ...DETAILS, status: "resolved" }
          : list({ tickets: [row(2, { updatedAt: "2026-12-21T12:31:30.000Z" })] }),
    });
    await pause(60_000);
    expect(loads()).toBe(2);
    expect(text()).toContain("Resolved");
  });

  it("says why it cannot be loaded and tries again by hand", async () => {
    answer = (what) => (what === "t-2" ? { fails: "Not found in Renderways" } : usual(what));
    await open();
    await click("RW-2026-0002", "tbody tr");
    expect(text()).toContain("This ticket could not be loaded. Not found in Renderways");
    answer = usual;
    await click("Try again");
    expect(text()).toContain("Ravi Stores");
    expect(container.querySelector("[role=alert]")).toBeNull();
  });

  it("stays on screen with a notice when it cannot be loaded again", async () => {
    await open();
    await click("RW-2026-0002", "tbody tr");
    answer = (what) =>
      what === "t-2"
        ? { fails: "The Renderways API could not be reached" }
        : { data: list({ tickets: [row(2, { updatedAt: "2026-12-21T12:31:30.000Z" })] }) };
    await pause(60_000);
    expect(text()).toContain("This ticket could not be updated. The Renderways API could not be reached");
    expect(text()).toContain("Ravi Stores");
  });

  it("is read from its top, and the list is found again at its row", async () => {
    await open();
    expect(document.activeElement?.textContent).toBe("Renderways Ticket1,204");
    await click("RW-2026-0001", "tbody tr");
    expect(document.activeElement?.textContent).toBe("← All tickets");
    await click("← All tickets");
    expect(document.activeElement?.textContent).toBe("RW-2026-0001");
    // Only on the way back: later loads leave the reader where they are.
    find("Refresh").focus();
    await pause(60_000);
    expect(document.activeElement?.textContent).toBe("Refresh");
  });
});

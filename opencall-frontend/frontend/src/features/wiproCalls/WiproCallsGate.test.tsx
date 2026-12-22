// @vitest-environment jsdom
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { StatusGroup } from "../../components/RTPLStatusDropdown";
import type { DropdownEngineer } from "../../lib/api/types";
import type {
  WiproCallDetails,
  WiproCallList,
  WiproCallRow,
  WiproMessage,
  WiproReader,
} from "../../lib/wiproCallsApiClient";
import {
  RenderwaysTicketsGate,
  RenderwaysTicketTab,
} from "../renderwaysTickets/RenderwaysTicketsGate";
import { WiproCallsGate } from "./WiproCallsGate";
import { WiproCallsProvider, WiproTab } from "./WiproTab";

/**
 * The Wipro tab with the Renderways Ticket tab, around a stand-in for the HP and Acer tabs,
 * mounted, with only the network faked.
 */

const LINKED: WiproReader = {
  state: "linked",
  detail: "",
  phone: "919876543210",
  groups: [
    { name: "Wipro-Bank Project", isFound: true },
    { name: "Wipro-Omega", isFound: true },
  ],
  reportedAt: "2026-12-22T06:59:00.000Z",
  linkCode: null,
  linkPhone: "",
  isLinkRequested: false,
};

function message(id: string, overrides: Partial<WiproMessage> = {}): WiproMessage {
  return {
    id,
    group: "Wipro-Bank Project",
    sender: "Karthik Wipro",
    kind: "chat",
    text: "Ticket: WB-2026-0042\nProblem: UPS beeping",
    sentAt: "2026-12-22T05:10:00.000Z",
    isDeleted: false,
    ...overrides,
  };
}

function row(number: number, overrides: Partial<WiproCallRow> = {}): WiproCallRow {
  return {
    id: `c-${number}`,
    ticketId: `WB-2026-${String(40 + number).padStart(4, "0")}`,
    group: "Wipro-Bank Project",
    raisedAt: "2026-12-22T05:10:00.000Z",
    raisedBy: "Karthik Wipro",
    problem: "UPS beeping",
    customer: "Canara Bank, Anna Nagar",
    phone: "9876501234",
    address: "12 2nd Avenue, Anna Nagar, Chennai",
    engineer: "",
    status: "",
    remarks: "",
    closedAt: null,
    closedBy: "",
    messageCount: 1,
    lastMessage: message(`m-${number}`),
    ...overrides,
  };
}

const list = (overrides: Partial<WiproCallList> = {}): WiproCallList => ({
  counts: { open: 3, closed: 1 },
  reader: LINKED,
  calls: [row(2), row(1)],
  messages: [],
  page: 1,
  pages: 1,
  ...overrides,
});

const { messageCount: _count, lastMessage: _last, ...CALL } = row(2);
const DETAILS: WiproCallDetails = {
  ...CALL,
  details: [
    { label: "Problem", value: "UPS beeping" },
    { label: "Customer", value: "Canara Bank, Anna Nagar" },
    { label: "Contact", value: "9876501234" },
  ],
  messages: [
    message("m-2"),
    message("m-3", { sender: "Ravi", text: "Engineer reached\nthe site", sentAt: "2026-12-22T06:00:00.000Z" }),
    message("m-4", { isDeleted: true, text: "wrong ticket", kind: "image" }),
  ],
};

const ENGINEERS: DropdownEngineer[] = [
  { id: "e-1", engineerCode: "E1", engineerName: "Ravi Kumar" },
  { id: "e-2", engineerCode: null, engineerName: "Bala Murugan" },
];
const STATUS_GROUPS: StatusGroup[] = [
  { group: "Open", options: ["Engineer visited", "Part pending"] },
  { group: "Closed", options: ["Call closed"] },
];

type Reply = { data: unknown } | { fails: string; status?: number };

let container: HTMLDivElement;
let root: Root;
/** What was asked for: "counts", "list view|search|page", "PATCH /c-2"… */
let asked: string[];
/** What was sent with a PATCH or POST. */
let sent: unknown[];
let answer: (asked: string, body: unknown) => Reply | Promise<Reply>;
let brands: string[];

function usual(what: string, body: unknown): Reply {
  if (what === "rw counts") return { data: { open: 1204, closed: 30 } };
  if (what === "rw list") return { data: { counts: { open: 1204, closed: 30 }, tickets: [], page: 1, pages: 1, more: false } };
  if (what === "counts") return { data: list().counts };
  if (what === "GET /c-2") return { data: DETAILS };
  if (what === "PATCH /c-2") {
    const change = body as { closed?: boolean };
    return {
      data: {
        ...DETAILS,
        ...change,
        closedAt: change.closed ? "2026-12-22T07:00:00.000Z" : null,
        closedBy: change.closed ? "boss" : "",
      },
    };
  }
  if (what === "POST /link-code") return { data: { ...LINKED, state: "not_linked", isLinkRequested: true } };
  return { data: list() };
}

beforeEach(() => {
  (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
  vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout", "Date"] });
  vi.setSystemTime(new Date("2026-12-22T07:00:00Z"));
  asked = [];
  sent = [];
  brands = [];
  answer = usual;
  vi.stubGlobal(
    "fetch",
    vi.fn(async (input: string, init?: RequestInit) => {
      expect(new Headers(init?.headers).get("authorization")).toBe("Bearer tok");
      const method = init?.method ?? "GET";
      const body: unknown = typeof init?.body === "string" ? JSON.parse(init.body) : undefined;
      const { pathname, searchParams } = new URL(input, "http://localhost");
      const rest = pathname.replace("/api/v1/wipro-calls", "");
      const what = pathname.startsWith("/api/v1/renderways-tickets")
        ? pathname.endsWith("/counts") ? "rw counts" : "rw list"
        : rest === "/counts"
          ? "counts"
          : rest === ""
            ? `list ${["view", "search", "page"].map((name) => searchParams.get(name)).join("|")}`
            : `${method} ${rest}`;
      if (body !== undefined) {
        expect(new Headers(init?.headers).get("content-type")).toBe("application/json");
        sent.push(body);
      }
      asked.push(what);
      const reply = await answer(what, body);
      init?.signal?.throwIfAborted();
      return "fails" in reply
        ? Response.json({ error: { message: reply.fails } }, { status: reply.status ?? 502 })
        : Response.json(reply, { status: method === "POST" ? 202 : 200 });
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
  const brandCounts = { HP: 1185, ACER: 42 };
  const onBrand = (brand: string) => brands.push(brand);
  await act(async () =>
    root.render(
      <WiproCallsProvider show={show} token="tok">
        <RenderwaysTicketsGate show={show} token="tok" brandCounts={brandCounts} onBrand={onBrand}>
          <WiproCallsGate
            brandCounts={brandCounts}
            onBrand={onBrand}
            engineers={ENGINEERS}
            statusGroups={STATUS_GROUPS}
          >
            <main>
              <RenderwaysTicketTab />
              <WiproTab />
              <input aria-label="HP search" />
            </main>
          </WiproCallsGate>
        </RenderwaysTicketsGate>
      </WiproCallsProvider>,
    ),
  );
  await pause();
}

const text = (): string => container.textContent ?? "";
const page = (): HTMLElement | null => container.querySelector("main");
function isPageHidden(): boolean {
  for (let element = page()?.parentElement; element && element !== container; element = element.parentElement) {
    if (element.style.display === "none") {
      return true;
    }
  }
  return false;
}
const rows = (): string[] =>
  Array.from(container.querySelectorAll("tbody tr")).map((element) => String(element.textContent));

function find(words: string, selector = "button", within: ParentNode = container): HTMLElement {
  const found = Array.from(within.querySelectorAll<HTMLElement>(selector)).find((element) =>
    element.textContent?.includes(words),
  );
  if (!found) {
    throw new Error(`no ${selector} with "${words}" in: ${text()}`);
  }
  return found;
}
async function click(words: string, selector = "button", within: ParentNode = container): Promise<void> {
  await act(async () => find(words, selector, within).click());
  await pause();
}
async function open(): Promise<void> {
  await mount();
  await click("Wipro");
}
/** Types into a box as a person would, which React hears of. */
async function fill(element: HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement | null, value: string) {
  if (!element) {
    throw new Error(`no such box in: ${text()}`);
  }
  await act(async () => {
    Object.getOwnPropertyDescriptor(Object.getPrototypeOf(element), "value")?.set?.call(element, value);
    element.dispatchEvent(new Event(element instanceof HTMLSelectElement ? "change" : "input", { bubbles: true }));
  });
}
const box = <T extends Element>(selector: string) => container.querySelector<T>(selector);
const tabs = (): string[] =>
  Array.from(container.querySelectorAll('[aria-label="Brand"] [role=tab]')).map(
    (tab) => `${tab.textContent}${tab.getAttribute("aria-selected") === "true" ? " (open)" : ""}`,
  );
const lists = () => asked.filter((what) => what.startsWith("list "));

describe("without the tab", () => {
  it("the page is as it was and nothing is asked for", async () => {
    await mount(false);
    expect(container.innerHTML).toBe('<main><input aria-label="HP search"></main>');
    await pause(120_000);
    expect(asked).toEqual([]);
  });
});

describe("the closed tab", () => {
  it("counts the open calls and leaves the page alone", async () => {
    await mount();
    expect(find("Wipro").textContent).toBe("Wipro3");
    expect(isPageHidden()).toBe(false);
    expect(asked.sort()).toEqual(["counts", "rw counts"]);
  });

  it("does not disturb the page when the calls cannot be read", async () => {
    answer = (what, body) => (what === "counts" ? { fails: "Not found", status: 404 } : usual(what, body));
    await mount();
    expect(find("Wipro").textContent).toBe("Wipro?");
    expect(find("Renderways Ticket").textContent).toBe("Renderways Ticket1,204");
    expect(isPageHidden()).toBe(false);
    expect(text()).not.toContain("could not");
  });
});

describe("the open tab", () => {
  it("stands beside HP, Acer and Renderways Ticket and keeps the page behind it", async () => {
    await mount();
    const search = box('[aria-label="HP search"]');
    await click("Wipro");
    expect(tabs()).toEqual(["HP1,185", "Acer42", "Renderways Ticket1,204", "Wipro3 (open)"]);
    expect(document.activeElement?.textContent).toBe("Wipro3");
    expect(isPageHidden()).toBe(true);
    expect(lists()).toEqual(["list open||1"]);

    await click("Acer");
    expect(brands).toEqual(["ACER"]);
    expect(isPageHidden()).toBe(false);
    expect(tabs()).toEqual([]);
    expect(box('[aria-label="HP search"]')).toBe(search);
  });

  it("goes to Renderways Ticket and back, and from there to Wipro", async () => {
    await open();
    await click("Renderways Ticket");
    expect(tabs()).toEqual(["HP1,185", "Acer42", "Renderways Ticket1,204 (open)", "Wipro3"]);
    expect(text()).not.toContain("Calls raised in the Wipro");
    await click("HP");
    expect(brands).toEqual(["HP"]);
    // The records, not the Wipro tab that was open before.
    expect(isPageHidden()).toBe(false);
    expect(tabs()).toEqual([]);

    await click("Renderways Ticket");
    await click("Wipro");
    expect(tabs()).toEqual(["HP1,185", "Acer42", "Renderways Ticket1,204", "Wipro3 (open)"]);
    expect(text()).toContain("Calls raised in the Wipro");
    await click("Acer");
    expect(isPageHidden()).toBe(false);
    expect(tabs()).toEqual([]);
  });

  it("lists the calls, what was last written and how far each is", async () => {
    answer = (what, body) =>
      what.startsWith("list ")
        ? {
            data: list({
              calls: [
                row(3, {
                  messageCount: 3,
                  lastMessage: message("m-9", { sender: "Ravi", text: "Engineer reached\nthe site" }),
                }),
                row(2, {
                  messageCount: 2,
                  lastMessage: message("m-8", { kind: "image", text: "" }),
                }),
                row(1, {
                  engineer: "Bala Murugan",
                  status: "Call closed",
                  closedAt: "2026-12-22T06:30:00.000Z",
                  phone: "",
                }),
              ],
            }),
          }
        : usual(what, body);
    await open();
    const [third, second, first] = rows();
    expect(third).toContain("WB-2026-0043");
    expect(third).toContain("Wipro-Bank Project");
    expect(third).toContain("Karthik Wipro");
    expect(third).toContain("Canara Bank, Anna Nagar9876501234");
    expect(third).toContain("12 2nd Avenue, Anna Nagar, Chennai");
    expect(third).toContain("UPS beeping");
    expect(third).toContain("Engineer reached the site");
    expect(third).toContain("Ravi · ");
    expect(third).toContain("3 messages");
    expect(third).toContain("Not assigned");
    expect(second).toContain("Photo");
    expect(first).toContain("Bala Murugan");
    expect(first).toContain("Call closed");
    expect(first).toContain("Closed");
    // One message: nothing later than what raised it.
    expect(first).not.toContain("messages");
    expect(text()).toContain("Open 3");
    expect(text()).toContain("Closed 1");
    expect(text()).toContain("All 4");
    expect(text()).toContain("Read from WhatsApp +91 98765 43210, last at");
  });

  it("shows the calls asked for", async () => {
    await open();
    await click("Closed 1");
    expect(lists().at(-1)).toBe("list closed||1");

    answer = (what, body) => (what.startsWith("list ") ? { data: list({ calls: [] }) } : usual(what, body));
    await fill(box('[aria-label="Search Wipro calls"]'), "0042");
    await pause(400);
    expect(lists().at(-1)).toBe("list closed|0042|1");
    expect(text()).toContain("Nothing closed matches “0042”.");
    await click("Look in all calls");
    expect(lists().at(-1)).toBe("list all|0042|1");
    expect(text()).toContain("Nothing matches “0042”.");
  });

  it("goes through the pages", async () => {
    answer = (what, body) => (what.startsWith("list ") ? { data: list({ pages: 3 }) } : usual(what, body));
    await open();
    expect(text()).toContain("Page 1 of 3");
    await click("Next");
    expect(lists().at(-1)).toBe("list open||2");
  });

  it("lists the messages that name no ticket", async () => {
    answer = (what, body) =>
      what === "list messages||1"
        ? {
            data: list({
              calls: [],
              messages: [
                message("x-1", { text: "Good morning all" }),
                message("x-2", { kind: "image", text: "meter photo", group: "Wipro-Omega" }),
                message("x-3", { isDeleted: true, text: "oops" }),
              ],
            }),
          }
        : usual(what, body);
    await open();
    await click("Other messages");
    expect(Array.from(container.querySelectorAll("th")).map((th) => th.textContent)).toEqual([
      "Sent",
      "Group",
      "From",
      "Message",
    ]);
    const [first, second, third] = rows();
    expect(first).toContain("Karthik WiproGood morning all");
    expect(second).toContain("Wipro-Omega");
    expect(second).toContain("Photo meter photo");
    expect(third).toContain("Deleted oops");
  });

  it("is loaded again every minute, and every few seconds while WhatsApp is linked", async () => {
    await open();
    await pause(59_000);
    expect(lists()).toHaveLength(1);
    answer = (what, body) =>
      what.startsWith("list ")
        ? { data: list({ reader: { ...LINKED, state: "code", linkCode: "K7QM-2XTP", linkPhone: "919876543210" } }) }
        : usual(what, body);
    await pause(1_000);
    expect(lists()).toHaveLength(2);
    await pause(4_000);
    expect(lists()).toHaveLength(3);
    answer = usual;
    await pause(4_000);
    expect(lists()).toHaveLength(4);
    await pause(4_000);
    expect(lists()).toHaveLength(4);
  });
});

describe("a call", () => {
  it("opens with what its messages say, and goes back to its row", async () => {
    await open();
    await click("WB-2026-0042");
    expect(asked.at(-1)).toBe("GET /c-2");
    expect(document.activeElement?.textContent).toBe("← All Wipro calls");
    expect(text()).toContain("WB-2026-0042 · UPS beeping");
    expect(text()).toContain("by Karthik Wipro in Wipro-Bank Project");
    const facts = Array.from(container.querySelectorAll("dt")).map((dt) => `${dt.textContent}: ${dt.nextElementSibling?.textContent}`);
    expect(facts).toEqual(["Problem: UPS beeping", "Customer: Canara Bank, Anna Nagar", "Contact: 9876501234"]);
    expect(find("9876501234", "a").getAttribute("href")).toBe("tel:9876501234");
    expect(text()).toContain("Messages (3)");
    expect(find("Engineer reached", "p").textContent).toBe("Engineer reached\nthe site");
    expect(text()).toContain("Deleted in WhatsApp");

    await click("← All Wipro calls");
    expect(document.activeElement?.textContent).toBe("WB-2026-0042");
  });

  it("saves only what was changed", async () => {
    await open();
    await click("WB-2026-0042");
    expect(find("Save").hasAttribute("disabled")).toBe(true);
    const engineer = container.querySelector("select");
    expect(Array.from(engineer?.options ?? []).map((option) => option.text)).toEqual([
      "Not assigned",
      "Ravi Kumar",
      "Bala Murugan",
    ]);
    // Changed and changed back is not a change.
    await fill(box("textarea"), "Something");
    await fill(box("textarea"), "");
    expect(find("Save").hasAttribute("disabled")).toBe(true);
    expect(find("Close call").textContent).toBe("Close call");
    await fill(engineer, "Ravi Kumar");
    await fill(box("textarea"), "  UPS battery to change ");
    const before = lists().length;
    await click("Save");
    expect(asked).toContain("PATCH /c-2");
    expect(sent).toEqual([{ engineer: "Ravi Kumar", remarks: "UPS battery to change" }]);
    expect(text()).toContain("Saved.");
    // The list behind it, too.
    expect(lists().length).toBeGreaterThan(before);
  });

  it("takes the status from the picker", async () => {
    await open();
    await click("WB-2026-0042");
    await click("Choose a status");
    await click("Engineer visited", "button", document.body);
    await click("Save");
    expect(sent).toEqual([{ status: "Engineer visited" }]);
  });

  it("closes and reopens", async () => {
    await open();
    await click("WB-2026-0042");
    await click("Close call");
    expect(sent).toEqual([{ closed: true }]);
    expect(text()).toContain("Closed.");
    expect(find("Closed", "span.adminTag").textContent).toBe("Closed");
    await click("Reopen call");
    expect(sent.at(-1)).toEqual({ closed: false });
    expect(text()).toContain("Opened again.");

    await fill(box("textarea"), "Done by phone");
    expect(find("Save and close call")).toBeTruthy();
    await click("Save and close call");
    expect(sent.at(-1)).toEqual({ remarks: "Done by phone", closed: true });
  });

  it("keeps an engineer who is not in the list", async () => {
    answer = (what, body) =>
      what === "GET /c-2" ? { data: { ...DETAILS, engineer: "Old Name" } } : usual(what, body);
    await open();
    await click("WB-2026-0042");
    const engineer = container.querySelector("select");
    expect(engineer?.value).toBe("Old Name");
    expect(engineer?.selectedOptions[0]?.text).toBe("Old Name (Inactive/Not in list)");
  });

  it("keeps what was typed when it cannot be saved", async () => {
    answer = (what, body) =>
      what === "PATCH /c-2" ? { fails: "The database is busy" } : usual(what, body);
    await open();
    await click("WB-2026-0042");
    await fill(box("textarea"), "Call the branch manager");
    await click("Save");
    expect(text()).toContain("Not saved. The database is busy");
    expect(box<HTMLTextAreaElement>("textarea")?.value).toBe("Call the branch manager");
  });
});

describe("the WhatsApp reader", () => {
  const withReader = (reader: Partial<WiproReader>) => {
    answer = (what, body) =>
      what.startsWith("list ") ? { data: list({ reader: { ...LINKED, ...reader } }) } : usual(what, body);
  };

  it("says when it has not been started", async () => {
    withReader({ state: "never", groups: [], phone: "" });
    await open();
    expect(text()).toContain("The WhatsApp reader has not been started yet.");
    expect(text()).toContain("“Wipro-Bank Project” and “Wipro-Omega”");
  });

  it("says when it has stopped", async () => {
    withReader({ state: "silent" });
    await open();
    expect(find("has stopped", "[role=alert]").textContent).toContain("It last reported");
  });

  it("asks for a number and gets a code for it", async () => {
    withReader({ state: "not_linked", phone: "", detail: "The code was not used in time. Ask for a new one." });
    await open();
    expect(text()).toContain("No WhatsApp is linked yet.");
    expect(text()).toContain("The code was not used in time. Ask for a new one.");
    expect(find("Get link code").hasAttribute("disabled")).toBe(true);
    await fill(box('[aria-label="WhatsApp number"]'), "98765 43210");
    const before = lists().length;
    await click("Get link code");
    expect(asked).toContain("POST /link-code");
    expect(sent).toEqual([{ phone: "98765 43210" }]);
    expect(lists().length).toBeGreaterThan(before);
  });

  it("says why a number was not taken", async () => {
    withReader({ state: "not_linked", phone: "" });
    answer = ((last) => (what: string, body: unknown) =>
      what === "POST /link-code"
        ? { fails: "Type the whole WhatsApp number, ten digits for an Indian one.", status: 422 }
        : last(what, body))(answer);
    await open();
    await fill(box('[aria-label="WhatsApp number"]'), "12345");
    await click("Get link code");
    expect(find("Type the whole WhatsApp number", "[role=alert]")).toBeTruthy();
    expect(box<HTMLInputElement>('[aria-label="WhatsApp number"]')?.value).toBe("12345");
  });

  it("waits for the code", async () => {
    withReader({ state: "not_linked", phone: "", isLinkRequested: true, linkPhone: "919876543210" });
    await open();
    expect(text()).toContain("Asking WhatsApp for a link code for +91 98765 43210…");
    expect(box('[aria-label="WhatsApp number"]')).toBeNull();
  });

  it("shows the code and how to type it", async () => {
    withReader({ state: "code", phone: "", linkCode: "K7QM-2XTP", linkPhone: "919876543210" });
    await open();
    expect(text()).toContain("Type this code on the phone of +91 98765 43210:");
    expect(text()).toContain("K7QM-2XTP");
    expect(text()).toContain("Tap Linked devices, then Link device.");
    expect(text()).toContain("“Link with phone number instead”");
    expect(box('[aria-label="WhatsApp number"]')).toBeNull();
    await click("Use another number");
    expect(document.activeElement?.getAttribute("aria-label")).toBe("WhatsApp number");
  });

  it("says which group the linked number is not in", async () => {
    withReader({ groups: [{ name: "Wipro-Bank Project", isFound: true }, { name: "Wipro-Omega", isFound: false }] });
    await open();
    expect(find("is not in", "[role=alert]").textContent).toContain(
      "The linked WhatsApp +91 98765 43210 is not in “Wipro-Omega”.",
    );
  });

  it("says what the problem is", async () => {
    withReader({ state: "problem", detail: "WhatsApp Web has no connection to WhatsApp." });
    await open();
    expect(find("has a problem", "[role=alert]").textContent).toContain(
      "WhatsApp Web has no connection to WhatsApp.",
    );
  });
});

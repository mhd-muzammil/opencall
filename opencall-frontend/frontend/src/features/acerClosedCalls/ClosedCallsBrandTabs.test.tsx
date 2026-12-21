// @vitest-environment jsdom
import { act, useState } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import * as XLSX from "xlsx";
import type { AcerClosedCall, AcerClosedCalls } from "../../lib/acerClosedCallsApiClient";
import { ClosedCallsBrandTabs } from "./ClosedCallsBrandTabs";

/** The tabs with a stand-in for the HP page, mounted, with only the network faked. */

vi.mock("xlsx", async (original) => ({
  ...(await original<typeof import("xlsx")>()),
  writeFile: vi.fn(),
}));

type Reply = { status: number; body: unknown } | Promise<{ status: number; body: unknown }>;
const ok = (data: AcerClosedCalls) => ({ status: 200, body: { data } });

function call(number: number, overrides: Partial<AcerClosedCall> = {}): AcerClosedCall {
  return {
    caseId: `${number}C`,
    ticketId: `ACER-${number}C`,
    regionCode: "ASPS01465",
    customerName: `School ${number}`,
    phone: "9000011111",
    altPhone: "",
    address: "",
    pincode: "",
    model: "TravelMate",
    productCategory: "",
    serial: `NX${number}`,
    problem: "No display",
    warrantyStatus: "",
    serviceType: "",
    enteredAt: "2026-12-10T05:00:00+00:00",
    closedAt: "2026-12-21T12:12:00+00:00",
    closedStatus: "Case-closed",
    closedBy: "divya",
    engineer: "Suresh M",
    remarks: "",
    ...overrides,
  };
}

const TWO_REGIONS: AcerClosedCalls = {
  regions: [
    { code: "ASPS01461", closed: 1, cancelled: 0 },
    { code: "ASPS01465", closed: 2, cancelled: 1 },
  ],
  firstClosedOn: "2026-11-20",
  calls: [
    call(1),
    call(2, { closedStatus: "Closed-cancellation", customerName: "Ravi Stores" }),
    call(3),
    call(4, { regionCode: "ASPS01461", customerName: "Chennai Bank" }),
  ],
};
const NOTHING: AcerClosedCalls = {
  regions: TWO_REGIONS.regions.map(({ code }) => ({ code, closed: 0, cancelled: 0 })),
  firstClosedOn: null,
  calls: [],
};

let container: HTMLDivElement;
let root: Root;
/** The period of every request, as "from..to". */
let asked: string[];
let answer: (from: string, to: string) => Reply;

beforeEach(() => {
  (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
  vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout", "Date"] });
  vi.setSystemTime(new Date("2026-12-21T12:30:00Z"));
  sessionStorage.clear();
  asked = [];
  answer = () => ok(TWO_REGIONS);
  vi.stubGlobal(
    "fetch",
    vi.fn(async (input: string, init?: RequestInit) => {
      expect(new Headers(init?.headers).get("authorization")).toBe("Bearer tok");
      expect(init?.method ?? "GET").toBe("GET");
      const url = new URL(input, "http://localhost");
      expect(url.pathname).toBe("/api/v1/acer-closed-calls");
      const from = url.searchParams.get("from") ?? "";
      const to = url.searchParams.get("to") ?? "";
      asked.push(`${from}..${to}`);
      const { status, body } = await answer(from, to);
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
  vi.mocked(XLSX.writeFile).mockClear();
});

const text = (): string => container.textContent ?? "";
/** Lets `ms` pass and the pending answers arrive. */
const pause = (ms = 0) =>
  act(async () => {
    vi.advanceTimersByTime(ms);
    for (let turn = 0; turn < 30; turn += 1) {
      await Promise.resolve();
    }
    await new Promise((resolve) => setImmediate(resolve));
  });

function Page({ showAcer, reloadOn }: { showAcer: boolean; reloadOn: unknown }) {
  const [region, setRegion] = useState<string | null>(null);
  return (
    <ClosedCallsBrandTabs
      token="tok"
      showAcer={showAcer}
      hpCount={1185}
      hpRegions={["ASPS01511", "ASPS01465"]}
      selectedRegion={region}
      setSelectedRegion={setRegion}
      reloadOn={reloadOn}
    >
      <button type="button" onClick={() => setRegion("ASPS01511")}>
        the HP page
      </button>
    </ClosedCallsBrandTabs>
  );
}

async function mount({ showAcer = true, reloadOn = "report 1" } = {}): Promise<void> {
  await act(async () => root.render(<Page showAcer={showAcer} reloadOn={reloadOn} />));
  await pause();
}

function find(selector: string, words: string): HTMLElement {
  const found = Array.from(container.querySelectorAll<HTMLElement>(selector)).find((element) =>
    element.textContent?.includes(words),
  );
  if (!found) {
    throw new Error(`no ${selector} with "${words}" in: ${text()}`);
  }
  return found;
}
async function click(words: string, selector = "button"): Promise<void> {
  await act(async () => find(selector, words).click());
  await pause();
}
async function change(label: string, value: string): Promise<void> {
  const field = container.querySelector<HTMLInputElement | HTMLSelectElement>(
    `[aria-label="${label}"]`,
  );
  await act(async () => {
    const type = field instanceof HTMLSelectElement ? HTMLSelectElement : HTMLInputElement;
    Object.getOwnPropertyDescriptor(type.prototype, "value")?.set?.call(field, value);
    field?.dispatchEvent(
      new Event(field instanceof HTMLSelectElement ? "change" : "input", { bubbles: true }),
    );
  });
}
const tab = (name: string): HTMLElement => find("[role=tab]", name);
const cases = (): string[] =>
  Array.from(container.querySelectorAll("tbody tr td:nth-child(2)")).map((cell) =>
    String(cell.textContent),
  );
const card = (words: string): string => String(find(".ccRegionCard", words).textContent);
const openAcer = async (): Promise<void> => {
  await mount();
  await click("Acer", "[role=tab]");
};

describe("the HP tab", () => {
  it("is the page as it was when the login has no Acer tab, and asks for nothing", async () => {
    await mount({ showAcer: false });
    expect(container.innerHTML).toBe('<button type="button">the HP page</button>');
    expect(asked).toEqual([]);
  });

  it("comes first, with both counts on the tabs", async () => {
    await mount();
    expect(tab("HP").getAttribute("aria-selected")).toBe("true");
    expect(tab("HP").textContent).toBe("HP1,185");
    expect(tab("Acer").textContent).toBe("Acer4");
    expect(text()).toContain("the HP page");
    expect(text()).not.toContain("Acer Closed Calls");
    expect(asked).toEqual(["2026-12-21..2026-12-21"]);
  });

  it("is not disturbed when the Acer calls cannot be loaded", async () => {
    answer = () => ({ status: 503, body: { error: { message: "Please try again" } } });
    await mount();
    expect(text()).toContain("the HP page");
    expect(tab("Acer").textContent).toBe("Acer?");
    expect(text()).not.toContain("Please try again");
  });
});

describe("the Acer tab", () => {
  it("replaces the HP page and is still open after coming back to it", async () => {
    await openAcer();
    expect(text()).toContain("Acer Closed Calls");
    expect(text()).not.toContain("the HP page");
    expect(asked).toHaveLength(1);

    act(() => root.unmount());
    root = createRoot(container);
    await mount();
    expect(text()).toContain("Acer Closed Calls");
    await click("HP", "[role=tab]");
    expect(text()).toContain("the HP page");
  });

  it("counts closed and cancelled apart, per region", async () => {
    await openAcer();
    expect(card("All regions")).toContain("2 / 2 regions3 closed+ 1 cancelled · 4 rows");
    expect(card("SALEM")).toContain("2 closed+ 1 cancelled · 3 rows");
    expect(card("CHENNAI")).toContain("1 closed+ 0 cancelled · 1 rows");
  });

  it("shows who closed each call, when and how", async () => {
    await openAcer();
    const row = String(find("tbody tr", "2C").textContent);
    for (const part of [
      "SALEMASPS01465",
      "Ravi Stores9000011111",
      "TravelMateNX2",
      "21 Dec 2026, 5:42 pmby divya",
      "Closed-cancellation",
      "Suresh M",
      "No display",
    ]) {
      expect(row).toContain(part);
    }
  });

  it("has the regions in the order of the HP tab, on the buttons and the cards", async () => {
    await openAcer();
    const names = (selector: string) =>
      Array.from(container.querySelectorAll(selector)).map((element) =>
        String(element.textContent).match(/All regions|CHENNAI|SALEM/)?.[0],
      );
    expect(names(".ccRegionTabs button")).toEqual(["All regions", "SALEM", "CHENNAI"]);
    expect(names(".ccRegionCard")).toEqual(["All regions", "SALEM", "CHENNAI"]);
  });

  it("shows one region's calls when its card or button is picked", async () => {
    await openAcer();
    await click("CHENNAI", ".ccRegionCard");
    expect(cases()).toEqual(["4C"]);
    expect(find(".ccScope", "Showing").textContent).toBe("Showing Today (21-12-2026) · CHENNAI");
    await click("SALEM", ".ccRegionTabs button");
    expect(cases()).toEqual(["1C", "2C", "3C"]);
    await click("All regions", ".ccRegionTabs button");
    expect(cases()).toHaveLength(4);
    expect(asked).toHaveLength(1);
  });

  it("shows every region when the HP tab has one picked that is not listed here", async () => {
    await mount();
    await click("the HP page");
    await click("Acer", "[role=tab]");
    expect(cases()).toHaveLength(4);
    expect(find(".ccRegionTabs button", "All regions").getAttribute("aria-pressed")).toBe("true");
  });

  it("says so when nothing was closed", async () => {
    answer = () => ok(NOTHING);
    await openAcer();
    expect(text()).toContain("No Acer call has been closed today yet.");
    expect(find("button", "Export Excel")).toHaveProperty("disabled", true);
    await click("All dates");
    expect(text()).toContain("No Acer call was closed in this period.");
  });

  it("offers to try again when loading fails", async () => {
    answer = () => ({ status: 503, body: { error: { message: "This is taking too long" } } });
    await openAcer();
    expect(find("[role=alert]", "").textContent).toContain("This is taking too long");
    answer = () => ok(TWO_REGIONS);
    await click("Try again");
    expect(cases()).toHaveLength(4);
  });
});

describe("the period", () => {
  it("is asked for as it is picked, and no old number stays under the new one", async () => {
    await openAcer();
    let arrive: (reply: { status: number; body: unknown }) => void = () => undefined;
    answer = () => new Promise((resolve) => (arrive = resolve));
    await click("Bill cycle");
    expect(asked.at(-1)).toBe("2026-11-25..2026-12-24");
    expect(text()).toContain("Showing Dec 2026 cycle (25 Nov – 24 Dec)");
    expect(text()).toContain("Loading the closed Acer calls");
    expect(tab("Acer").textContent).toBe("Acer…");
    expect(cases()).toEqual([]);
    // The regions do not depend on the period, so their buttons stay.
    find(".ccRegionTabs button", "SALEM");

    arrive(ok({ ...TWO_REGIONS, calls: [call(9)] }));
    await pause();
    expect(cases()).toEqual(["9C"]);
    await click("All dates");
    expect(asked.at(-1)).toBe("..");
  });

  it("waits until a date has been typed", async () => {
    await openAcer();
    await click("Custom");
    await change("Closed from", "2026-12-01");
    await pause(200);
    await change("Closed from", "2026-12-11");
    await pause(200);
    expect(asked).toHaveLength(1);
    await pause(100);
    expect(asked.slice(1)).toEqual(["2026-12-11..2026-12-21"]);
    expect(text()).toContain("Showing 11-12-2026 → 21-12-2026");
  });

  it("goes back to the bill cycle of the first closing", async () => {
    await openAcer();
    await click("Bill cycle");
    const options = () =>
      Array.from(container.querySelectorAll("option")).map((option) => option.value);
    expect(options()).toEqual(["2026-12", "2026-11"]);
    await change("Bill cycle month", "2026-11");
    await pause();
    expect(asked.at(-1)).toBe("2026-10-25..2026-11-24");
  });

  it("keeps an older cycle that was picked on the HP tab in the list", async () => {
    sessionStorage.setItem("closedCalls.cycleKey", "2026-06");
    sessionStorage.setItem("closedCalls.periodFrom", "2026-05-25");
    sessionStorage.setItem("closedCalls.periodTo", "2026-06-24");
    await openAcer();
    expect(container.querySelector("select")?.value).toBe("2026-06");
    expect(text()).toContain("Showing Jun 2026 cycle");
  });

  it("ignores the answer for a period that was left", async () => {
    const waiting = new Map<string, (reply: { status: number; body: unknown }) => void>();
    answer = (from) => new Promise((resolve) => waiting.set(from, resolve));
    await openAcer();
    await click("All dates");
    waiting.get("")?.(ok({ ...TWO_REGIONS, calls: [call(7)] }));
    await pause();
    waiting.get("2026-12-21")?.(ok(TWO_REGIONS));
    await pause();
    expect(cases()).toEqual(["7C"]);
  });

  it("is loaded again with a new report, with the list left on screen meanwhile", async () => {
    await openAcer();
    let arrive: (reply: { status: number; body: unknown }) => void = () => undefined;
    answer = () => new Promise((resolve) => (arrive = resolve));
    await mount({ reloadOn: "report 2" });
    expect(asked).toHaveLength(2);
    expect(cases()).toHaveLength(4);
    arrive(ok({ ...TWO_REGIONS, calls: [call(8)] }));
    await pause();
    expect(cases()).toEqual(["8C"]);
  });
});

describe("the list", () => {
  const MANY: AcerClosedCalls = {
    regions: [{ code: "ASPS01465", closed: 250, cancelled: 0 }],
    firstClosedOn: "2026-12-01",
    calls: Array.from({ length: 250 }, (_, index) => call(1000 + index)),
  };

  it("shows a hundred calls at a time", async () => {
    answer = () => ok(MANY);
    await openAcer();
    expect(cases()).toHaveLength(100);
    expect(text()).toContain("Page 1 of 3");
    await click("Next");
    await click("Next");
    expect(cases()).toHaveLength(50);
    expect(find("tbody tr", "1249C").textContent).toMatch(/^250/);
    expect(find("button", "Next")).toHaveProperty("disabled", true);
  });

  it("is searched without changing the counts, from its first page", async () => {
    answer = () => ok(MANY);
    await openAcer();
    await click("Next");
    await change("Search closed Acer calls", "school nx10");
    expect(cases()).toHaveLength(100);
    expect(cases()[0]).toBe("1000C");
    expect(text()).toContain("100 matching of 250 in period");
    expect(card("All regions")).toContain("250 closed");
    await change("Search closed Acer calls", "nobody");
    expect(text()).toContain("No closed Acer call matches “nobody”.");
  });

  it("says when the period has more calls than were sent", async () => {
    answer = () =>
      ok({ ...MANY, regions: [{ code: "ASPS01465", closed: 7200, cancelled: 0 }] });
    await openAcer();
    expect(text()).toContain("The list has the last 250 of these 7,200 calls.");
    expect(tab("Acer").textContent).toBe("Acer7,200");
  });
});

describe("the Excel file", () => {
  it("holds the listed calls and says what it covers", async () => {
    await openAcer();
    await click("SALEM", ".ccRegionTabs button");
    await change("Search closed Acer calls", "ravi");
    await click("Export Excel");
    const [book, name] = vi.mocked(XLSX.writeFile).mock.calls[0] ?? [];
    expect(name).toBe("Acer_Closed_Calls_ASPS01465_2026-12-21_filtered.xlsx");
    expect(book?.SheetNames).toEqual(["Scope", "Acer Closed Calls"]);
    const sheet = book?.Sheets["Acer Closed Calls"];
    expect(sheet && XLSX.utils.sheet_to_json(sheet)).toEqual([
      expect.objectContaining({ "Case ID": "2C", "Closing Status": "Closed-cancellation" }),
    ]);
  });
});

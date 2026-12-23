// @vitest-environment jsdom
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type {
  WiproCall,
  WiproCallDetails,
  WiproCallRow,
  WiproMessage,
  WiproReader,
} from "../../lib/wiproCallsApiClient";
import type { WiproCallsState } from "./useWiproCalls";
import { WiproCallsView } from "./WiproCallsView";

/** The Wipro tab's list and a call opened from it, mounted, with the list given and only the call's load faked. */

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

const CALL: WiproCall = {
  id: "c-7",
  ticketId: "WB-2026-0047",
  group: "Wipro-Bank Project",
  raisedAt: "2026-12-22T05:10:00.000Z",
  raisedBy: "Ravi Kumar",
  problem: "UPS beeping",
  customer: "Sample Bank, Anna Nagar",
  phone: "9876500047",
  address: "12 2nd Avenue, Anna Nagar, Chennai",
  engineer: "Ravi Kumar",
  status: "Engineer visited",
  remarks: "",
  closedAt: null,
  closedBy: "",
};

const MESSAGE: WiproMessage = {
  id: "m-9",
  group: "Wipro-Bank Project",
  sender: "Ravi Kumar",
  kind: "chat",
  text: "Ticket: WB-2026-0047\nProblem: UPS beeping",
  sentAt: "2026-12-22T06:00:00.000Z",
  isDeleted: false,
};

/**
 * Somebody worked on the call, so it is kept when no message names it any more. The list then
 * gives no last message for it, although the type says there always is one.
 */
const NO_MESSAGES: WiproCallRow = { ...CALL, messageCount: 0, lastMessage: null as unknown as WiproMessage };

const DETAILS: WiproCallDetails = {
  ...CALL,
  details: [{ label: "Problem", value: "UPS beeping" }],
  messages: [],
};

let container: HTMLDivElement;
let root: Root;
/** What was asked for: "GET /c-7". */
let asked: string[];

beforeEach(() => {
  (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
  vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout", "Date"] });
  vi.setSystemTime(new Date("2026-12-22T07:00:00Z"));
  asked = [];
  vi.stubGlobal(
    "fetch",
    vi.fn(async (input: string, init?: RequestInit) => {
      expect(new Headers(init?.headers).get("authorization")).toBe("Bearer tok");
      const { pathname } = new URL(input, "http://localhost");
      asked.push(`${init?.method ?? "GET"} ${pathname.replace("/api/v1/wipro-calls", "")}`);
      return Response.json({ data: DETAILS });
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

/** Lets the pending answers arrive. */
const pause = () =>
  act(async () => {
    for (let turn = 0; turn < 30; turn += 1) {
      await Promise.resolve();
    }
    await new Promise((resolve) => setImmediate(resolve));
  });

/** The calls as useWiproCalls gives them, with `calls` in the list. */
function loaded(calls: WiproCallRow[]): WiproCallsState {
  const counts = { open: calls.length, closed: 0 };
  return {
    counts,
    list: { counts, reader: LINKED, calls, messages: [], page: 1, pages: 1 },
    loadedAt: "2026-12-22T07:00:00.000Z",
    error: null,
    isLoading: false,
    reload: () => undefined,
  };
}

async function show(calls: WiproCallRow[]): Promise<void> {
  await act(async () =>
    root.render(
      <WiproCallsView
        token="tok"
        calls={loaded(calls)}
        query={{ view: "open", search: "", page: 1 }}
        setQuery={() => undefined}
        engineers={[]}
        statusGroups={[]}
      />,
    ),
  );
  await pause();
}

const text = (): string => container.textContent ?? "";

async function click(words: string): Promise<void> {
  const button = Array.from(container.querySelectorAll("button")).find((element) =>
    element.textContent?.includes(words),
  );
  if (!button) {
    throw new Error(`no button with "${words}" in: ${text()}`);
  }
  await act(async () => button.click());
  await pause();
}

describe("a call that no message names any more", () => {
  it("is listed with no latest message, and opens", async () => {
    await show([NO_MESSAGES]);
    const row = container.querySelector("tbody tr")?.textContent ?? "";
    expect(row).toContain("WB-2026-0047");
    expect(row).toContain("Engineer visited");

    await click("WB-2026-0047");
    expect(asked).toEqual(["GET /c-7"]);
    expect(text()).toContain("WB-2026-0047 · UPS beeping");
    expect(text()).toContain("Messages (0)");
    expect(text()).toContain("No message names this ticket now.");
  });

  it("is loaded again once a message names it again", async () => {
    await show([NO_MESSAGES]);
    await click("WB-2026-0047");
    // The list read again, with nothing new: the call is not loaded again.
    await show([NO_MESSAGES]);
    expect(asked).toEqual(["GET /c-7"]);

    await show([{ ...NO_MESSAGES, messageCount: 1, lastMessage: MESSAGE }]);
    expect(asked).toEqual(["GET /c-7", "GET /c-7"]);
  });
});

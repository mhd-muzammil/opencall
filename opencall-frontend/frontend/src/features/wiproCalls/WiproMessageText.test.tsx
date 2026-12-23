// @vitest-environment jsdom
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { rowsOfCall, WiproMessageText } from "./WiproMessageText";

const T = "\t";
const row = (...cells: string[]) => cells.join(T);

// A sheet of tickets in the shape posted into Wipro-Bank Project on 23 Dec 2026 (values made up).
const first = row("261691700000001", "WO0000003200001", "New installation", "10", "New installation", "Laptop", "ASUS", "W7NXRU000000001", "Karthik", "9876500031", "No 6 Lake View Street, Chennai 600100", "600100");
const second = row("196221100000002", "INC000003100002", "CSD Oncall", "7", "OS Migration along with data backup", "Desktop", "HP", "1N1000000X", "Meena S", "9876500032", "3/6 Main Road, Chennai 600089", "600089");
const third = row("196221100000003", "WO0000003200003", "New installation", "6", "New installation", "DeskTop", "LENOVO", "PG0000N7", "Ravi", "9876500033", "No 16 High Road, Chennai 600077", "600077");
const sheet = [first, second, third].join("\n\n");

describe("the rows of a sheet that are about a call", () => {
  it("are the row with its number as a cell of its own", () => {
    expect(rowsOfCall(sheet, "INC000003100002")).toEqual({ rows: [second], total: 3 });
    expect(rowsOfCall(sheet, "wo0000003200003")).toEqual({ rows: [third], total: 3 });
  });

  it("are found when the TABs became spaces, and for a branch's code first in its row", () => {
    const spaced = [first, second].map((line) => line.split(T).join("   ")).join("\n");
    expect(rowsOfCall(spaced, "WO0000003200001")?.rows).toEqual([first.split(T).join("   ")]);
    const branches = [
      row("1896", "Neelangarai", "CHENNAI", "Chennai South", "Bank", "12", "PAV Pending"),
      row("1912", "Thiruvanmiyur", "CHENNAI", "Chennai South", "Bank", "15", "PAV Pending"),
    ].join("\n");
    expect(rowsOfCall(branches, "1912")).toEqual({ rows: [branches.split("\n")[1]], total: 2 });
  });

  it.each([
    ["a form, a label and a value a line", `Ticket Id :${T}INC-2026-1214-0557\nProblem Desc :${T}Laptop is not charging\nRequest ID :${T}INC-2026-1214-0557`, "INC-2026-1214-0557"],
    ["a list of two columns", `Branch code${T}Branch name\n5300${T}Gummidipoondi\n7496${T}Minjur TP`, "5300"],
    ["one row alone", second, "INC000003100002"],
    ["a reply that names the call", "INC000003100002 done", "INC000003100002"],
    ["a sheet that has no row of the call", sheet, "INC000003100009"],
    ["a sheet where the number is only inside a cell", `${sheet}\n${row("a", "b", "c", "see INC000003100009 too")}`, "INC000003100009"],
  ])("are none in %s: the whole of it is shown", (_name, text, ticketId) => {
    expect(rowsOfCall(text, ticketId)).toBeNull();
  });
});

let container: HTMLDivElement;
let root: Root;

beforeEach(() => {
  (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
  container = document.createElement("div");
  document.body.append(container);
  root = createRoot(container);
});

afterEach(() => {
  act(() => root.unmount());
  container.remove();
});

const shown = (): string => container.querySelector("p")?.textContent ?? "";
const button = (): HTMLButtonElement | null => container.querySelector("button");

describe("a message on a call's page", () => {
  it("is the call's own row of a sheet, and the whole message when asked", () => {
    act(() => root.render(<WiproMessageText text={sheet} ticketId="INC000003100002" />));
    expect(shown()).toBe(second);
    expect(button()?.textContent).toBe("Show the whole message (3 rows)");
    expect(button()?.getAttribute("aria-expanded")).toBe("false");

    act(() => button()!.click());
    expect(shown()).toBe(sheet);
    expect(button()?.textContent).toBe("Show only this call's row");
    expect(button()?.getAttribute("aria-expanded")).toBe("true");

    act(() => button()!.click());
    expect(shown()).toBe(second);
  });

  it("is whole, with no button, when it is not a sheet", () => {
    act(() => root.render(<WiproMessageText text={"Engineer reached\nthe site"} ticketId="WB-2026-0042" />));
    expect(shown()).toBe("Engineer reached\nthe site");
    expect(button()).toBeNull();
  });

  it("is a dash when it has no words", () => {
    act(() => root.render(<WiproMessageText text="" ticketId="WB-2026-0042" />));
    expect(shown()).toBe("—");
  });
});

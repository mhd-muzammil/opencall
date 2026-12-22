import { describe, expect, it } from "vitest";
import { kindName, phoneText, shortText } from "./wiproCalls";

describe("phoneText", () => {
  it("writes an Indian number as it is said", () => {
    expect(phoneText("919876543210")).toBe("+91 98765 43210");
  });
  it("gives others only their +", () => {
    expect(phoneText("4915123456789")).toBe("+4915123456789");
    expect(phoneText("9198765")).toBe("+9198765");
  });
  it("is empty without a number", () => {
    expect(phoneText("")).toBe("");
  });
});

describe("kindName", () => {
  it("names what is not text", () => {
    expect(kindName("image")).toBe("Photo");
    expect(kindName("ptt")).toBe("Voice message");
    expect(kindName("ciphertext")).toBe("Waiting for this message");
  });
  it("is empty for text", () => {
    expect(kindName("chat")).toBe("");
    expect(kindName("hsm")).toBe("");
    expect(kindName("something new")).toBe("");
  });
});

describe("shortText", () => {
  it("puts it on one line", () => {
    expect(shortText("  Engineer reached\n\nthe   site ")).toBe("Engineer reached the site");
  });
  it("cuts it at the length given", () => {
    expect(shortText("abcdefghij", 6)).toBe("abcde…");
    expect(shortText("abcdef", 6)).toBe("abcdef");
  });
});

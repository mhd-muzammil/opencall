import { describe, expect, it } from "vitest";
import { categoryName, deviceName, fullAddressOf, phoneOf, placeOf } from "./renderwaysTickets";

describe("the address", () => {
  it("is shown when the customer gave one", () => {
    const address = { line1: "12 Main Road", landmark: "Near bus stand", city: "Salem", state: "Tamil Nadu", pincode: "636001" };
    expect(placeOf(address)).toBe("Salem 636001");
    expect(fullAddressOf(address)).toBe("12 Main Road, Near bus stand, Salem, Tamil Nadu, 636001");
    expect(placeOf({ line1: "12 Main Road", city: "Salem", pincode: "" })).toBe("Salem");
  });

  it("is not the Chennai that Renderways fills in by itself", () => {
    const filledIn = { line1: "", landmark: "", city: "Chennai", state: "Tamil Nadu", pincode: "" };
    expect(placeOf(filledIn)).toBe("");
    expect(fullAddressOf(filledIn)).toBe("");
    expect(fullAddressOf(null)).toBe("");
  });
});

it("writes a category as words, and letters that stand for words as letters", () => {
  expect(categoryName("chip-level-service")).toBe("Chip level service");
  expect(categoryName("cctv-installation")).toBe("CCTV installation");
  expect(categoryName("amc")).toBe("AMC");
});

it("names the brand once", () => {
  expect(deviceName({ brand: "HP", model: "Pavilion 15" })).toBe("HP Pavilion 15");
  expect(deviceName({ brand: "HP", model: "hp Pavilion 15" })).toBe("hp Pavilion 15");
  expect(deviceName({ brand: "HP", model: "" })).toBe("HP");
  expect(deviceName({ brand: "", model: "Pavilion 15" })).toBe("Pavilion 15");
  expect(deviceName({ brand: "", model: "" })).toBe("");
});

it("leaves out what stands in for the phone number of a deleted account", () => {
  expect(phoneOf("+91 98765 43210")).toBe("+91 98765 43210");
  expect(phoneOf("deleted-65f000000000000000000001")).toBe("");
  expect(phoneOf(null)).toBe("");
});

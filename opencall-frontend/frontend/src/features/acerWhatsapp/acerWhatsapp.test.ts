import { describe, expect, it } from "vitest";
import type { AcerWhatsappCase, AcerWhatsappOverview } from "../../lib/acerWhatsappApiClient";
import {
  addLabel,
  blockingProblems,
  callInput,
  caseKind,
  caseTag,
  draftOf,
  readerLine,
  regionName,
  savedSummary,
  waitingCount,
} from "./acerWhatsapp";

const NOW = new Date("2026-12-22T15:00:00Z");

function found(overrides: Partial<AcerWhatsappCase> = {}): AcerWhatsappCase {
  return {
    caseId: "1931804C",
    group: "Renderways- Acer",
    sender: "Ravi",
    sentAt: "2026-12-22T14:40:00Z",
    reason: "No branch could be picked from its address or pincode.",
    regionCode: "",
    regionReason: "",
    fields: {
      caseId: "1931804C",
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
      sourceLine: "1931804C\tGHSS PERUMBAKKAM\t…",
      warnings: [],
    },
    existing: null,
    ...overrides,
  };
}

const READER = (readAt: string, isFound = true): AcerWhatsappOverview["reader"] => ({
  groups: [{ name: "Renderways- Acer", isFound }],
  readAt,
});

describe("what a case to check is", () => {
  it("a new case is added", () => {
    expect(caseKind(null)).toBe("new");
    expect(caseTag("new")).toBe("New case");
    expect(addLabel("new")).toBe("Add");
  });

  it("a closed call is reopened", () => {
    const kind = caseKind({ createdAt: "2026-12-01T05:00:00Z", closedAt: "2026-12-10T05:00:00Z", deletedAt: null });
    expect(kind).toBe("closed");
    expect(caseTag(kind)).toBe("Closed in OpenCall");
    expect(addLabel(kind)).toBe("Reopen");
  });

  it("a deleted call is added back, even when it was closed first", () => {
    const kind = caseKind({
      createdAt: "2026-12-01T05:00:00Z",
      closedAt: "2026-12-10T05:00:00Z",
      deletedAt: "2026-12-11T05:00:00Z",
    });
    expect(kind).toBe("deleted");
    expect(caseTag(kind)).toBe("Deleted in OpenCall");
    expect(addLabel(kind)).toBe("Add back");
  });
});

describe("how the reading of the group is doing", () => {
  it("not read yet", () => {
    const line = readerLine(null, NOW);
    expect(line.tone).toBe("warn");
    expect(line.text).toContain("“Renderways- Acer” has not been read yet");
  });

  it("read a minute ago", () => {
    const line = readerLine(READER("2026-12-22T14:59:00Z"), NOW);
    expect(line).toEqual({ tone: "good", text: "Reading “Renderways- Acer”. Last read 22 Dec 2026, 8:29 pm." });
  });

  it("the linked number is not in the group", () => {
    const line = readerLine(READER("2026-12-22T14:59:00Z", false), NOW);
    expect(line.tone).toBe("bad");
    expect(line.text).toContain("not in “Renderways- Acer”");
  });

  it("not read for more than 15 minutes: the reader has stopped", () => {
    const line = readerLine(READER("2026-12-22T14:40:00Z"), NOW);
    expect(line.tone).toBe("bad");
    expect(line.text).toBe(
      "“Renderways- Acer” was last read 22 Dec 2026, 8:10 pm. New cases do not come in until the WhatsApp reader reads again: the Wipro tab shows how it is doing.",
    );
    expect(readerLine(READER("2026-12-22T14:45:00Z"), NOW).tone).toBe("good");
  });
});

describe("adding a case", () => {
  it("starts from what was read, with the suggested branch", () => {
    const draft = draftOf(found({ regionCode: "ASPS01461" }));
    expect(draft.caseId).toBe("1931804C");
    expect(draft.customerName).toBe("GHSS PERUMBAKKAM");
    expect(draft.regionCode).toBe("ASPS01461");
    expect(draft.sourceLine).toBe("1931804C\tGHSS PERUMBAKKAM\t…");
    expect(draft).not.toHaveProperty("warnings");
  });

  it("a field missing from what was kept is empty, not an error", () => {
    const { model: _model, ...fields } = found().fields;
    const draft = draftOf(found({ fields: fields as AcerWhatsappCase["fields"] }));
    expect(draft.model).toBe("");
    expect(blockingProblems({ ...draft, regionCode: "ASPS01461" })).toEqual([]);
  });

  it("needs a case id, a customer and a branch", () => {
    const draft = draftOf(found());
    expect(blockingProblems(draft)).toEqual(["Pick the branch."]);
    expect(blockingProblems({ ...draft, caseId: " ", customerName: "", regionCode: "ASPS01461" })).toEqual([
      "Case ID is missing.",
      "Customer Name is missing.",
    ]);
    expect(blockingProblems({ ...draft, caseId: "19318 04C", regionCode: "ASPS01461" })).toEqual([
      "Case ID may only hold letters, digits, -, _ and /.",
    ]);
  });

  it("sends the 13 fields, the branch and the line, as + Add Acer calls does", () => {
    const input = callInput({ ...draftOf(found()), caseId: " 1931804C ", regionCode: "ASPS01461" });
    expect(Object.keys(input).sort()).toEqual(
      [
        "altContact",
        "callStatus",
        "caseId",
        "customerName",
        "fullAddress",
        "issueDescription",
        "model",
        "pincode",
        "primaryContact",
        "productCategory",
        "regionCode",
        "serialNumber",
        "serviceType",
        "sourceLine",
        "warrantyStatus",
      ].sort(),
    );
    expect(input.caseId).toBe("1931804C");
    expect(input.regionCode).toBe("ASPS01461");
  });

  it("says what the save did", () => {
    const call = {} as never;
    expect(savedSummary("1931804C", { created: [call], reopened: [], skippedExisting: [] })).toBe("Acer case 1931804C added");
    expect(savedSummary("1931804C", { created: [], reopened: [call], skippedExisting: [] })).toBe(
      "Acer case 1931804C reopened",
    );
    expect(savedSummary("1931804C", { created: [], reopened: [], skippedExisting: ["1931804C"] })).toBe(
      "Acer case 1931804C is already open",
    );
  });
});

describe("the rest", () => {
  const regions = [
    { code: "ASPS01461", name: "Chennai" },
    { code: "ASPS01463", name: "Vellore" },
  ];

  it("names a branch", () => {
    expect(regionName(regions, "ASPS01463")).toBe("Vellore");
    expect(regionName(regions, "ASPS09999")).toBe("ASPS09999");
    expect(regionName(regions, "")).toBe("No branch");
  });

  it("counts the cases waiting, none before the server is ready", () => {
    const overview: AcerWhatsappOverview = {
      isReady: true,
      toCheck: [found(), found({ caseId: "1963885C" })],
      addedToday: [],
      reader: null,
      regions,
    };
    expect(waitingCount(overview)).toBe(2);
    expect(waitingCount({ ...overview, isReady: false })).toBe(0);
    expect(waitingCount(null)).toBe(0);
  });
});

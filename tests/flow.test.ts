import { describe, expect, it } from "vitest";
import { briefingSpeech, confirmationLine } from "../src/copy";
import { buildDemo } from "../src/demo";
import { fromParse, interpret } from "../src/interpret";
import { parseUtterance } from "../src/parser/parse";
import { shopStats } from "../src/stats";
import { EMPTY_SNAPSHOT, type Snapshot } from "../src/types";

const NOW = Date.parse("2026-11-27T10:00:00+05:30");

describe("confirmation stays one sentence", () => {
  it("names the customer and the amount, and asks", () => {
    const result = interpret("Ramesh ko saadhe char sau ka udhaar likh do", EMPTY_SNAPSHOT);
    expect(result.type).toBe("confirm");
    if (result.type !== "confirm" || result.draft.kind !== "udhaar") throw new Error("expected udhaar draft");
    expect(result.draft.isNew).toBe(true);
    expect(result.draft.amount).toBe(450);
    const line = confirmationLine(result.draft, "hi-IN");
    expect(line.match(/\?/g)).toHaveLength(1);
    expect(line.includes(".")).toBe(false);
    expect(line).toContain("450");
    expect(line).toContain("Ramesh");
  });
});

describe("error states from the spec", () => {
  const demo = (): Snapshot => buildDemo(NOW);

  it("asks which Ramesh when the name matches two people", () => {
    const snap = demo();
    snap.customers = snap.customers.filter((customer) => customer.id !== "c-ramesh");
    snap.customers.push(
      { id: "c-r2", name: "Ramesh Gupta", createdAt: 1 },
      { id: "c-r3", name: "Ramesh Yadav", createdAt: 2 },
    );
    const result = interpret("Ramesh ko sau rupaye udhaar", snap);
    expect(result.type).toBe("pick-customer");
    if (result.type === "pick-customer") expect(result.options).toHaveLength(2);
  });

  it("matches an existing customer instead of creating one", () => {
    const result = interpret("Ramesh ko 500 rupaye udhaar", demo());
    expect(result.type).toBe("confirm");
    if (result.type !== "confirm" || result.draft.kind !== "udhaar") throw new Error("draft");
    expect(result.draft.isNew).toBe(false);
    expect(result.draft.customerId).toBe("c-ramesh");
  });

  it("does not save when the amount is missing", () => {
    const result = interpret("Ramesh ko udhaar", demo());
    expect(result.type).toBe("need");
  });

  it("prepares an undo of the latest entry", () => {
    const result = interpret("undo", demo());
    expect(result.type).toBe("confirm");
    if (result.type !== "confirm") throw new Error("draft");
    expect(result.draft.kind).toBe("undo");
  });

  it("corrects Ramesh to 400", () => {
    const result = interpret("Ramesh ka udhaar char sau kar do", demo());
    expect(result.type).toBe("confirm");
    if (result.type !== "confirm" || result.draft.kind !== "correct") throw new Error("correct");
    expect(result.draft.to).toBe(400);
    expect(result.draft.customerName).toBe("Ramesh");
  });
});

describe("demo shop briefing", () => {
  const snap = buildDemo(NOW);

  it("totals dues, yesterday and the week's top seller", () => {
    const stats = shopStats(snap, NOW);
    expect(stats.totalDue).toBe(6250);
    expect(stats.debtors[0]).toMatchObject({ name: "Ramesh", balance: 4000 });
    expect(stats.yesterdayUdhaar).toBe(4900);
    expect(stats.yesterdayPayment).toBe(400);
    expect(stats.todayUdhaar).toBe(250);
    expect(stats.top).toMatchObject({ name: "Maggi", qty: 18, unit: "packet" });
    expect(stats.low.map((item) => item.name).sort()).toEqual(["Atta", "Parle-G", "Surf"]);
  });

  it("reads the morning briefing with those figures", () => {
    const speech = briefingSpeech(snap, "hi-IN", NOW);
    expect(speech).toContain("Lakshmi Kirana");
    expect(speech).toContain("6,250");
    expect(speech).toContain("Maggi");
    expect(speech).toContain("Ramesh");
    expect(speech).toContain("4,900");
  });
});

describe("low confidence stays unsaved", () => {
  it("rejects noise", () => {
    expect(fromParse(parseUtterance("asdf qwerty"), EMPTY_SNAPSHOT).type).toBe("low_confidence");
  });
});

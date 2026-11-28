import { describe, expect, it } from "vitest";
import { SPEC_EXAMPLES } from "../src/parser/examples";
import { amountsIn } from "../src/parser/numbers";
import { parseUtterance } from "../src/parser/parse";
import { normalize } from "../src/parser/normalize";

describe("informal amounts", () => {
  const cases: [string, number][] = [
    ["saadhe char sau", 450],
    ["do hazaar", 2000],
    ["char sau pachaas", 450],
    ["dedh sau", 150],
    ["dhai sau", 250],
    ["paune char sau", 375],
    ["savva do sau", 225],
    ["ek hazaar do sau pachaas", 1250],
    ["साढ़े चार सौ", 450],
    ["दो हजार", 2000],
    ["चार सौ पचास", 450],
    ["চারশো", 400],
    ["সাড়ে চারশো", 450],
    ["দুই হাজার", 2000],
  ];

  it.each(cases)("%s → %s", (text, value) => {
    expect(amountsIn(text), normalize(text)).toEqual([value]);
  });
});

describe("spec examples", () => {
  it("covers a full command list", () => {
    expect(SPEC_EXAMPLES.length).toBeGreaterThanOrEqual(45);
  });

  it.each(SPEC_EXAMPLES.map((ex) => [ex.text || "(empty)", ex] as const))("%s", (_label, ex) => {
    const result = parseUtterance(ex.text);
    expect(result.intent, result.normalized).toBe(ex.intent);
    if (ex.amount !== undefined) expect(result.amount, result.normalized).toBe(ex.amount);
    if (ex.name) expect(result.name?.toLowerCase(), result.normalized).toBe(ex.name.toLowerCase());
    if (ex.note) expect(result.note?.toLowerCase(), result.normalized).toBe(ex.note.toLowerCase());
    if (ex.item) expect(result.item?.toLowerCase(), result.normalized).toBe(ex.item.toLowerCase());
    if (ex.qty !== undefined) expect(result.qty, result.normalized).toBe(ex.qty);
    if (ex.unit) expect(result.unit, result.normalized).toBe(ex.unit);
    if (ex.direction) expect(result.direction, result.normalized).toBe(ex.direction);
    if (ex.missing) expect([...result.missing].sort(), result.normalized).toEqual([...ex.missing].sort());
  });
});

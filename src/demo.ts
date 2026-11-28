import type { Snapshot } from "./types";
import { kolkataShift } from "./time";

/** A full dukaan, dated from `now`, so the morning briefing and top-seller look alive. */
export function buildDemo(now = Date.now()): Snapshot {
  // Never date a demo row in the future (e.g. "today 12:00" when the demo is loaded at 10 AM),
  // so the shopkeeper's own new entry is always the latest one and "undo" removes it.
  const at = (day: number, hour: number, minute = 0) => Math.min(kolkataShift(now, day, hour, minute), now - 5 * 60_000);
  return {
    shopName: "Lakshmi Kirana",
    lang: "hi-IN",
    customers: [
      { id: "c-ramesh", name: "Ramesh", createdAt: at(-10, 9) },
      { id: "c-sharma", name: "Sharma ji", createdAt: at(-10, 9) },
      { id: "c-priya", name: "Priya", createdAt: at(-8, 9) },
      { id: "c-fatima", name: "Fatima", createdAt: at(-6, 9) },
      { id: "c-bablu", name: "Bablu", createdAt: at(-4, 9) },
    ],
    entries: [
      entry("e1", "c-ramesh", "udhaar", 2000, at(-3, 9), "chawal"),
      entry("e2", "c-ramesh", "payment", 500, at(-2, 11)),
      entry("e3", "c-ramesh", "udhaar", 2500, at(-1, 18), "kirana"),
      entry("e4", "c-sharma", "udhaar", 1200, at(-1, 10)),
      entry("e5", "c-priya", "udhaar", 800, at(-1, 12), "atta"),
      entry("e6", "c-fatima", "udhaar", 400, at(-1, 16)),
      entry("e7", "c-fatima", "payment", 400, at(-1, 19)),
      entry("e8", "c-bablu", "udhaar", 250, at(0, 8, 30), "chai patti"),
    ],
    items: [
      item("i-maggi", "Maggi", "packet", 24, 6, at(-12, 8)),
      item("i-parle", "Parle-G", "packet", 4, 8, at(-12, 8), { carton: 24 }),
      item("i-atta", "Atta", "kilo", 3, 5, at(-12, 8)),
      item("i-doodh", "Amul Doodh", "packet", 10, 4, at(-12, 8)),
      item("i-surf", "Surf", "packet", 1, 3, at(-12, 8)),
    ],
    moves: [
      move("m1", "i-maggi", "out", 10, "packet", at(0, 9)),
      move("m2", "i-maggi", "out", 8, "packet", at(0, 11)),
      move("m3", "i-parle", "out", 3, "packet", at(0, 10)),
      move("m4", "i-atta", "out", 1, "kilo", at(0, 12)),
      move("m5", "i-maggi", "in", 24, "packet", at(-2, 8)),
    ],
  };
}

function entry(
  id: string,
  customerId: string,
  kind: "udhaar" | "payment",
  amount: number,
  createdAt: number,
  note?: string,
) {
  return { id, customerId, kind, amount, note, transcript: "demo", createdAt, undone: false };
}

function item(id: string, name: string, unit: string, qty: number, lowAt: number, createdAt: number, perUnit?: Record<string, number>) {
  return { id, name, unit, qty, lowAt, createdAt, ...(perUnit ? { perUnit } : {}) };
}

function move(
  id: string,
  itemId: string,
  direction: "in" | "out",
  qty: number,
  unit: string,
  createdAt: number,
) {
  return { id, itemId, direction, qty, unit, transcript: "demo", createdAt, undone: false };
}

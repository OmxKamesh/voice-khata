import { describe, expect, it } from "vitest";
import { buildDemo } from "../src/demo";

describe("demo shop timestamps", () => {
  it("never dates a row in the future, even when loaded just after midnight", () => {
    const now = Date.parse("2026-11-29T00:40:00+05:30");
    const d = buildDemo(now);
    const times = [...d.customers.map((c) => c.createdAt), ...d.entries.map((e) => e.createdAt), ...d.items.map((i) => i.createdAt), ...d.moves.map((m) => m.createdAt)];
    for (const t of times) expect(t).toBeLessThan(now);
  });
});

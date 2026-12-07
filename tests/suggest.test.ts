import { describe, expect, it } from "vitest";
import { buildDemo } from "../src/demo";
import { formatNum } from "../src/money";
import { shopStats } from "../src/stats";
import { nextSuggestion, suggestions } from "../src/suggest";
import { EMPTY_SNAPSHOT } from "../src/types";

const NOW = Date.parse("2026-11-27T10:00:00+05:30");

describe("proactive suggestions", () => {
  it("leads with the biggest udhaar, in the shopkeeper's words", () => {
    const snap = buildDemo(NOW);
    const top = shopStats(snap, NOW).debtors[0];
    const line = nextSuggestion(snap, "hi-IN", NOW);
    expect(line.kind).toBe("remind");
    expect(line.name).toBe("Ramesh");
    expect(line.say).toContain(`Ramesh ji ka ${formatNum(top.balance)} baaki hai`);
    expect(line.say).toContain(`${top.daysSincePaid} din se`);
    expect(line.say).toContain("reminder bhej doon?");
    expect(nextSuggestion(snap, "en-IN", NOW).say).toContain("Shall I send a reminder?");
    expect(nextSuggestion(snap, "bn-IN", NOW).say).toContain("reminder pathabo?");
  });

  it("asks for a first entry when the khata is empty, and can lead with stock", () => {
    const empty = nextSuggestion(EMPTY_SNAPSHOT, "hi-IN", NOW);
    expect(empty.kind).toBe("first");
    expect(empty.say).toContain("Pehli entry boliye");
    const stockFirst = suggestions(buildDemo(NOW), "hi-IN", NOW, "stock");
    expect(stockFirst[0].kind).toBe("reorder");
    expect(stockFirst[0].say).toContain("kam hai");
  });
});

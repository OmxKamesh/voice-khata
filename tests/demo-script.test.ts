import { describe, expect, it } from "vitest";
import { DEMO_STEPS, DEMO_UTTERANCE, demoBudgetMs } from "../src/demoScript";
import { buildDemo } from "../src/demo";
import { interpret } from "../src/interpret";

const NOW = Date.parse("2026-11-27T10:00:00+05:30");

describe("60 second demo script", () => {
  it("stays inside a minute and confirms a real udhaar before the auto yes", () => {
    expect(demoBudgetMs()).toBeLessThanOrEqual(60_000);
    expect(demoBudgetMs()).toBeGreaterThan(30_000);
    const heardAt = DEMO_STEPS.findIndex((step) => step.type === "heard");
    const yesAt = DEMO_STEPS.findIndex((step) => step.type === "auto-yes");
    expect(heardAt).toBeGreaterThan(0);
    expect(yesAt).toBe(heardAt + 1);
    const heard = DEMO_STEPS[heardAt];
    expect(heard.type === "heard" ? heard.text : "").toBe(DEMO_UTTERANCE);

    const result = interpret(DEMO_UTTERANCE, buildDemo(NOW));
    expect(result.type).toBe("confirm");
    if (result.type === "confirm") {
      expect(result.draft.kind).toBe("udhaar");
      if (result.draft.kind === "udhaar") {
        expect(result.draft.customerName).toBe("Ramesh");
        expect(result.draft.amount).toBe(500);
        expect(result.draft.isNew).toBe(false);
      }
    }
  });
});

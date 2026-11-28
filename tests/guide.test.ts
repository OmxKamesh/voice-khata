import { describe, expect, it } from "vitest";
import { briefingSpeech } from "../src/copy";
import { buildDemo } from "../src/demo";
import { guideProblems, guideIntro, guideQuestion, guideMore, nextStepLine, GUIDE_EXAMPLES } from "../src/guide";
import { EMPTY_SNAPSHOT } from "../src/types";

const NOW = Date.parse("2026-11-27T10:00:00+05:30");
const demo = () => buildDemo(NOW);

describe("guide-first", () => {
  it("explains what it can do and asks the question in simple Hinglish", () => {
    expect(guideIntro("hi-IN")).toContain("udhaar");
    expect(guideIntro("hi-IN")).toContain("subah ka hisaab");
    expect(guideQuestion("hi-IN")).toBe("Aapki sabse badi problem kya hai?");
    expect(guideMore("hi-IN")).toBe("Koi aur problem hai?");
    expect(GUIDE_EXAMPLES.map((e) => e.id)).toEqual(["udhaar", "payment", "stock", "ask", "briefing"]);
  });

  it("states the main problem from the demo shop data, then the next step", () => {
    const problems = guideProblems(demo(), "hi-IN", NOW);
    expect(problems.map((p) => p.kind)).toEqual(["debt", "low", "slow"]);
    expect(problems[0].name).toBe("Ramesh");
    expect(problems[0].problem).toMatch(/^Ramesh ka 4,000 rupaye .*baaki hai\.$/);
    expect(problems[0].next).toBe("Reminder bhejein?");
    expect(problems[1].problem).toContain("kam hai");
    expect(problems[1].next).toBe("Aaj order karo.");
    expect(problems[2].problem).toContain("Amul Doodh");
  });

  it("works in English too", () => {
    const [first] = guideProblems(demo(), "en-IN", NOW);
    expect(first.problem).toContain("Ramesh owes 4,000 rupees");
    expect(first.next).toBe("Shall I send a reminder?");
  });

  it("with an empty shop it asks for the first entry instead of inventing a problem", () => {
    const problems = guideProblems(EMPTY_SNAPSHOT, "hi-IN", NOW);
    expect(problems).toHaveLength(1);
    expect(problems[0].kind).toBe("empty");
    expect(problems[0].next).toContain("Pehli entry boliye");
    expect(nextStepLine(EMPTY_SNAPSHOT, "hi-IN", NOW)).toBe("");
  });

  it("the morning briefing ends with a next step", () => {
    const speech = briefingSpeech(demo(), "hi-IN", NOW);
    expect(speech).toContain("Aaj ka pehla kaam: Ramesh ko reminder bhejiye, 4,000 rupaye baaki hain.");
    expect(speech.endsWith("baaki hain.")).toBe(true);
  });
});

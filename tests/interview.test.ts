import { describe, expect, it } from "vitest";
import {
  freshInterview,
  interviewSay,
  parseDebt,
  parseItems,
  parseShopName,
  reduceInterview,
  type InterviewState,
} from "../src/interview";

function say(state: InterviewState, text: string) {
  return reduceInterview(state, { type: "hear", text });
}

describe("voice setup interview", () => {
  it("asks who they are, what they sell, and who owes them, and saves only after haan", () => {
    let state = say(freshInterview("Meri dukaan"), "aage badho");
    expect(state.phase).toBe("shop");
    expect(interviewSay(state, "hi-IN")).toContain("dukaan ka naam");

    state = say(state, "meri dukaan Lakshmi Kirana hai");
    expect(state.phase).toBe("confirm-shop");
    expect(state.draft.proposedShop).toBe("Lakshmi Kirana");
    expect(state.draft.shopName).not.toBe("Lakshmi Kirana");

    state = reduceInterview(state, { type: "no" });
    expect(state.phase).toBe("shop");

    state = say(state, "Lakshmi Kirana");
    state = reduceInterview(state, { type: "yes" });
    expect(state.draft.shopName).toBe("Lakshmi Kirana");
    expect(state.phase).toBe("sells");

    state = say(state, "maggi, atta aur doodh");
    expect(state.draft.proposedItems).toEqual(["Maggi", "Atta", "Doodh"]);
    state = reduceInterview(state, { type: "yes" });
    expect(state.draft.items).toEqual(["Maggi", "Atta", "Doodh"]);

    state = say(state, "Ramesh ka 2400");
    expect(state.phase).toBe("confirm-debt");
    expect(state.draft.pendingDebt).toEqual({ name: "Ramesh", amount: 2400 });
    expect(state.draft.debts).toHaveLength(0);
    state = say(state, "haan");
    expect(state.draft.debts).toEqual([{ name: "Ramesh", amount: 2400 }]);
    expect(state.phase).toBe("more-debt");

    state = say(state, "bas itna hi");
    expect(state.phase).toBe("track");
    state = say(state, "diary mein likhte hain");
    expect(state.draft.track).toBe("diary");
    state = say(state, "paisa yaad nahi rehta");
    expect(state.phase).toBe("draft");
    expect(state.draft.pain).toBe("debt");
    expect(interviewSay(state, "hi-IN")).toContain("Bana doon?");
    expect(interviewSay(state, "hi-IN")).toContain("Ramesh 2,400");

    const saved = reduceInterview(state, { type: "yes" });
    expect(saved.phase).toBe("done");
    expect(saved.draft.debts).toHaveLength(1);
    expect(saved.draft.items).toHaveLength(3);
  });

  it("a no on the draft does not finish, and skip on the welcome does not save", () => {
    const welcome = freshInterview("Meri dukaan");
    expect(reduceInterview(welcome, { type: "skip" }).phase).toBe("cancelled");
    expect(say(welcome, "nahi").phase).toBe("cancelled");

    let state = say(freshInterview("X"), "Gupta Stores");
    state = reduceInterview(state, { type: "yes" });
    state = reduceInterview(state, { type: "skip" });
    state = say(state, "koi nahi");
    state = reduceInterview(state, { type: "skip" });
    state = reduceInterview(state, { type: "skip" });
    expect(state.phase).toBe("draft");
    expect(state.draft.shopName).toBe("Gupta Stores");
    expect(state.draft.debts).toHaveLength(0);
    expect(reduceInterview(state, { type: "no" }).phase).toBe("shop");
  });

  it("understands a second customer and a spoken amount correction before yes", () => {
    let state = say(freshInterview("A"), "aage");
    state = say(state, "Lakshmi Kirana");
    state = reduceInterview(state, { type: "yes" });
    state = say(state, "sirf kirana");
    expect(state.draft.proposedItems).toEqual(["Kirana"]);
    state = reduceInterview(state, { type: "yes" });
    state = say(state, "Sharma ji paanch sau");
    expect(state.draft.pendingDebt).toEqual({ name: "Sharma ji", amount: 500 });
    state = say(state, "nahi, 800");
    expect(state.draft.pendingDebt?.amount).toBe(800);
    state = say(state, "haan");
    expect(state.draft.debts[0]).toEqual({ name: "Sharma ji", amount: 800 });
  });

  it("parses english and does not invent a debt without an amount", () => {
    expect(parseShopName("my shop is Gupta Stores")).toBe("Gupta Stores");
    expect(parseItems("maggi and atta")).toEqual(["Maggi", "Atta"]);
    expect(parseDebt("Ramesh")).toEqual({ need: "amount" });
    expect(parseDebt("koi nahi")).toBe("none");
    const start = say(freshInterview("Shop"), "Let's start");
    expect(interviewSay(start, "en-IN")).toContain("shop called");
  });
});

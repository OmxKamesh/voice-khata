import { describe, expect, it } from "vitest";
import { answerFor, briefingSpeech, confirmationLine, reminderMessage, stockSpeech } from "../src/copy";
import { buildDemo } from "../src/demo";
import { changeDraft, confirmAnswer, guessesFor, interpret, withPackSize } from "../src/interpret";
import { detectLang } from "../src/lang";
import { shopStats } from "../src/stats";
import { EMPTY_SNAPSHOT } from "../src/types";
import { inWords } from "../src/words";

const NOW = Date.parse("2026-11-27T10:00:00+05:30");
const demo = () => buildDemo(NOW);

describe("amounts in words and digits", () => {
  it.each([
    [450, "hi-IN", "char sau pachaas"],
    [2000, "hi-IN", "do hazaar"],
    [1250, "hi-IN", "ek hazaar do sau pachaas"],
    [350, "hi-IN", "teen sau pachaas"],
    [450, "bn-IN", "charsho ponchash"],
    [450, "en-IN", "four hundred fifty"],
    [125000, "hi-IN", "ek lakh pachchis hazaar"],
  ] as const)("%s in %s", (n, lang, words) => {
    expect(inWords(n, lang)).toBe(words);
  });

  it("the confirmation repeats the amount in words and digits", () => {
    const r = interpret("Ramesh ji ko 450 rupaye ka saman udhaar diya", demo());
    if (r.type !== "confirm") throw new Error(r.type);
    const line = confirmationLine(r.draft, "hi-IN");
    expect(line).toContain("450");
    expect(line).toContain("char sau pachaas");
    expect(line).toContain("aaj ki tareekh");
    expect(line).toContain("save karun?");
  });

  it("a new customer is called out", () => {
    const r = interpret("Anil ko 300 rupaye udhaar", demo());
    if (r.type !== "confirm") throw new Error(r.type);
    expect(confirmationLine(r.draft, "hi-IN")).toContain("naya customer");
  });

  it("a very large amount gets a warning before the question", () => {
    const r = interpret("Ramesh ko pachaas hazaar udhaar", demo());
    if (r.type !== "confirm") throw new Error(r.type);
    expect(confirmationLine(r.draft, "hi-IN")).toMatch(/^Bada amount hai/);
  });
});

describe("cartons and packets", () => {
  it("converts cartons to the item's packets when the pack size is known", () => {
    const r = interpret("Parle-G ke 10 carton aaye", demo());
    if (r.type !== "confirm" || r.draft.kind !== "stock_in") throw new Error(r.type);
    expect(r.draft.unit).toBe("carton");
    expect(r.draft.baseQty).toBe(240);
    expect(confirmationLine(r.draft, "hi-IN")).toContain("240 packet");
  });

  it("asks one short question when the pack size is unknown", () => {
    const r = interpret("Maggi ke 2 carton aaye", demo());
    expect(r.type).toBe("need-pack");
    if (r.type !== "need-pack") return;
    expect(answerFor(r, demo(), "hi-IN")).toBe("Ek carton mein kitne packet?");
    expect(withPackSize(r.draft, 48).baseQty).toBe(96);
  });
});

describe("confirming by voice", () => {
  it("accepts yes, no and a corrected number", () => {
    expect(confirmAnswer("haan").type).toBe("yes");
    expect(confirmAnswer("हाँ").type).toBe("yes");
    expect(confirmAnswer("ঠিক আছে").type).toBe("yes");
    expect(confirmAnswer("nahi").type).toBe("no");
    expect(confirmAnswer("nahi, 500")).toEqual({ type: "change", value: 500 });
    expect(confirmAnswer("nahi paanch sau")).toEqual({ type: "change", value: 500 });
  });

  it("ignores another voice or an unrelated line while confirming", () => {
    expect(confirmAnswer("Sharma ji ne do hazaar diye bhaiya ek Maggi dena").type).toBe("other");
    expect(confirmAnswer("Is hafte sabse zyada kya bika").type).toBe("other");
  });

  it("applies a correction to the open draft", () => {
    const r = interpret("Ramesh ko 450 udhaar", demo());
    if (r.type !== "confirm") throw new Error(r.type);
    const next = changeDraft(r.draft, 500);
    expect(next.kind === "udhaar" && next.amount).toBe(500);
  });
});

describe("correcting the last entry", () => {
  it("'Galat hai, 350 kar do' fixes the latest stock move when that came last", () => {
    const snap = demo();
    snap.moves.push({ id: "m9", itemId: "i-maggi", direction: "out", qty: 4, unit: "packet", transcript: "", createdAt: NOW + 6 * 3600_000, undone: false });
    const r = interpret("Galat hai, 3 kar do", snap);
    if (r.type !== "confirm" || r.draft.kind !== "correct") throw new Error(r.type);
    expect(r.draft.target).toBe("move");
    expect(r.draft.from).toBe(4);
    expect(r.draft.to).toBe(3);
  });

  it("fixes the latest money entry otherwise", () => {
    const snap = demo();
    snap.entries.push({ id: "e9", customerId: "c-sharma", kind: "udhaar", amount: 300, transcript: "", createdAt: NOW + 6 * 3600_000, undone: false });
    const r = interpret("Galat hai, 350 kar do", snap);
    if (r.type !== "confirm" || r.draft.kind !== "correct") throw new Error(r.type);
    expect(r.draft.target).toBe("entry");
    expect(r.draft.customerName).toBe("Sharma ji");
    expect(r.draft.to).toBe(350);
  });
});

describe("two short guesses when a line is unclear", () => {
  it("offers udhaar or payment for a known name and an amount", () => {
    const options = guessesFor("Ramesh 450", demo());
    expect(options.map((o) => o.kind)).toEqual(["udhaar", "payment"]);
  });

  it("offers sold or came in for a known item", () => {
    const options = guessesFor("Maggi 5", demo());
    expect(options.map((o) => o.kind)).toEqual(["stock_out", "stock_in"]);
  });

  it("does not guess from noise", () => {
    expect(guessesFor("asdf qwerty", demo())).toEqual([]);
  });
});

describe("morning briefing", () => {
  it("lists slow stock to discount and who owes money", () => {
    const stats = shopStats(demo(), NOW);
    expect(stats.slow.map((s) => s.name)).toEqual(["Amul Doodh"]);
    const speech = briefingSpeech(demo(), "hi-IN", NOW);
    expect(speech).toContain("Jaldi khatam");
    expect(speech).toContain("Dheere bik raha hai: Amul Doodh");
    expect(speech).toContain("Paisa baaki: Ramesh");
  });

  it("writes a WhatsApp reminder for one customer", () => {
    const msg = reminderMessage("Lakshmi Kirana", "Sharma ji", 1200, "hi-IN");
    expect(msg).toBe("Namaste Sharma ji, Lakshmi Kirana mein aapka 1,200 rupaye baaki hai. Suvidha ho to jama kar dijiye. Dhanyavaad.");
  });
});

describe("empty ledger", () => {
  it("does not invent names when nothing is recorded", () => {
    const r = interpret("Kiska paisa baaki hai?", EMPTY_SNAPSHOT);
    const line = answerFor(r, EMPTY_SNAPSHOT, "hi-IN") ?? "";
    expect(line).toContain("koi entry nahi");
    expect(line).toContain("Pehla udhaar");
  });
});

describe("speaking on open and language", () => {
  it("speaks quantity and low stock", () => {
    expect(stockSpeech({ name: "Surf", qty: 1, unit: "packet", lowAt: 3 }, "hi-IN")).toBe("Surf abhi 1 packet hai. Stock kam hai, order kar lijiye.");
  });

  it.each([
    ["Ramesh ko 450 udhaar", "hi-IN"],
    ["রমেশকে ৪৫০ টাকা", "bn-IN"],
    ["Ramesh ke 450 taka udhar dilam", "bn-IN"],
    ["Ramesh paid 200", "en-IN"],
    ["रमेश को 450", "hi-IN"],
  ] as const)("%s -> %s", (text, lang) => {
    expect(detectLang(text)).toBe(lang);
  });
});

describe("what Sarvam speech-to-text returns", () => {
  it("'Parle G' with a space is the existing Parle-G, with the carton conversion", () => {
    const r = interpret("Parle G ke das carton aaye.", demo());
    if (r.type !== "confirm" || r.draft.kind !== "stock_in") throw new Error(r.type);
    expect(r.draft.isNew).toBe(false);
    expect(r.draft.itemName).toBe("Parle-G");
    expect(r.draft.baseQty).toBe(240);
  });

  it.each([
    ["Ramesh Ji ko chaar sau pachaas rupaye ka saaman udhaar diya.", "udhaar", 450],
    ["Ramesh Ji ne do sau rupaye wapas kiye.", "payment", 200],
    ["Ramesh dusho taka pherot diyeche.", "payment", 200],
    ["Ramesh paid two hundred rupees.", "payment", 200],
  ] as const)("%s", (text, kind, amount) => {
    const r = interpret(text, demo());
    if (r.type !== "confirm" || (r.draft.kind !== "udhaar" && r.draft.kind !== "payment")) throw new Error(r.type);
    expect(r.draft.kind).toBe(kind);
    expect(r.draft.amount).toBe(amount);
    expect(r.draft.customerName).toBe("Ramesh");
  });

  it("'Nahi, teen sau.' corrects the open amount", () => {
    expect(confirmAnswer("Nahi, teen sau.")).toEqual({ type: "change", value: 300 });
  });
});

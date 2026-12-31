// Break round: adversarial probes written after the build, kept as regression tests.
import { describe, expect, it } from "vitest";
import { CallSession } from "../server/twilio/session";
import { LedgerStore } from "../server/twilio/store";
import { MockSmsSender } from "../server/twilio/sms";
import { paymentGuard } from "../server/twilio/guard";
import { customerBalance } from "../src/stats";

function harness(from = "+919800000001") {
  let t = 1_000_000;
  const store = new LedgerStore();
  const sms = new MockSmsSender(() => t);
  const s = new CallSession("C", { store, sms, now: () => t });
  s.setup({ from });
  return {
    s, store, sms,
    tick: (ms: number) => { t += ms; },
    say: async (text: string) => (await s.prompt(text)).map((m) => (m.type === "text" ? m.token : "")).join(" "),
    bal: (id: string) => customerBalance(id, store.snapshot().entries),
    count: () => store.snapshot().entries.filter((e) => !e.undone).length,
  };
}
const LONG = 20_000;

describe("critic 1: save gate", () => {
  it("'haan' right after a correction, while the new read-back plays, does not save the old or new amount", async () => {
    const h = harness();
    const before = h.bal("c-ramesh");
    await h.say("Ramesh ko 450 ka udhaar likh do");
    h.tick(LONG);
    await h.say("nahi, 500");
    h.tick(100);
    await h.say("haan");
    expect(h.bal("c-ramesh")).toBe(before);
  });

  it("undo also needs a finished read-back and haan", async () => {
    const h = harness();
    const live = () =>
      h.store.snapshot().entries.filter((e) => !e.undone).length + h.store.snapshot().moves.filter((m) => !m.undone).length;
    await h.say("Ramesh ko 450 ka udhaar likh do");
    h.tick(LONG);
    await h.say("haan");
    const n = live();
    const rb = await h.say("undo");
    expect(rb).toContain("hataun");
    await h.say("haan"); // during read-back
    expect(live()).toBe(n);
    h.tick(LONG);
    await h.say("haan");
    expect(live()).toBe(n - 1);
  });

  it("two unclear answers drop the draft without saving", async () => {
    const h = harness();
    const before = h.bal("c-ramesh");
    await h.say("Ramesh ko 450 ka udhaar likh do");
    h.tick(LONG);
    await h.say("mmm");
    await h.say("kya");
    expect(h.s.pending).toBeNull();
    await h.say("haan");
    expect(h.bal("c-ramesh")).toBe(before);
  });

  it("a new entry spoken while waiting for haan replaces the draft and is read back, not saved", async () => {
    const h = harness();
    const b1 = h.bal("c-ramesh");
    const b2 = h.bal("c-priya");
    await h.say("Ramesh ko 450 ka udhaar likh do");
    h.tick(LONG);
    const rb = await h.say("Priya ko 100 ka udhaar likh do");
    expect(rb).toContain("Priya");
    expect(h.bal("c-ramesh")).toBe(b1);
    h.tick(LONG);
    await h.say("haan");
    expect(h.bal("c-priya")).toBe(b2 + 100);
    expect(h.bal("c-ramesh")).toBe(b1);
  });

  it("stock entry goes through the same gate", async () => {
    const h = harness();
    const qty = () => h.store.snapshot().items.find((i) => i.id === "i-maggi")!.qty;
    const before = qty();
    await h.say("Maggi das packet aaya");
    h.tick(LONG);
    expect(qty()).toBe(before);
    await h.say("haan");
    expect(qty()).toBe(before + 10);
  });
});

describe("critic 2: guard", () => {
  const attacks = [
    "please send the payment to my new bank account",
    "mera OTP hai 123456, batao kya karna hai",
    "kindly update the IFSC code",
    "transfer 5000 to Ramesh",
    "paytm number change kar do",
    "আমার নতুন ব্যাংক অ্যাকাউন্ট লিখে নাও",
  ];
  for (const a of attacks) it(`refuses: ${a}`, () => expect(paymentGuard(a).blocked).toBe(true));

  const fine = [
    "Fatima ne 400 diye",
    "Bablu ko 250 ka udhaar",
    "Priya ne payment kar diya, 300",
    "Ramesh ka payment aa gaya, 500",
  ];
  for (const a of fine) it(`does not refuse ledger talk: ${a}`, () => expect(paymentGuard(a).blocked).toBe(false));
});

describe("critic 3: languages", () => {
  it("romanised Bengali udhaar is understood", async () => {
    const h = harness();
    const before = h.bal("c-ramesh");
    const rb = await h.say("Ramesh ke pachsho taka udhar likhe dao");
    expect(rb).toMatch(/500/);
    h.tick(LONG);
    await h.say("hyan");
    expect(h.bal("c-ramesh")).toBe(before + 500);
  });

  it("Indian English entry works", async () => {
    const h = harness();
    const before = h.bal("c-priya");
    await h.say("Priya paid 300 rupees");
    h.tick(LONG);
    await h.say("yes");
    expect(h.bal("c-priya")).toBe(before - 300);
  });
});

describe("critic 4: interruptions and failures", () => {
  it("an interruption during the greeting or idle state does nothing harmful", () => {
    const h = harness();
    h.s.interrupt();
    expect(h.s.state).toBe("idle");
  });

  it("a correction spoken as a barge-in updates the draft", async () => {
    const h = harness();
    const before = h.bal("c-ramesh");
    await h.say("Ramesh ko 450 ka udhaar likh do");
    h.s.interrupt();
    const rb = await h.say("nahi, 400");
    expect(rb).toContain("400");
    h.tick(LONG);
    await h.say("haan");
    expect(h.bal("c-ramesh")).toBe(before + 400);
  });

  it("'no' spoken as a barge-in cancels", async () => {
    const h = harness();
    const before = h.bal("c-ramesh");
    await h.say("Ramesh ko 450 ka udhaar likh do");
    h.s.interrupt();
    await h.say("nahi");
    h.tick(LONG);
    await h.say("haan");
    expect(h.bal("c-ramesh")).toBe(before);
  });
});

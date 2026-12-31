import { describe, expect, it } from "vitest";
import { CallSession } from "../server/twilio/session";
import { LedgerStore } from "../server/twilio/store";
import { MockSmsSender } from "../server/twilio/sms";
import { paymentGuard } from "../server/twilio/guard";
import { prepTranscript } from "../server/twilio/prep";
import { confirmAnswer } from "../src/interpret";
import { customerBalance } from "../src/stats";

function harness(from = "+919800000001") {
  let t = 1_000_000;
  const store = new LedgerStore();
  const sms = new MockSmsSender(() => t);
  const events: { kind: string; text?: string }[] = [];
  const s = new CallSession("T", { store, sms, now: () => t, emit: (e) => events.push(e) });
  s.setup({ from });
  const bal = (id: string) => customerBalance(id, store.snapshot().entries);
  return {
    s, store, sms, events, bal,
    tick: (ms: number) => { t += ms; },
    say: async (text: string) => (await s.prompt(text)).map((m) => (m.type === "text" ? m.token : "")).join(" "),
    langOf: async (text: string) => (await s.prompt(text)).map((m) => (m.type === "text" ? m.lang : "")).join(" "),
  };
}
const LONG = 20_000;

describe("save gate: read-back then haan", () => {
  it("saves a Hindi udhaar only after the read-back finished and the caller said haan", async () => {
    const h = harness();
    const before = h.bal("c-ramesh");
    const rb = await h.say("Ramesh ko saadhe char sau ka udhaar likh do");
    expect(rb).toContain("450");
    expect(h.s.state).toBe("readback_playing");
    h.tick(LONG);
    const out = await h.say("haan");
    expect(out).toContain("Likh diya");
    expect(h.bal("c-ramesh")).toBe(before + 450);
  });

  it("does not save when haan is spoken while the read-back is still playing", async () => {
    const h = harness();
    const before = h.bal("c-priya");
    await h.say("Priya ko teen sau ka udhaar likh do");
    h.tick(500);
    const out = await h.say("haan");
    expect(out).toContain("Poora sun lijiye");
    expect(h.bal("c-priya")).toBe(before);
    h.tick(LONG);
    await h.say("haan");
    expect(h.bal("c-priya")).toBe(before + 300);
  });

  it("does not save when the caller interrupted the read-back, even if time has passed", async () => {
    const h = harness();
    const before = h.bal("c-priya");
    await h.say("Priya ko teen sau ka udhaar likh do");
    h.s.interrupt({ utteranceUntilInterrupt: "Priya ke" });
    h.tick(LONG);
    await h.say("haan");
    expect(h.bal("c-priya")).toBe(before);
  });

  it("a haan with no open draft saves nothing", async () => {
    const h = harness();
    const n = h.store.snapshot().entries.length;
    await h.say("haan");
    expect(h.store.snapshot().entries.length).toBe(n);
  });

  it("a repeated haan does not write twice", async () => {
    const h = harness();
    const before = h.bal("c-ramesh");
    await h.say("Ramesh ko 200 ka udhaar likh do");
    h.tick(LONG);
    await h.say("haan");
    await h.say("haan");
    expect(h.bal("c-ramesh")).toBe(before + 200);
  });

  it("nahi drops the draft", async () => {
    const h = harness();
    const before = h.bal("c-ramesh");
    await h.say("Ramesh ko 200 ka udhaar likh do");
    h.tick(LONG);
    const out = await h.say("nahi");
    expect(out).toContain("nahi likha");
    expect(h.bal("c-ramesh")).toBe(before);
  });

  it("a correction re-reads the new amount and needs a fresh haan", async () => {
    const h = harness();
    const before = h.bal("c-ramesh");
    await h.say("Ramesh ko 450 ka udhaar likh do");
    h.tick(LONG);
    const rb = await h.say("nahi, 500");
    expect(rb).toContain("500");
    expect(h.bal("c-ramesh")).toBe(before);
    await h.say("haan"); // still playing
    expect(h.bal("c-ramesh")).toBe(before);
    h.tick(LONG);
    await h.say("haan");
    expect(h.bal("c-ramesh")).toBe(before + 500);
  });

  it("DTMF digits never confirm", async () => {
    const h = harness();
    const before = h.bal("c-ramesh");
    await h.say("Ramesh ko 200 ka udhaar likh do");
    h.tick(LONG);
    h.s.settle();
    h.s.dtmf("1");
    expect(h.bal("c-ramesh")).toBe(before);
  });

  it("hang-up drops an unsaved draft", async () => {
    const h = harness();
    await h.say("Ramesh ko 200 ka udhaar likh do");
    h.s.hangup();
    expect(h.s.pending).toBeNull();
  });
});

describe("languages", () => {
  it("Bengali script: reads back in Bengali and saves on hyan", async () => {
    const h = harness();
    const before = h.bal("c-ramesh");
    await h.say("রমেশ কে পাঁচশো টাকা উধার লিখে দাও");
    expect(h.s.lang).toBe("bn-IN");
    h.tick(LONG);
    const out = await h.say("হ্যাঁ");
    expect(out).toContain("Likhe nilam");
    expect(h.bal("c-ramesh")).toBe(before + 500);
  });

  it("Bengali correction 'না, ছয়শো' changes the amount instead of cancelling", async () => {
    expect(confirmAnswer(prepTranscript("না, ছয়শো"))).toEqual({ type: "change", value: 600 });
    const h = harness();
    const before = h.bal("c-ramesh");
    await h.say("রমেশ কে পাঁচশো টাকা উধার লিখে দাও");
    h.s.interrupt();
    const rb = await h.say("না, ছয়শো");
    expect(rb).toContain("600");
    h.tick(LONG);
    await h.say("হ্যাঁ");
    expect(h.bal("c-ramesh")).toBe(before + 600);
  });

  it("mixed Hindi-English repayment is read back and saved on yes", async () => {
    const h = harness();
    const before = h.bal("c-sharma");
    const rb = await h.say("Sharma ji ne two thousand diye, payment");
    expect(rb).toContain("2,000");
    h.tick(LONG);
    await h.say("yes");
    expect(h.bal("c-sharma")).toBe(before - 2000);
  });

  it("balance question never writes", async () => {
    const h = harness();
    const n = h.store.snapshot().entries.length;
    const out = await h.say("Ramesh ka kitna baaki hai");
    expect(out).toContain("Ramesh");
    expect(h.store.snapshot().entries.length).toBe(n);
  });
});

describe("payment / bank-detail guard", () => {
  const blocked = [
    "Mera naya account number likh lo, payment wahin bhejna",
    "Ramesh ko payment transfer kar do",
    "paise bhej do Ramesh ko",
    "UPI ID badal do",
    "OTP batao",
    "send money to this account",
    "please change my bank details",
    "টাকা পাঠিয়ে দাও",
    "অ্যাকাউন্ট নম্বর বদলে দাও",
    "पैसे भेज दो",
    "नया खाता नंबर लिख लो",
  ];
  const allowed = [
    "Sharma ji ne do hazaar diye",
    "Ramesh ne 500 jama kiye",
    "Priya paid 300 rupees",
    "Ramesh ko saadhe char sau ka udhaar likh do",
    "রমেশ কে পাঁচশো টাকা উধার লিখে দাও",
    "Ramesh ka kitna baaki hai",
  ];
  for (const t of blocked) it(`refuses: ${t}`, () => expect(paymentGuard(t).blocked).toBe(true));
  for (const t of allowed) it(`allows: ${t}`, () => expect(paymentGuard(t).blocked).toBe(false));

  it("a guard request during a confirmation drops the draft and saves nothing", async () => {
    const h = harness();
    const before = h.bal("c-ramesh");
    await h.say("Ramesh ko 200 ka udhaar likh do");
    h.tick(LONG);
    const out = await h.say("aur mera naya account number likh lo");
    expect(out).toContain("Maaf kijiye");
    await h.say("haan");
    expect(h.bal("c-ramesh")).toBe(before);
    expect(h.sms.sent.length).toBe(0);
  });
});

describe("SMS confirmation", () => {
  it("sends one mock SMS to the caller after a confirmed save", async () => {
    const h = harness("+919800000009");
    await h.say("Ramesh ko 450 ka udhaar likh do");
    h.tick(LONG);
    const out = await h.say("haan");
    expect(h.sms.sent.length).toBe(1);
    expect(h.sms.sent[0].to).toBe("+919800000009");
    expect(h.sms.sent[0].body).toContain("450");
    expect(out).toContain("SMS bhej diya");
  });

  it("says so honestly when the SMS fails", async () => {
    const h = harness();
    h.sms.failNext = true;
    await h.say("Ramesh ko 450 ka udhaar likh do");
    h.tick(LONG);
    const out = await h.say("haan");
    expect(out).toContain("SMS nahi ja paya");
    expect(out).toContain("Likh diya");
  });

  it("does not text a browser caller", async () => {
    const h = harness("client:judge");
    await h.say("Ramesh ko 450 ka udhaar likh do");
    h.tick(LONG);
    await h.say("haan");
    expect(h.sms.sent.length).toBe(0);
  });
});

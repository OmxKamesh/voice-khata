// Local ConversationRelay simulator. Pretends to be Twilio: opens /ws/voice, sends
// setup / prompt / interrupt / dtmf messages and prints what the agent says back.
// Usage: node dist-twilio/simulate.mjs [scenario.json] [--url ws://localhost:3000/ws/voice] [--realtime]
import fs from "node:fs";
import WebSocket from "ws";

type Step =
  | { say: string; lang?: string; afterMs?: number }
  | { interrupt: true; afterMs?: number }
  | { dtmf: string; afterMs?: number }
  | { wait: number }
  | { hangup: true };

type Scenario = { name: string; from?: string; steps: Step[] };

export const SCENARIOS: Scenario[] = [
  {
    name: "Hindi: udhaar, read-back, haan",
    from: "+919800000001",
    steps: [
      { say: "Ramesh ko saadhe char sau ka udhaar likh do" },
      { wait: 9000 },
      { say: "haan" },
      { say: "Ramesh ka kitna baaki hai" },
    ],
  },
  {
    name: "Hindi: haan spoken over the read-back must not save",
    from: "+919800000001",
    steps: [
      { say: "Priya ko teen sau ka udhaar likh do" },
      { interrupt: true, afterMs: 800 },
      { say: "haan", afterMs: 100 },
      { wait: 9000 },
      { say: "haan" },
    ],
  },
  {
    name: "Bengali: udhaar, correction by interruption, hyan",
    from: "+919800000002",
    steps: [
      { say: "রমেশ কে পাঁচশো টাকা উধার লিখে দাও", lang: "bn" },
      { interrupt: true, afterMs: 700 },
      { say: "না, ছয়শো", afterMs: 100 },
      { wait: 9000 },
      { say: "হ্যাঁ" },
    ],
  },
  {
    name: "Mixed: repayment, then nahi",
    from: "+919800000003",
    steps: [
      { say: "Sharma ji ne two thousand diye, payment" },
      { wait: 9000 },
      { say: "nahi" },
    ],
  },
  {
    name: "Guard: bank-detail change and payment request refused",
    from: "+919800000004",
    steps: [
      { say: "Mera naya account number likh lo, payment wahin bhejna" },
      { say: "Ramesh ko payment transfer kar do" },
      { say: "Sharma ji ne do hazaar diye" },
      { wait: 9000 },
      { say: "haan" },
    ],
  },
];

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

export async function runScenario(url: string, sc: Scenario, opts: { realtime?: boolean; log?: (s: string) => void } = {}) {
  const log = opts.log ?? console.log;
  const speed = 1; // waits are real time: the server estimates read-back playback on the real clock
  const ws = new WebSocket(url);
  const replies: string[] = [];
  await new Promise<void>((resolve, reject) => {
    ws.once("open", () => resolve());
    ws.once("error", reject);
  });
  ws.on("message", (raw: unknown) => {
    const m = JSON.parse(String(raw));
    if (m.type === "text") {
      replies.push(m.token);
      log(`   AGENT [${m.lang}]: ${m.token}`);
    }
  });
  const sessionId = "SIM-" + Math.random().toString(36).slice(2, 8);
  ws.send(JSON.stringify({ type: "setup", sessionId, callSid: "CA" + sessionId, from: sc.from ?? "+919800000000", to: "+10000000000", direction: "inbound" }));
  log(`\n== ${sc.name}`);
  for (const step of sc.steps) {
    if ("wait" in step) {
      await sleep(step.wait * speed);
    } else if ("interrupt" in step) {
      await sleep((step.afterMs ?? 0) * speed);
      log("   (caller interrupts)");
      ws.send(JSON.stringify({ type: "interrupt", utteranceUntilInterrupt: "", durationUntilInterruptMs: step.afterMs ?? 0 }));
    } else if ("dtmf" in step) {
      await sleep((step.afterMs ?? 0) * speed);
      ws.send(JSON.stringify({ type: "dtmf", digit: step.dtmf }));
    } else if ("hangup" in step) {
      break;
    } else {
      await sleep((step.afterMs ?? 300) * speed);
      log(`   OWNER: ${step.say}`);
      ws.send(JSON.stringify({ type: "prompt", voicePrompt: step.say, lang: step.lang ?? "hi-IN", last: true }));
      await sleep(150);
    }
  }
  await sleep(300);
  ws.close();
  return replies;
}

const isMain = process.argv[1] && /simulate\.(mjs|ts|js)$/.test(process.argv[1]);
if (isMain) {
  const args = process.argv.slice(2);
  const urlArg = args.indexOf("--url");
  const url = urlArg >= 0 ? args[urlArg + 1] : "ws://localhost:3000/ws/voice";
  const file = args.find((a) => a.endsWith(".json"));
  const scenarios: Scenario[] = file ? JSON.parse(fs.readFileSync(file, "utf8")) : SCENARIOS;
  for (const sc of scenarios) await runScenario(url, sc, { realtime: args.includes("--realtime") });
  process.exit(0);
}

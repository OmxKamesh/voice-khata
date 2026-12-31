import { afterAll, beforeAll, describe, expect, it } from "vitest";
import WebSocket from "ws";
import { createAgentServer, twilioSignature } from "../server/twilio/server";
import { customerBalance } from "../src/stats";

type Msg = Record<string, unknown>;

function client(url: string, headers: Record<string, string> = {}) {
  const ws = new WebSocket(url, { headers });
  const inbox: Msg[] = [];
  ws.on("message", (raw: unknown) => inbox.push(JSON.parse(String(raw))));
  const open = new Promise<void>((resolve, reject) => {
    ws.once("open", () => resolve());
    ws.once("unexpected-response", (_q: unknown, res: { statusCode?: number }) => reject(new Error("status " + res.statusCode)));
    ws.once("error", reject);
  });
  const waitForText = async (ms = 2000) => {
    const start = Date.now();
    while (Date.now() - start < ms) {
      const i = inbox.findIndex((m) => m.type === "text");
      if (i >= 0) return inbox.splice(i, 1)[0] as { token: string; lang: string };
      await new Promise((r) => setTimeout(r, 20));
    }
    throw new Error("no text reply");
  };
  return { ws, open, inbox, waitForText, send: (m: Msg) => ws.send(JSON.stringify(m)) };
}
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

describe("ConversationRelay server over WebSocket (mock Twilio)", () => {
  const app = createAgentServer({ msPerChar: 1 });
  let port = 0;
  beforeAll(async () => { port = await app.listen(0); });
  afterAll(async () => { await app.close(); });
  const bal = (id: string) => customerBalance(id, app.store.snapshot().entries);

  it("serves health, TwiML and the dashboard", async () => {
    const h = await fetch(`http://127.0.0.1:${port}/health`).then((r) => r.json());
    expect(h.ok).toBe(true);
    const twiml = await fetch(`http://127.0.0.1:${port}/twilio/voice`, { method: "POST", body: "CallSid=CA1" }).then((r) => r.text());
    expect(twiml).toContain("<ConversationRelay");
    expect(twiml).toContain(`wss://127.0.0.1:${port}/ws/voice`.replace("wss", "ws"));
    expect(twiml).toContain('code="bn-IN"');
    expect(twiml).toContain('interruptible="speech"');
    const dash = await fetch(`http://127.0.0.1:${port}/dashboard`).then((r) => r.text());
    expect(dash).toContain("live ledger dashboard");
  });

  it("Hindi call: read-back, haan, saved, SMS mocked, dashboard updated", async () => {
    const c = client(`ws://127.0.0.1:${port}/ws/voice`);
    await c.open;
    c.send({ type: "setup", sessionId: "WS1", callSid: "CA-WS1", from: "+919800000011", to: "+10000000000", direction: "inbound" });
    const before = bal("c-ramesh");
    c.send({ type: "prompt", voicePrompt: "Ramesh ko 450 ka udhaar likh do", lang: "hi-IN", last: true });
    const rb = await c.waitForText();
    expect(rb.token).toContain("450");
    await sleep(1500);
    c.send({ type: "prompt", voicePrompt: "haan", lang: "hi-IN", last: true });
    const saved = await c.waitForText();
    expect(saved.token).toContain("Likh diya");
    expect(bal("c-ramesh")).toBe(before + 450);
    const state = await fetch(`http://127.0.0.1:${port}/dashboard/state`).then((r) => r.json());
    expect(state.label).toBe("Sample shop");
    expect(state.sms.at(-1).status).toBe("sent");
    expect(JSON.stringify(state)).not.toContain("+919800000011");
    c.ws.close();
  });

  it("interrupt + haan does not save; guard refuses; Bengali works", async () => {
    const c = client(`ws://127.0.0.1:${port}/ws/voice`);
    await c.open;
    c.send({ type: "setup", sessionId: "WS2", callSid: "CA-WS2", from: "+919800000012" });
    const before = bal("c-priya");
    c.send({ type: "prompt", voicePrompt: "Priya ko 300 ka udhaar likh do", lang: "hi-IN", last: true });
    await c.waitForText();
    c.send({ type: "interrupt", utteranceUntilInterrupt: "Priya ke naam", durationUntilInterruptMs: 300 });
    await sleep(300);
    c.send({ type: "prompt", voicePrompt: "haan", lang: "hi-IN", last: true });
    const again = await c.waitForText();
    expect(again.token).toContain("Poora sun lijiye");
    expect(bal("c-priya")).toBe(before);

    c.send({ type: "prompt", voicePrompt: "mera naya UPI ID likh lo", lang: "hi-IN", last: true });
    const refused = await c.waitForText();
    expect(refused.token).toContain("Maaf kijiye");

    const rBefore = bal("c-ramesh");
    c.send({ type: "prompt", voicePrompt: "রমেশ কে পাঁচশো টাকা উধার লিখে দাও", lang: "bn", last: true });
    const bn = await c.waitForText();
    expect(bn.lang).toBe("bn-IN");
    await sleep(1500);
    c.send({ type: "prompt", voicePrompt: "হ্যাঁ", lang: "bn", last: true });
    const bnSaved = await c.waitForText();
    expect(bnSaved.token).toContain("Likhe nilam");
    expect(bal("c-ramesh")).toBe(rBefore + 500);
    c.ws.close();
  });

  it("pushes dashboard events over SSE", async () => {
    const ctrl = new AbortController();
    const res = await fetch(`http://127.0.0.1:${port}/dashboard/events`, { signal: ctrl.signal });
    expect(res.headers.get("content-type")).toContain("text/event-stream");
    const reader = res.body!.getReader();
    const first = new TextDecoder().decode((await reader.read()).value);
    expect(first).toContain("snapshot");
    ctrl.abort();
  });
});

describe("Twilio signature checks", () => {
  const token = "test_auth_token";
  const app = createAgentServer({ authToken: token, publicUrl: "https://example.test" });
  let port = 0;
  beforeAll(async () => { port = await app.listen(0); });
  afterAll(async () => { await app.close(); });

  it("rejects an unsigned or wrongly signed webhook", async () => {
    const r1 = await fetch(`http://127.0.0.1:${port}/twilio/voice`, { method: "POST", body: "CallSid=CA1" });
    expect(r1.status).toBe(403);
    const r2 = await fetch(`http://127.0.0.1:${port}/twilio/voice`, { method: "POST", body: "CallSid=CA1", headers: { "x-twilio-signature": "bad" } });
    expect(r2.status).toBe(403);
  });

  it("accepts a correctly signed webhook", async () => {
    const sig = twilioSignature(token, "https://example.test/twilio/voice", { CallSid: "CA1" });
    const r = await fetch(`http://127.0.0.1:${port}/twilio/voice`, {
      method: "POST",
      body: "CallSid=CA1",
      headers: { "x-twilio-signature": sig, "content-type": "application/x-www-form-urlencoded" },
    });
    expect(r.status).toBe(200);
    expect(await r.text()).toContain("wss://example.test/ws/voice");
  });

  it("rejects an unsigned WebSocket upgrade", async () => {
    const c = client(`ws://127.0.0.1:${port}/ws/voice`);
    await expect(c.open).rejects.toThrow(/403/);
    const sig = twilioSignature(token, "https://example.test/ws/voice");
    const ok = client(`ws://127.0.0.1:${port}/ws/voice`, { "x-twilio-signature": sig });
    await ok.open;
    ok.ws.close();
  });
});

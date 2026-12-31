// Twilio ConversationRelay phone agent for Voice Khata.
// Local build: runs without a Twilio account. Twilio connects to wss://HOST/ws/voice after the $25 credit.
import http from "node:http";
import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { WebSocketServer, type WebSocket } from "ws";
import { CallSession, type DashEvent, type OutMessage } from "./session";
import { LedgerStore } from "./store";
import { MockSmsSender, TwilioSmsSender, maskNumber, type SmsSender } from "./sms";
import { lines } from "./lines";
import { customerBalance } from "../../src/stats";

const here = path.dirname(fileURLToPath(import.meta.url));

export type ServerOptions = {
  port?: number;
  authToken?: string; // TWILIO_AUTH_TOKEN; when set, signatures are required
  publicUrl?: string; // https://host used to build the wss URL in TwiML
  storeFile?: string;
  sms?: SmsSender;
  dashboardKey?: string;
  now?: () => number;
  msPerChar?: number;
};

const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

export function conversationRelayTwiml(wsUrl: string): string {
  return (
    '<?xml version="1.0" encoding="UTF-8"?>' +
    "<Response><Connect action=\"/twilio/after\">" +
    `<ConversationRelay url="${esc(wsUrl)}" welcomeGreeting="${esc(lines.greet("hi-IN"))}" welcomeGreetingInterruptible="speech"` +
    ' language="hi-IN" interruptible="speech" reportInputDuringAgentSpeech="speech" dtmfDetection="true" applicationReconnect="true">' +
    '<Language code="hi-IN" ttsProvider="ElevenLabs" transcriptionProvider="Deepgram"/>' +
    '<Language code="bn-IN" ttsProvider="Google" voice="bn-IN-Wavenet-A" transcriptionProvider="Deepgram"/>' +
    '<Language code="en-IN"/>' +
    "</ConversationRelay></Connect></Response>"
  );
}

/** Twilio request signature: base64(HMAC-SHA1(authToken, url + sorted POST params)). */
export function twilioSignature(authToken: string, url: string, params: Record<string, string> = {}): string {
  const data = url + Object.keys(params).sort().map((k) => k + params[k]).join("");
  return crypto.createHmac("sha1", authToken).update(Buffer.from(data, "utf8")).digest("base64");
}

function safeEqual(a: string, b: string) {
  const x = Buffer.from(a);
  const y = Buffer.from(b);
  return x.length === y.length && crypto.timingSafeEqual(x, y);
}

function readBody(req: http.IncomingMessage): Promise<string> {
  return new Promise((resolve) => {
    let b = "";
    req.on("data", (c) => (b += c));
    req.on("end", () => resolve(b));
  });
}

export function createAgentServer(opts: ServerOptions = {}) {
  const now = opts.now ?? (() => Date.now());
  const store = new LedgerStore({ file: opts.storeFile });
  const sms: SmsSender =
    opts.sms ??
    (process.env.TWILIO_ACCOUNT_SID && process.env.TWILIO_AUTH_TOKEN && process.env.TWILIO_SMS_FROM
      ? new TwilioSmsSender(process.env.TWILIO_ACCOUNT_SID, process.env.TWILIO_AUTH_TOKEN, process.env.TWILIO_SMS_FROM)
      : new MockSmsSender(now));
  const sessions = new Map<string, CallSession>();
  const events: DashEvent[] = [];
  const sseClients = new Set<http.ServerResponse>();
  const refusals: DashEvent[] = [];
  const smsLog: DashEvent[] = [];

  const emit = (e: DashEvent) => {
    events.push(e);
    if (events.length > 500) events.shift();
    if (e.kind === "refused") refusals.push(e);
    if (e.kind === "sms") smsLog.push(e);
    const payload = `data: ${JSON.stringify({ event: e, snapshot: dashboardState() })}\n\n`;
    for (const res of sseClients) res.write(payload);
  };

  function dashboardState() {
    const snap = store.snapshot();
    const customers = snap.customers.map((c) => ({ name: c.name, balance: customerBalance(c.id, snap.entries) }));
    const entries = snap.entries
      .filter((e) => !e.undone)
      .slice(-15)
      .reverse()
      .map((e) => ({
        customer: snap.customers.find((c) => c.id === e.customerId)?.name ?? "?",
        kind: e.kind,
        amount: e.amount,
        at: e.createdAt,
      }));
    const calls = [...sessions.values()].map((s) => ({
      sessionId: s.sessionId,
      from: maskNumber(s.from),
      state: s.state,
      lang: s.lang,
      draft: s.pending ? { draftId: s.pending.draftId, draft: s.pending.draft, readbackDone: s.pending.readbackDone } : null,
      turns: s.turns.slice(-20),
    }));
    return {
      shopName: snap.shopName,
      label: "Sample shop",
      customers,
      entries,
      calls,
      refusals: refusals.slice(-10).map((r) => ({ at: r.at, text: r.text, reason: (r.detail as { reason?: string })?.reason })),
      sms: smsLog.slice(-10).map((r) => ({ at: r.at, status: r.text })),
      recent: events.slice(-40),
    };
  }

  const publicBase = (req: http.IncomingMessage) => {
    if (opts.publicUrl) return opts.publicUrl.replace(/\/$/, "");
    const proto = (req.headers["x-forwarded-proto"] as string) || "http";
    return `${proto}://${req.headers.host}`;
  };

  const verify = (req: http.IncomingMessage, params: Record<string, string>) => {
    if (!opts.authToken) return true; // local mode
    const sig = req.headers["x-twilio-signature"];
    if (typeof sig !== "string") return false;
    const url = publicBase(req) + (req.url ?? "");
    return safeEqual(sig, twilioSignature(opts.authToken, url, params));
  };

  const server = http.createServer(async (req, res) => {
    const url = new URL(req.url ?? "/", "http://localhost");
    try {
      if (req.method === "GET" && url.pathname === "/health") {
        res.writeHead(200, { "content-type": "application/json" });
        res.end(JSON.stringify({ ok: true, service: "voice-khata-call", sms: sms instanceof MockSmsSender ? "mock" : "twilio" }));
        return;
      }
      if (req.method === "POST" && url.pathname === "/twilio/voice") {
        const body = await readBody(req);
        const params = Object.fromEntries(new URLSearchParams(body)) as Record<string, string>;
        if (!verify(req, params)) {
          res.writeHead(403, { "content-type": "text/plain" });
          res.end("invalid signature");
          return;
        }
        const wsUrl = publicBase(req).replace(/^http/, "ws") + "/ws/voice";
        res.writeHead(200, { "content-type": "text/xml; charset=utf-8" });
        res.end(conversationRelayTwiml(wsUrl));
        return;
      }
      if (req.method === "POST" && url.pathname === "/twilio/after") {
        await readBody(req);
        res.writeHead(200, { "content-type": "text/xml; charset=utf-8" });
        res.end('<?xml version="1.0" encoding="UTF-8"?><Response><Hangup/></Response>');
        return;
      }
      if (req.method === "GET" && url.pathname === "/dashboard") {
        if (opts.dashboardKey && url.searchParams.get("key") !== opts.dashboardKey) {
          res.writeHead(401);
          res.end("key required");
          return;
        }
        res.writeHead(200, { "content-type": "text/html; charset=utf-8" });
        res.end(fs.readFileSync(path.join(here, "dashboard.html")));
        return;
      }
      if (req.method === "GET" && url.pathname === "/dashboard/state") {
        res.writeHead(200, { "content-type": "application/json" });
        res.end(JSON.stringify(dashboardState()));
        return;
      }
      if (req.method === "GET" && url.pathname === "/dashboard/events") {
        res.writeHead(200, { "content-type": "text/event-stream", "cache-control": "no-cache", connection: "keep-alive" });
        res.write(`data: ${JSON.stringify({ snapshot: dashboardState() })}\n\n`);
        sseClients.add(res);
        req.on("close", () => sseClients.delete(res));
        return;
      }
      res.writeHead(404);
      res.end("not found");
    } catch {
      res.writeHead(500);
      res.end("server error");
    }
  });

  const wss = new WebSocketServer({ noServer: true });
  server.on("upgrade", (req, socket, head) => {
    const url = new URL(req.url ?? "/", "http://localhost");
    if (url.pathname !== "/ws/voice") {
      socket.destroy();
      return;
    }
    if (!verify(req, {})) {
      socket.write("HTTP/1.1 403 Forbidden\r\n\r\n");
      socket.destroy();
      return;
    }
    wss.handleUpgrade(req, socket, head, (ws) => wss.emit("connection", ws, req));
  });

  const sockets = new Set<WebSocket>();
  wss.on("connection", (ws: WebSocket) => {
    sockets.add(ws);
    ws.on("close", () => sockets.delete(ws));
    let session: CallSession | null = null;
    const sendAll = (msgs: OutMessage[]) => {
      for (const m of msgs) if (ws.readyState === ws.OPEN) ws.send(JSON.stringify(m));
    };
    ws.on("message", async (raw: unknown) => {
      let msg: Record<string, unknown>;
      try {
        msg = JSON.parse(String(raw));
      } catch {
        return;
      }
      const type = msg.type;
      if (type === "setup") {
        const id = String(msg.sessionId ?? msg.callSid ?? crypto.randomUUID());
        session = sessions.get(id) ?? new CallSession(id, { store, sms, emit, now, ...(opts.msPerChar ? { msPerChar: opts.msPerChar } : {}) });
        sessions.set(id, session);
        session.setup({ callSid: msg.callSid as string, from: msg.from as string, connectionType: msg.connectionType as string });
        return;
      }
      if (!session) {
        session = new CallSession(crypto.randomUUID(), { store, sms, emit, now, ...(opts.msPerChar ? { msPerChar: opts.msPerChar } : {}) });
        sessions.set(session.sessionId, session);
      }
      if (type === "prompt") {
        if (msg.last === false) return; // partial prompt
        sendAll(await session.prompt(String(msg.voicePrompt ?? ""), msg.lang as string | undefined));
      } else if (type === "interrupt") {
        session.interrupt(msg as { utteranceUntilInterrupt?: string });
      } else if (type === "dtmf") {
        sendAll(session.dtmf(String(msg.digit ?? "")));
      } else if (type === "error") {
        emit({ at: now(), sessionId: session.sessionId, kind: "ignored", text: "twilio error: " + String(msg.description ?? "") });
      }
    });
    ws.on("close", () => {
      // Keep the session so an applicationReconnect can resume it; an unsaved draft is dropped.
      if (session && session.pending) session.interrupt({ utteranceUntilInterrupt: "socket closed" });
    });
  });

  return {
    server,
    store,
    sms,
    sessions,
    listen(port = opts.port ?? 3000) {
      return new Promise<number>((resolve) => server.listen(port, "0.0.0.0", () => resolve((server.address() as { port: number }).port)));
    },
    close() {
      for (const c of sseClients) c.end();
      for (const s of sockets) s.terminate();
      wss.close();
      return new Promise<void>((resolve) => server.close(() => resolve()));
    },
  };
}

const isMain = process.argv[1] && path.resolve(process.argv[1]) === path.resolve(fileURLToPath(import.meta.url));
if (isMain || process.env.VK_TWILIO_MAIN === "1") {
  const app = createAgentServer({
    authToken: process.env.TWILIO_AUTH_TOKEN || undefined,
    publicUrl: process.env.PUBLIC_URL || undefined,
    storeFile: process.env.LEDGER_FILE || undefined,
    dashboardKey: process.env.DASHBOARD_KEY || undefined,
  });
  const port = Number(process.env.PORT || 3000);
  app.listen(port).then((p) => {
    console.log(`Voice Khata Call listening on http://0.0.0.0:${p} (signature checks: ${process.env.TWILIO_AUTH_TOKEN ? "on" : "off, local mode"})`);
  });
}

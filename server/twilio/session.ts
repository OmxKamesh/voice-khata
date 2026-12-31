// Call session: the read-back-before-save state machine for one ConversationRelay call.
//
// States: idle -> readback_playing -> await_haan -> (saved) -> idle
// A ledger write happens only inside saveGate(), and only when:
//   1. a draft is open,
//   2. the read-back of that exact draft finished playing (no interruption),
//   3. the draft content still matches what was read back,
//   4. the caller's reply is a clear yes ("haan" and its variants),
//   5. the draft has not been saved before.
import { interpret, confirmAnswer, changeDraft, balanceFor } from "../../src/interpret";
import { confirmationLine } from "../../src/copy";
import { detectLang } from "../../src/lang";
import { customerBalance } from "../../src/stats";
import type { Draft, Interpretation } from "../../src/interpret";
import type { Lang } from "../../src/types";
import { paymentGuard } from "./guard";
import { prepTranscript } from "./prep";
import { LedgerStore } from "./store";
import { canText, type SmsSender, type SmsResult } from "./sms";
import { lines, smsText } from "./lines";

export type CallState = "idle" | "readback_playing" | "await_haan" | "ended";

export type OutMessage =
  | { type: "text"; token: string; last: true; lang: Lang; interruptible: boolean }
  | { type: "end"; handoffData?: string };

export type DashEvent = {
  at: number;
  sessionId: string;
  kind: "setup" | "caller" | "agent" | "interrupt" | "state" | "saved" | "refused" | "sms" | "ignored" | "end";
  text?: string;
  lang?: Lang;
  state?: CallState;
  latencyMs?: number;
  detail?: unknown;
};

type Pending = {
  draftId: string;
  draft: Draft;
  hash: string;
  readback: string;
  startedAt: number;
  endsAt: number;
  readbackDone: boolean;
  interrupted: boolean;
  saved: boolean;
  unclear: number;
};

export type SessionDeps = {
  store: LedgerStore;
  sms: SmsSender;
  now?: () => number;
  emit?: (e: DashEvent) => void;
  /** Estimated speech rate. ConversationRelay sends no "playback finished" event, so the end is estimated. */
  msPerChar?: number;
  minReadbackMs?: number;
};

const hashDraft = (d: Draft) => JSON.stringify(d, Object.keys(d).sort());

export class CallSession {
  sessionId: string;
  callSid = "";
  from = "";
  state: CallState = "idle";
  lang: Lang = "hi-IN";
  pending: Pending | null = null;
  turns: { role: "caller" | "agent"; text: string; lang?: Lang; at: number }[] = [];
  lastSavedDraftId: string | null = null;
  private deps: Required<Pick<SessionDeps, "now" | "msPerChar" | "minReadbackMs">> & SessionDeps;
  private counter = 0;

  constructor(sessionId: string, deps: SessionDeps) {
    this.sessionId = sessionId;
    this.deps = { now: () => Date.now(), msPerChar: 70, minReadbackMs: 1200, ...deps };
  }

  private emit(e: Omit<DashEvent, "at" | "sessionId">) {
    this.deps.emit?.({ at: this.deps.now(), sessionId: this.sessionId, ...e });
  }

  private say(text: string, lang: Lang, interruptible = true): OutMessage {
    this.turns.push({ role: "agent", text, lang, at: this.deps.now() });
    this.emit({ kind: "agent", text, lang, state: this.state });
    return { type: "text", token: text, last: true, lang, interruptible };
  }

  setup(msg: { callSid?: string; from?: string; connectionType?: string }) {
    this.callSid = msg.callSid ?? this.callSid;
    this.from = msg.from ?? this.from;
    this.emit({ kind: "setup", text: msg.connectionType === "reconnect" ? "reconnect" : "new call", state: this.state });
  }

  /** Move readback_playing -> await_haan once the estimated playback time has passed without an interruption. */
  settle(now = this.deps.now()) {
    const p = this.pending;
    if (this.state === "readback_playing" && p && !p.interrupted && now >= p.endsAt) {
      p.readbackDone = true;
      this.state = "await_haan";
      this.emit({ kind: "state", state: this.state, text: "read-back finished" });
    }
  }

  private startReadback(draft: Draft, lang: Lang, prefix = ""): OutMessage {
    const readback = prefix + confirmationLine(draft, lang);
    const now = this.deps.now();
    const duration = Math.max(this.deps.minReadbackMs, readback.length * this.deps.msPerChar);
    this.counter += 1;
    this.pending = {
      draftId: `${this.sessionId}-${this.counter}`,
      draft,
      hash: hashDraft(draft),
      readback,
      startedAt: now,
      endsAt: now + duration,
      readbackDone: false,
      interrupted: false,
      saved: false,
      unclear: 0,
    };
    this.state = "readback_playing";
    this.emit({ kind: "state", state: this.state, text: readback, detail: { draftId: this.pending.draftId, draft } });
    return this.say(readback, lang, true);
  }

  private dropDraft() {
    this.pending = null;
    this.state = "idle";
  }

  interrupt(_msg: { utteranceUntilInterrupt?: string; durationUntilInterruptMs?: number } = {}) {
    this.emit({ kind: "interrupt", state: this.state });
    if (this.state === "readback_playing" && this.pending) {
      this.pending.interrupted = true;
      this.pending.readbackDone = false;
    }
  }

  dtmf(digit: string): OutMessage[] {
    this.settle();
    if (digit === "0" && this.pending) {
      // Repeat the read-back. Digits never confirm a save.
      return [this.startReadback(this.pending.draft, this.lang)];
    }
    this.emit({ kind: "ignored", text: `dtmf ${digit}`, state: this.state });
    return [];
  }

  hangup() {
    this.dropDraft();
    this.state = "ended";
    this.emit({ kind: "end", state: this.state });
  }

  async prompt(text: string, twilioLang?: string): Promise<OutMessage[]> {
    const started = this.deps.now();
    this.settle(started);
    const heard = prepTranscript(text ?? "");
    const lang = detectLang(heard, this.lang);
    if (heard) this.lang = lang;
    this.turns.push({ role: "caller", text: heard, lang, at: started });
    this.emit({ kind: "caller", text: heard, lang, state: this.state, detail: { twilioLang } });
    const out = await this.route(heard, lang);
    const latency = this.deps.now() - started;
    if (out.length) this.emit({ kind: "state", state: this.state, latencyMs: latency });
    return out;
  }

  private async route(heard: string, lang: Lang): Promise<OutMessage[]> {
    if (!heard) return [];

    // 1. Guard first, in every state.
    const guard = paymentGuard(heard);
    if (guard.blocked) {
      this.dropDraft();
      this.emit({ kind: "refused", text: heard, lang, detail: { reason: guard.reason }, state: this.state });
      return [this.say(lines.refused(lang), lang)];
    }

    // 2. A read-back is still playing (or was cut off): anything heard now is a barge-in.
    if (this.state === "readback_playing" && this.pending) {
      return this.bargeIn(heard, lang);
    }

    // 3. Waiting for haan.
    if (this.state === "await_haan" && this.pending) {
      return this.answerConfirmation(heard, lang);
    }

    // 4. Idle: interpret a new request.
    return this.newRequest(heard, lang);
  }

  private bargeIn(heard: string, lang: Lang): OutMessage[] {
    const p = this.pending!;
    p.interrupted = true;
    p.readbackDone = false;
    const ans = confirmAnswer(heard);
    if (ans.type === "yes") {
      // "haan" spoken over the read-back is not a confirmation. Read it back again in full.
      this.emit({ kind: "ignored", text: "yes during read-back", state: this.state });
      return [this.startReadback(p.draft, lang, lines.interruptedReadback(lang))];
    }
    if (ans.type === "no") {
      this.dropDraft();
      return [this.say(lines.notSaved(lang), lang)];
    }
    if (ans.type === "change") {
      return [this.startReadback(changeDraft(p.draft, ans.value), lang)];
    }
    const next = interpret(heard, this.deps.store.snapshot());
    if (next.type === "confirm") return [this.startReadback(next.draft, lang)];
    // Unclear barge-in: repeat the read-back.
    return [this.startReadback(p.draft, lang)];
  }

  private async answerConfirmation(heard: string, lang: Lang): Promise<OutMessage[]> {
    const p = this.pending!;
    const ans = confirmAnswer(heard);
    if (ans.type === "yes") return this.saveGate(p, lang);
    if (ans.type === "no") {
      this.dropDraft();
      return [this.say(lines.notSaved(lang), lang)];
    }
    if (ans.type === "change") {
      return [this.startReadback(changeDraft(p.draft, ans.value), lang)];
    }
    const next = interpret(heard, this.deps.store.snapshot());
    if (next.type === "confirm") return [this.startReadback(next.draft, lang)];
    p.unclear += 1;
    if (p.unclear >= 2) {
      this.dropDraft();
      return [this.say(lines.dropped(lang), lang)];
    }
    return [this.say(lines.askAgain(lang) + " " + p.readback, lang)];
  }

  /** The ONLY path that writes the ledger. */
  private async saveGate(p: Pending, lang: Lang): Promise<OutMessage[]> {
    const ok =
      this.pending === p &&
      this.state === "await_haan" &&
      p.readbackDone === true &&
      p.interrupted === false &&
      p.hash === hashDraft(p.draft) &&
      p.saved === false &&
      this.lastSavedDraftId !== p.draftId;
    if (!ok) {
      this.emit({ kind: "ignored", text: "save gate refused", state: this.state });
      return [this.startReadback(p.draft, lang)];
    }
    p.saved = true;
    this.lastSavedDraftId = p.draftId;
    const store = this.deps.store;
    store.apply(p.draft, lang, this.deps.now());
    const detail = this.describeSaved(p.draft, lang);
    this.dropDraft();
    this.emit({ kind: "saved", text: detail, lang, detail: { draftId: p.draftId, draft: p.draft }, state: this.state });

    let sms: SmsResult = { status: "skipped" };
    if (canText(this.from)) {
      try {
        sms = await this.deps.sms.send(this.from, smsText(store.snapshot().shopName, detail, new Date(this.deps.now())));
      } catch (err) {
        sms = { status: "failed", error: String(err) };
      }
    }
    this.emit({ kind: "sms", text: sms.status, detail: { ...sms, to: undefined } });
    const tail = sms.status === "sent" ? " " + lines.smsSent(lang) : sms.status === "failed" ? " " + lines.smsFailed(lang) : "";
    return [this.say(lines.saved(lang, detail) + tail, lang)];
  }

  private describeSaved(d: Draft, lang: Lang): string {
    const snap = this.deps.store.snapshot();
    if (d.kind === "udhaar" || d.kind === "payment") {
      const c = snap.customers.find((x) => x.id === d.customerId) ?? [...snap.customers].reverse().find((x) => x.name === d.customerName);
      const bal = c ? customerBalance(c.id, snap.entries) : d.amount;
      const what = d.kind === "udhaar"
        ? lang === "bn-IN" ? "taka udhar" : lang === "en-IN" ? "rupees credit" : "rupaye udhaar"
        : lang === "bn-IN" ? "taka ferot" : lang === "en-IN" ? "rupees received" : "rupaye wapas";
      const balWord =
        bal < 0
          ? lang === "bn-IN" ? `${-bal} taka beshi joma ache.` : lang === "en-IN" ? `${-bal} rupees in advance.` : `${-bal} rupaye advance jama hai.`
          : lang === "bn-IN" ? `Baki ${bal} taka.` : lang === "en-IN" ? `Balance ${bal} rupees.` : `Baaki ${bal} rupaye.`;
      return `${d.customerName}: ${d.amount} ${what}. ${balWord}`;
    }
    if (d.kind === "stock_in" || d.kind === "stock_out") return `${d.itemName} ${d.qty} ${d.unit}`;
    if (d.kind === "undo") return lang === "en-IN" ? `Removed: ${d.summary}` : `Hataya: ${d.summary}`;
    if (d.kind === "correct") return `${d.customerName}: ${d.from} -> ${d.to}`;
    return "";
  }

  private newRequest(heard: string, lang: Lang): OutMessage[] {
    const snap = this.deps.store.snapshot();
    const r: Interpretation = interpret(heard, snap);
    switch (r.type) {
      case "confirm":
        return [this.startReadback(r.draft, lang)];
      case "query_balance":
        return [this.say(lines.balance(lang, r.name, String(balanceFor(r.customerId, snap))), lang)];
      case "query_dues": {
        const debtors = snap.customers
          .map((c) => ({ name: c.name, bal: customerBalance(c.id, snap.entries) }))
          .filter((x) => x.bal > 0)
          .sort((a, b) => b.bal - a.bal);
        const text = debtors.length
          ? debtors.map((d) => `${d.name} ${d.bal}`).join(", ")
          : lang === "en-IN" ? "Nobody owes money." : "Kisi ka udhaar baaki nahi hai.";
        return [this.say(text, lang)];
      }
      case "briefing":
      case "query_top": {
        const debtors = snap.customers
          .map((c) => ({ name: c.name, bal: customerBalance(c.id, snap.entries) }))
          .filter((x) => x.bal > 0);
        const total = debtors.reduce((s, d) => s + d.bal, 0);
        return [this.say(lang === "en-IN" ? `${debtors.length} customers owe ${total} rupees in total.` : `${debtors.length} customers ka kul ${total} rupaye baaki hai.`, lang)];
      }
      case "unknown_customer":
        return [this.say(lines.unknownCustomer(lang, r.name), lang)];
      case "nothing_to_undo":
        return [this.say(lines.nothingToUndo(lang), lang)];
      case "yes":
        // A yes with nothing read back never saves anything.
        this.emit({ kind: "ignored", text: "yes with no open read-back", state: this.state });
        return [this.say(lines.greet(lang), lang)];
      case "pick-customer":
        return [this.say(r.options.map((o) => o.name).join(lang === "en-IN" ? " or " : " ya ") + "?", lang)];
      default:
        return [this.say(lang === "bn-IN" ? "Abar bolun?" : lang === "en-IN" ? "Please say that again." : "Dobara boliye?", lang)];
    }
  }
}

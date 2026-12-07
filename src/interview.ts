import { confirmAnswer } from "./interpret";
import { formatNum } from "./money";
import { findAmounts } from "./parser/numbers";
import { normalize, tokenize } from "./parser/normalize";
import { titleName } from "./parser/parse";
import type { Lang } from "./types";

/**
 * Spoken setup interview. Answers stay in memory until the shopkeeper says
 * haan on the draft. Nothing here writes to the khata.
 */

export type TrackMethod = "diary" | "memory" | "whatsapp" | "other";
export type Pain = "debt" | "stock" | "memory" | "time" | "other";
export type Debt = { name: string; amount: number };

export type InterviewDraft = {
  shopName: string;
  proposedShop?: string;
  items: string[];
  proposedItems?: string[];
  debts: Debt[];
  pendingDebt?: Debt;
  track?: TrackMethod;
  pain?: Pain;
};

export type InterviewPhase =
  | "welcome"
  | "shop"
  | "confirm-shop"
  | "sells"
  | "confirm-sells"
  | "owes"
  | "confirm-debt"
  | "more-debt"
  | "track"
  | "pain"
  | "draft"
  | "done"
  | "cancelled";

export type InterviewState = {
  phase: InterviewPhase;
  draft: InterviewDraft;
};

export type InterviewEvent = { type: "hear"; text: string } | { type: "yes" } | { type: "no" } | { type: "skip" };

const CONFIRM = new Set<InterviewPhase>(["confirm-shop", "confirm-sells", "confirm-debt", "draft"]);

const NAME_STOP = new Set([
  "ka", "ke", "ki", "ko", "ne", "pe", "par", "mein", "me", "se", "ka", "rupaye", "rupee", "rupees",
  "taka", "baki", "baaki", "udhaar", "hai", "hain", "rakhta", "rakhti", "rakhte", "paisa", "wala",
  "wale", "dena", "dene", "the", "a", "an", "of", "for", "owes", "has", "due", "baaki",
]);

const ITEM_STOP = new Set([
  "main", "hum", "i", "we", "bechta", "bechte", "bechti", "bech", "hoon", "hu", "hain", "hai",
  "sell", "selling", "sold", "sirf", "bas", "samaan", "saman", "maal", "cheez", "cheezein",
  "jaise", "like", "aur", "and", "va", "ebong", "the", "a", "an", "some", "items", "item",
  "bikta", "bikte", "only", "just", "raha", "rahe", "rahti", "ho", "hum",
]);

function L(lang: Lang, hi: string, bn: string, en: string): string {
  if (lang === "en-IN") return en;
  if (lang === "bn-IN") return bn;
  return hi;
}

export function freshInterview(shopName: string): InterviewState {
  return { phase: "welcome", draft: { shopName: shopName || "Meri dukaan", items: [], debts: [] } };
}

export function isConfirmPhase(phase: InterviewPhase): boolean {
  return CONFIRM.has(phase);
}

export function interviewProgress(phase: InterviewPhase): { step: number; total: number } {
  const step: Record<InterviewPhase, number> = {
    welcome: 1,
    shop: 2,
    "confirm-shop": 2,
    sells: 3,
    "confirm-sells": 3,
    owes: 4,
    "confirm-debt": 4,
    "more-debt": 4,
    track: 5,
    pain: 6,
    draft: 7,
    done: 7,
    cancelled: 1,
  };
  return { step: step[phase], total: 7 };
}

export function interviewSay(state: InterviewState, lang: Lang): string {
  const d = state.draft;
  switch (state.phase) {
    case "welcome":
      return L(
        lang,
        "Namaste! Main Voice Khata hoon. Main aapki dukaan ka khata aapke saath banaunga. Aap bas boliye, mic dobara dabane ki zarurat nahi. Chaliye?",
        "Nomoskar! Ami Voice Khata. Ami apnar dokaner khata apnar sathe banabo. Apni shudhu bolun, mic barbar chhon nahi. Cholun?",
        "Hello! I am Voice Khata. I will set up your shop khata with you. Just speak. You do not need to tap the mic again. Shall we start?",
      );
    case "shop":
      return L(
        lang,
        "Aapki dukaan ka naam kya hai? Jaise Lakshmi Kirana.",
        "Apnar dokaner naam ki? Jemon Lakshmi Kirana.",
        "What is your shop called? For example, Lakshmi Kirana.",
      );
    case "confirm-shop":
      return L(
        lang,
        `Maine suna: ${d.proposedShop}. Sahi hai?`,
        `Ami shunechhi: ${d.proposedShop}. Thik?`,
        `I heard ${d.proposedShop}. Is that right?`,
      );
    case "sells":
      return L(
        lang,
        "Aap kya bechte hain? Do teen cheezein boliye. Jaise maggi, atta, doodh.",
        "Apni ki bikri koren? Duto tinte jinish bolun. Jemon maggi, atta, doodh.",
        "What do you sell? Say two or three things. For example maggi, atta, milk.",
      );
    case "confirm-sells":
      return L(
        lang,
        `Maine suna aap ${list(d.proposedItems ?? [])} bechte hain. Sahi hai?`,
        `Ami shunechhi apni ${list(d.proposedItems ?? [])} bikri koren. Thik?`,
        `I heard you sell ${list(d.proposedItems ?? [])}. Is that right?`,
      );
    case "owes":
      return L(
        lang,
        "Kaun aapka paisa rakhta hai? Naam aur kitna. Jaise Ramesh ka 2400. Agar koi nahi, to koi nahi boliye.",
        "Ke apnar taka rakhe? Naam ar koto. Jemon Ramesh 2400. Keu na thakle koi nahi bolun.",
        "Who owes you money? Name and amount. For example Ramesh 2400. If nobody, say nobody.",
      );
    case "confirm-debt": {
      const debt = d.pendingDebt;
      const who = debt ? `${debt.name} ka ${formatNum(debt.amount)}` : "";
      return L(
        lang,
        `${who} udhaar. Sahi hai?`,
        `${who} udhar. Thik?`,
        `${debt?.name ?? ""} owes ${formatNum(debt?.amount ?? 0)} rupees. Is that right?`,
      );
    }
    case "more-debt":
      return L(
        lang,
        "Aur koi paisa rakhta hai? Naam aur rashi boliye, ya bas itna hi.",
        "Ar keu taka rakhe? Naam ar taka bolun, ba bas itna hi.",
        "Does anyone else owe you? Say a name and amount, or say that is all.",
      );
    case "track":
      return L(
        lang,
        "Udhaar aaj kaise likhte hain? Diary, yaad, ya WhatsApp?",
        "Udhar aj kivabe likhen? Diary, yaad, na WhatsApp?",
        "How do you track credit today? A diary, memory, or WhatsApp?",
      );
    case "pain":
      return L(
        lang,
        `${trackAck(d.track, lang)} Sabse badi pareshani kya hai? Paisa yaad nahi rehta, stock khatam, ya time?`,
        `${trackAck(d.track, lang)} Sabcheye boro asubidha ki? Taka mone thake na, stock sesh, na time?`,
        `${trackAck(d.track, lang)} What hurts most? Forgetting money, stock running out, or time?`,
      );
    case "draft":
    case "done":
      return draftLine(d, lang);
    default:
      return "";
  }
}

export function interviewExamples(state: InterviewState, lang: Lang): string[] {
  if (isConfirmPhase(state.phase)) return [];
  const hi = lang !== "en-IN";
  switch (state.phase) {
    case "welcome":
      return [hi ? "Aage badho" : "Let's start"];
    case "shop":
      return ["Lakshmi Kirana", "Gupta Stores"];
    case "sells":
      return ["Maggi, atta, doodh", hi ? "Sirf kirana" : "Only groceries"];
    case "owes":
      return ["Ramesh ka 2400", hi ? "Koi nahi" : "Nobody"];
    case "more-debt":
      return ["Sharma ji paanch sau", hi ? "Bas itna hi" : "That is all"];
    case "track":
      return [hi ? "Diary mein" : "In a diary", hi ? "Yaad se" : "From memory", "WhatsApp pe"];
    case "pain":
      return [hi ? "Paisa yaad nahi rehta" : "I forget who owes me", hi ? "Stock khatam ho jata hai" : "Stock runs out"];
    default:
      return [];
  }
}

/** One step of the interview. Confirm phases ignore anything that is not haan, nahi, or a corrected amount. */
export function reduceInterview(state: InterviewState, event: InterviewEvent): InterviewState {
  if (state.phase === "done" || state.phase === "cancelled") return state;
  if (isConfirmPhase(state.phase)) return reduceConfirm(state, event);
  if (event.type === "yes") return advance(state);
  if (event.type === "no" || event.type === "skip") return skip(state);
  return hearQuestion(state, event.text);
}

function reduceConfirm(state: InterviewState, event: InterviewEvent): InterviewState {
  const answer =
    event.type === "yes" ? { type: "yes" as const } : event.type === "no" || event.type === "skip" ? { type: "no" as const } : confirmAnswer(event.text);
  if (answer.type === "other") return state;
  if (answer.type === "change" && state.phase === "confirm-debt" && state.draft.pendingDebt) {
    return { ...state, draft: { ...state.draft, pendingDebt: { ...state.draft.pendingDebt, amount: answer.value } } };
  }
  if (answer.type === "change") return state;
  if (answer.type === "no") return rejectConfirm(state);
  return acceptConfirm(state);
}

function acceptConfirm(state: InterviewState): InterviewState {
  const d = state.draft;
  if (state.phase === "confirm-shop" && d.proposedShop) {
    return { phase: "sells", draft: { ...d, shopName: d.proposedShop, proposedShop: undefined } };
  }
  if (state.phase === "confirm-sells" && d.proposedItems) {
    return { phase: "owes", draft: { ...d, items: d.proposedItems, proposedItems: undefined } };
  }
  if (state.phase === "confirm-debt" && d.pendingDebt) {
    return { phase: "more-debt", draft: { ...d, debts: [...d.debts, d.pendingDebt], pendingDebt: undefined } };
  }
  if (state.phase === "draft") return { ...state, phase: "done" };
  return state;
}

function rejectConfirm(state: InterviewState): InterviewState {
  const d = state.draft;
  if (state.phase === "confirm-shop") return { phase: "shop", draft: { ...d, proposedShop: undefined } };
  if (state.phase === "confirm-sells") return { phase: "sells", draft: { ...d, proposedItems: undefined } };
  if (state.phase === "confirm-debt") return { phase: "owes", draft: { ...d, pendingDebt: undefined } };
  if (state.phase === "draft") return { phase: "shop", draft: { ...d, proposedShop: undefined, proposedItems: undefined, pendingDebt: undefined } };
  return state;
}

function advance(state: InterviewState): InterviewState {
  if (state.phase === "welcome") return { ...state, phase: "shop" };
  if (state.phase === "more-debt") return { ...state, phase: "owes" };
  return state;
}

function skip(state: InterviewState): InterviewState {
  switch (state.phase) {
    case "welcome":
      return { ...state, phase: "cancelled" };
    case "shop":
    case "confirm-shop":
      return { phase: "sells", draft: { ...state.draft, proposedShop: undefined } };
    case "sells":
    case "confirm-sells":
      return { phase: "owes", draft: { ...state.draft, proposedItems: undefined } };
    case "owes":
    case "confirm-debt":
    case "more-debt":
      return { phase: "track", draft: { ...state.draft, pendingDebt: undefined } };
    case "track":
      return { ...state, phase: "pain" };
    case "pain":
      return { ...state, phase: "draft" };
    default:
      return state;
  }
}

function hearQuestion(state: InterviewState, text: string): InterviewState {
  const cleaned = normalize(text).trim();
  if (!cleaned) return state;
  if (state.phase === "welcome") {
    if (isNo(cleaned) && !isStart(cleaned)) return { ...state, phase: "cancelled" };
    if (isStart(cleaned) || isSkipPhrase(cleaned)) return { ...state, phase: "shop" };
    const earlyName = parseShopName(text);
    if (earlyName) return { phase: "confirm-shop", draft: { ...state.draft, proposedShop: earlyName } };
    return { ...state, phase: "shop" };
  }
  if (isSkipPhrase(cleaned) || (state.phase !== "owes" && state.phase !== "more-debt" && isNo(cleaned) && cleaned.split(/\s+/).length < 3)) {
    return skip(state);
  }
  if (state.phase === "shop") {
    const name = parseShopName(text);
    if (!name) return state;
    return { phase: "confirm-shop", draft: { ...state.draft, proposedShop: name } };
  }
  if (state.phase === "sells") {
    const items = parseItems(text);
    if (!items.length) return state;
    return { phase: "confirm-sells", draft: { ...state.draft, proposedItems: items } };
  }
  if (state.phase === "owes" || state.phase === "more-debt") {
    if (isNobody(cleaned)) return { phase: "track", draft: { ...state.draft, pendingDebt: undefined } };
    const debt = parseDebt(text);
    if (debt === "none") return { phase: "track", draft: { ...state.draft, pendingDebt: undefined } };
    if (!debt || "need" in debt) return state;
    return { phase: "confirm-debt", draft: { ...state.draft, pendingDebt: debt } };
  }
  if (state.phase === "track") {
    const track = parseTrack(text);
    if (!track) return skip(state);
    return { phase: "pain", draft: { ...state.draft, track } };
  }
  if (state.phase === "pain") {
    const pain = parsePain(text);
    return { phase: "draft", draft: { ...state.draft, pain: pain ?? "other" } };
  }
  return state;
}

export function parseShopName(text: string): string | null {
  let n = normalize(text).trim();
  if (!n || isSkipPhrase(n) || isNobody(n)) return null;
  const answer = confirmAnswer(text);
  if (answer.type === "yes" || answer.type === "no") return null;
  n = n.replace(/^(meri|hamari|my|our)\s+/, "");
  n = n.replace(/^(dukaan|dukan|shop|store)\s+(ka\s+)?(naam\s+)?((hai|is|hain)\s+)?/, "");
  n = n.replace(/^(naam|name|is)\s+(hai|is|hain\s+)?/, "");
  n = n.replace(/^(hai|hain|is)\s+/, "");
  n = n.replace(/\s+(hai|hain|is)$/, "");
  const tokens = tokenize(n).filter((t) => !["hai", "hain", "ka", "ki", "ke", "naam", "name", "meri", "hamari", "the"].includes(t));
  if (!tokens.length || tokens.length > 4) return null;
  if (tokens.some((t) => ["udhaar", "payment", "stock", "briefing", "undo"].includes(t))) return null;
  return titleName(tokens);
}

export function parseItems(text: string): string[] {
  const n = normalize(text);
  if (!n.trim() || isSkipPhrase(n) || isNobody(n)) return [];
  const parts = n.split(/\s*,\s*|\s+aur\s+|\s+and\s+|\s+va\s+|\s+ebong\s+/);
  const items: string[] = [];
  for (const part of parts) {
    const tokens = tokenize(part).filter((t) => !ITEM_STOP.has(t) && !/^\d+$/.test(t));
    const chunks = collapseShort(tokens);
    for (const chunk of chunks) {
      if (!items.includes(chunk)) items.push(chunk);
    }
  }
  return items.slice(0, 6);
}

export function parseDebt(text: string): Debt | { need: "amount" | "name" } | "none" {
  const normalized = normalize(text).trim();
  if (!normalized) return { need: "name" };
  if (isNobody(normalized) || isSkipPhrase(normalized)) return "none";
  const tokens = tokenize(normalized);
  const spans = findAmounts(tokens);
  if (!spans.length) {
    const name = nameFrom(tokens, new Set());
    return name ? { need: "amount" } : { need: "name" };
  }
  const span = spans[0];
  const consumed = new Set<number>();
  for (let i = span.start; i < span.end; i += 1) consumed.add(i);
  const name = nameFrom(tokens, consumed);
  if (!name) return { need: "name" };
  if (span.value <= 0) return { need: "amount" };
  return { name, amount: span.value };
}

export function parseTrack(text: string): TrackMethod | null {
  const n = normalize(text);
  if (!n.trim() || isSkipPhrase(n)) return null;
  if (/whatsapp|whats app|phone|message|msg/.test(n)) return "whatsapp";
  if (/yaad|dimag|dimaag|memory|sar se|mann/.test(n)) return "memory";
  if (/diary|register|copy|notebook|kitab|khata|hisaab|hisab|paper|likh/.test(n)) return "diary";
  return "other";
}

export function parsePain(text: string): Pain | null {
  const n = normalize(text);
  if (!n.trim() || isSkipPhrase(n)) return null;
  if (/stock|samaan|saman|khatam|maal|inventory/.test(n)) return "stock";
  if (/paisa|udhaar|baki|baaki|wasool|reminder|payment|debt/.test(n)) return "debt";
  if (/yaad|bhool|bhul|forget|memory/.test(n)) return "memory";
  if (/time|busy|fursat|jaldi|samay/.test(n)) return "time";
  return "other";
}

function nameFrom(tokens: string[], consumed: Set<number>): string | null {
  const raw = tokens.filter((t, i) => !consumed.has(i) && !NAME_STOP.has(t) && /^[a-z][a-z'-]{1,}$/.test(t));
  if (!raw.some((t) => t !== "ji" && t !== "bhai")) return null;
  return titleName(raw);
}

function collapseShort(tokens: string[]): string[] {
  const out: string[] = [];
  for (const token of tokens) {
    if (token.length === 1 && out.length) {
      const prev = out[out.length - 1];
      out[out.length - 1] = `${prev}-${token.toUpperCase()}`;
      continue;
    }
    if (/^[a-z][a-z'-]{1,}$/.test(token)) out.push(titleName([token]));
  }
  return out;
}

function isSkipPhrase(text: string): boolean {
  const n = text.replace(/[?.!]/g, "").trim();
  return /^(skip|baad mein|baad me|pata nahi|nahi pata|rehne do|chhodo|chod do|chodo|later|next|aage badho|bas itna hi|bas itna|itna hi|that is all|that's all)$/.test(n);
}

function isNobody(text: string): boolean {
  const n = text.replace(/[?.!]/g, "").trim();
  return /^(koi nahi|koi nahin|koi nahi hai|nobody|no one|none|no one owes|aur nahi)$/.test(n);
}

function isNo(text: string): boolean {
  return /^(nahi|no|nope|na|nah)$/.test(text.trim());
}

function isStart(text: string): boolean {
  return /aage|start|chaliye|shuru|yes|haan/.test(text);
}

function list(items: string[]): string {
  if (items.length <= 1) return items[0] ?? "";
  return `${items.slice(0, -1).join(", ")} aur ${items[items.length - 1]}`;
}

function trackAck(track: TrackMethod | undefined, lang: Lang): string {
  if (track === "diary") return L(lang, "Aap diary mein likhte hain. ", "Apni diary te likhen. ", "You write it in a diary. ");
  if (track === "memory") return L(lang, "Aap yaad se chalate hain. ", "Apni mone rekhe cholen. ", "You keep it in memory. ");
  if (track === "whatsapp") return L(lang, "Aap WhatsApp pe rakhte hain. ", "Apni WhatsApp e rakhen. ", "You keep it on WhatsApp. ");
  if (track === "other") return L(lang, "Theek hai. ", "Thik ache. ", "Okay. ");
  return "";
}

export function draftLine(draft: InterviewDraft, lang: Lang): string {
  const items = draft.items.length ? list(draft.items) : L(lang, "koi samaan nahi bataya", "kono jinish bolen ni", "no items yet");
  const debts = draft.debts.length
    ? draft.debts.map((d) => `${d.name} ${formatNum(d.amount)}`).join(", ")
    : L(lang, "koi udhaar nahi", "kono udhar nei", "no credit yet");
  const track = trackAck(draft.track, lang).trim();
  return L(
    lang,
    `Main yeh khata banaunga. Dukaan ${draft.shopName}. Samaan: ${items}. Udhaar: ${debts}. ${track} Bana doon?`,
    `Ami ei khata banabo. Dokan ${draft.shopName}. Jinish: ${items}. Udhar: ${debts}. ${track} Banabo?`,
    `I will create this khata. Shop ${draft.shopName}. Items: ${items}. Credit: ${debts}. ${track} Shall I save it?`,
  );
}

export function interviewSavedLine(draft: InterviewDraft, lang: Lang): string {
  const extra =
    draft.pain === "stock"
      ? L(lang, " Pehle stock dekhte hain.", " Age stock dekhi.", " Let's look at stock first.")
      : L(lang, " Ab main agla kaam bataunga.", " Ekhon ami porer kaj bolbo.", " I will tell you the next step.");
  return L(lang, `Khata bana diya. ${draft.shopName} taiyaar hai.`, `Khata banie diyechhi. ${draft.shopName} taiyar.`, `${draft.shopName} is ready.`) + extra;
}

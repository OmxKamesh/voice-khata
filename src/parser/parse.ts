import { normalize, tokenize } from "./normalize";
import { findAmounts, type AmountSpan } from "./numbers";

export type Intent =
  | "yes"
  | "no"
  | "undo"
  | "briefing"
  | "query_top"
  | "query_dues"
  | "query_balance"
  | "correct"
  | "udhaar"
  | "payment"
  | "stock_in"
  | "stock_out"
  | "low_confidence";

export type ParseResult = {
  intent: Intent;
  confidence: number;
  amount?: number;
  amounts: number[];
  name?: string;
  note?: string;
  item?: string;
  qty?: number;
  unit?: string;
  direction?: "in" | "out";
  missing: string[];
  transcript: string;
  normalized: string;
};

const YES = new Set([
  "haan",
  "ha",
  "yes",
  "yeah",
  "yep",
  "ok",
  "okay",
  "theek",
  "theek hai",
  "sahi",
  "sahi hai",
  "bilkul",
  "ji",
]);

const NO = new Set(["nahi", "no", "nope", "na", "galat", "cancel"]);

const UNITS = new Set(["carton", "packet", "kilo", "piece", "litre", "liter", "dozen", "bottle", "peti", "daba", "box"]);

const IN_VERBS = new Set(["aaya", "aaye", "aayi", "aya", "eseche", "elo", "jodo", "jod", "came", "received", "added", "add", "kharida"]);
const OUT_VERBS = new Set(["bik", "biki", "bike", "bika", "becha", "bech", "sold", "khatam", "nikla", "gaya", "gayi", "out"]);

const PAYMENT_WORDS = new Set(["wapas", "lautaye", "lautaya", "chukaya", "chukaye", "returned", "diye", "diya", "jama", "wasool", "paid", "pay", "dilo", "diyeche"]);

const NAME_STOP = new Set([
  "udhaar", "likh", "kar", "de", "dena", "diye", "diya", "pay", "paid", "payment", "jama",
  "wasool", "mila", "mile", "kiye", "kiya", "hai", "hain", "ka", "ke", "ki", "ko", "ne",
  "pe", "par", "mein", "me", "se", "tak", "rupaye", "taka", "tk", "samaan", "maal", "for",
  "add", "of", "the", "to", "on", "please", "a", "an", "in", "out", "stock", "packet",
  "kilo", "piece", "aaya", "aaye", "aayi", "bika", "becha", "khatam", "came", "sold",
  "jodo", "jod", "undo", "nahi", "tha", "thi", "amount", "correct", "badal", "record",
  "baki", "kaun", "kitna", "koto", "kya", "sabse", "zyada", "hafte", "hisaab", "sunao",
  "bolo", "subah", "morning", "briefing", "who", "owes", "money", "what", "most", "this",
  "week", "selling", "top", "paise", "dene", "wale", "wala", "entry", "pichla", "pichli",
  "last", "and", "aur", "hua", "bikri", "sobcheye", "aaj", "kal", "is", "mein", "received",
  "packets", "owe", "does", "much", "how", "rupee", "rupees", "credit", "into", "my",
  "kiya", "kiye", "gaya", "gayi", "nikla", "bech", "sold", "came", "litre", "liter",
  "bottle", "dozen", "box", "peti", "daba", "unit", "qty", "quantity",
  "wapas", "galat", "galti", "wrong", "wali", "kiska", "kiske", "kinka", "kinke", "paisa", "saman",
  "carton", "lautaye", "lautaya", "chukaya", "chukaye", "returned", "delete", "remove", "bik", "biki",
]);

const PARTICLES = new Set(["ko", "ne", "pe", "par", "for"]);

function titleWord(word: string): string {
  if (word === "ji" || word === "bhai" || word === "ben") return word;
  if (word.includes("-")) return word.split("-").map(titleWord).join("-");
  return word.charAt(0).toUpperCase() + word.slice(1);
}

export function titleName(words: string[]): string {
  return words.map(titleWord).join(" ");
}

function isNameToken(token: string): boolean {
  if (NAME_STOP.has(token) || UNITS.has(token) || IN_VERBS.has(token) || OUT_VERBS.has(token)) return false;
  if (token === "ji" || token === "bhai") return true;
  return /^[a-z][a-z'-]{1,}$/.test(token);
}

function consumedSet(spans: AmountSpan[]): Set<number> {
  const set = new Set<number>();
  for (const span of spans) {
    for (let i = span.start; i < span.end; i += 1) set.add(i);
  }
  return set;
}

function extractNameAndNote(tokens: string[], spans: AmountSpan[]): { name?: string; note?: string } {
  const consumed = consumedSet(spans);
  const noteIdx = new Set<number>();
  let note: string | undefined;
  for (let i = 0; i < tokens.length - 1; i += 1) {
    if ((tokens[i] === "ka" || tokens[i] === "ki" || tokens[i] === "of") && !consumed.has(i + 1)) {
      const word = tokens[i + 1];
      if (isNameToken(word) && word !== "ji" && word !== "bhai") {
        note = word;
        noteIdx.add(i + 1);
      }
    }
  }

  for (let i = 0; i < tokens.length; i += 1) {
    if (!PARTICLES.has(tokens[i])) continue;
    const parts: string[] = [];
    for (let j = i - 1; j >= 0; j -= 1) {
      if (consumed.has(j) || noteIdx.has(j)) break;
      if (isNameToken(tokens[j])) parts.unshift(tokens[j]);
      else break;
    }
    if (parts.length) return { name: titleName(parts), note: note ? titleName([note]) : undefined };
  }

  const leftovers = tokens.filter((t, i) => !consumed.has(i) && !noteIdx.has(i) && isNameToken(t));
  if (leftovers.length) {
    return { name: titleName(leftovers), note: note ? titleName([note]) : undefined };
  }
  return { note: note ? titleName([note]) : undefined };
}

function extractItem(tokens: string[], spans: AmountSpan[]): { item?: string; unit?: string } {
  const consumed = consumedSet(spans);
  let unit: string | undefined;
  const parts: string[] = [];
  for (let i = 0; i < tokens.length; i += 1) {
    const t = tokens[i];
    if (UNITS.has(t)) {
      unit = t === "liter" ? "litre" : t;
      continue;
    }
    if (consumed.has(i)) continue;
    if (NAME_STOP.has(t) || IN_VERBS.has(t) || OUT_VERBS.has(t) || t === "ji") continue;
    if (/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(t)) parts.push(t);
  }
  return { item: parts.length ? titleName(parts) : undefined, unit };
}

function moneyAmount(spans: AmountSpan[]): number | undefined {
  const money = spans.filter((s) => !s.next || !UNITS.has(s.next));
  const pool = money.length ? money : spans;
  return pool.length ? pool[pool.length - 1].value : undefined;
}

function qtyAmount(spans: AmountSpan[]): { qty?: number; unit?: string } {
  const withUnit = spans.find((s) => s.next && UNITS.has(s.next));
  if (withUnit && withUnit.next) {
    return { qty: withUnit.value, unit: withUnit.next === "liter" ? "litre" : withUnit.next };
  }
  if (spans.length === 1) return { qty: spans[0].value, unit: undefined };
  return {};
}

function base(transcript: string, normalized: string, amounts: number[]): Omit<ParseResult, "intent" | "confidence" | "missing"> {
  return { amounts, transcript, normalized };
}

export function parseUtterance(transcript: string): ParseResult {
  const raw = transcript.trim();
  const normalized = normalize(raw);
  const tokens = tokenize(normalized);
  const spans = findAmounts(tokens);
  const amounts = spans.map((s) => s.value);

  const empty = (intent: Intent, confidence: number, extra: Partial<ParseResult> = {}, missing: string[] = []): ParseResult => ({
    intent,
    confidence,
    amounts,
    transcript: raw,
    normalized,
    missing,
    ...extra,
  });

  if (!normalized) return empty("low_confidence", 0.1);

  if (YES.has(normalized)) return empty("yes", 0.95);
  if (NO.has(normalized)) return empty("no", 0.95);
  if (normalized === "undo" || (tokens.includes("undo") && !amounts.length)) return empty("undo", 0.95);

  const question = /\b(kaun|kitna|koto|kya|who|what|sabse|sobcheye)\b/.test(normalized);

  if (/\b(kitna|koto|how much)\b/.test(normalized) && /\b(baki|udhaar|owe|owes|taka|rupaye)\b/.test(normalized)) {
    const { name } = extractNameAndNote(tokens, spans);
    return empty("query_balance", name ? 0.9 : 0.7, { name }, name ? [] : ["customer"]);
  }

  if (/\b(kaun|who|kader|kiska|kiske|kinka|kinke)\b/.test(normalized) && /\b(baki|udhaar|paise|paisa|owe|owes|dene|taka|money|due|dues)\b/.test(normalized)) {
    return empty("query_dues", 0.9);
  }
  if (normalized === "who owes" || normalized === "who owes money") return empty("query_dues", 0.9);

  if (
    /\b(sabse zyada|top sell|best sell|most sold|what sold|sobcheye)\b/.test(normalized) ||
    (/\b(is hafte|this week)\b/.test(normalized) && /\b(bika|bikri|sold|sell)\b/.test(normalized)) ||
    /\btop selling\b/.test(normalized)
  ) {
    return empty("query_top", 0.9);
  }

  if (
    /\b(morning briefing|subah ka hisaab|aaj ka hisaab|ajker hisaab|hisaab sunao|hisaab bolo)\b/.test(normalized) ||
    /\bbriefing\b/.test(normalized) ||
    (/\bsubah\b/.test(normalized) && /\b(sunao|bolo|batao|report)\b/.test(normalized)) ||
    normalized === "morning" ||
    (/\bhisaab\b/.test(normalized) && /\b(sunao|bolo|subah|morning|aaj)\b/.test(normalized))
  ) {
    return empty("briefing", 0.9);
  }

  const correctByReplace = /\bnahi\b/.test(normalized) && /\btha\b/.test(normalized) && amounts.length > 0;
  const correctByKar =
    /\bkar\b/.test(normalized) &&
    !/\blik(h)?\b/.test(normalized) &&
    /\b(udhaar|amount|baki)\b/.test(normalized) &&
    amounts.length > 0;
  const correctWord = /^(correct|badal|sudharo)\b/.test(normalized) || /\bcorrection\b/.test(normalized);
  const correctByGalat = /\b(galat|galti|wrong)\b/.test(normalized) && amounts.length > 0;
  const correctLast = /\b(last|pichli|pichla|entry)\b/.test(normalized) && /\b(kar|nahi|change|tha)\b/.test(normalized) && amounts.length > 0;

  if (correctByReplace || correctByKar || correctWord || correctByGalat || correctLast) {
    const amount = amounts[amounts.length - 1];
    const { name } = extractNameAndNote(tokens, spans);
    const missing = amount === undefined ? ["amount"] : [];
    return empty("correct", 0.85, { amount, name }, missing);
  }

  const hasUdhaar = /\budhaar\b/.test(normalized) || (/\bbaki\b/.test(normalized) && !question && /\b(likh|udhaar)\b/.test(normalized));
  const hasLikh = /\blik(h)?\b/.test(normalized);
  const hasPayment = [...PAYMENT_WORDS].some((w) => normalized.split(" ").includes(w));
  const stockVerbIn = tokens.some((t) => IN_VERBS.has(t));
  const stockVerbOut = tokens.some((t) => OUT_VERBS.has(t) || t === "bikri");
  const hasUnit = tokens.some((t) => UNITS.has(t));
  const mentionsStock = /\bstock\b/.test(normalized);

  const moneyIntent = hasUdhaar || (hasLikh && !stockVerbIn && !stockVerbOut) || (hasPayment && !hasUnit);

  if (moneyIntent && !(stockVerbIn || stockVerbOut) || (moneyIntent && !hasUnit)) {
    const kind: Intent = hasUdhaar || hasLikh ? "udhaar" : "payment";
    const amount = moneyAmount(spans);
    const { name, note } = extractNameAndNote(tokens, spans);
    const missing: string[] = [];
    if (!name) missing.push("customer");
    if (amount === undefined) missing.push("amount");
    const confidence = 0.55 + (name ? 0.2 : 0) + (amount !== undefined ? 0.2 : 0);
    return empty(kind, confidence, { amount, name, note }, missing);
  }

  if (stockVerbIn || stockVerbOut || (mentionsStock && hasUnit) || (hasUnit && (stockVerbIn || stockVerbOut))) {
    if (stockVerbIn && stockVerbOut) return empty("low_confidence", 0.3);
    const direction = stockVerbOut && !stockVerbIn ? "out" : "in";
    const intent: Intent = direction === "in" ? "stock_in" : "stock_out";
    const { qty, unit: qtyUnit } = qtyAmount(spans);
    const { item, unit: itemUnit } = extractItem(tokens, spans);
    const unit = qtyUnit || itemUnit;
    const missing: string[] = [];
    if (!item) missing.push("item");
    if (qty === undefined) missing.push("qty");
    if (!item && qty === undefined && !mentionsStock) return empty("low_confidence", 0.25);
    const confidence = 0.55 + (item ? 0.2 : 0) + (qty !== undefined ? 0.2 : 0);
    return empty(intent, confidence, { item, qty, unit, direction, amount: qty }, missing);
  }

  if (amounts.length && tokens.length <= 4) {
    return empty("low_confidence", 0.35, { amount: amounts[amounts.length - 1] });
  }

  return empty("low_confidence", 0.2);
}

export { base };

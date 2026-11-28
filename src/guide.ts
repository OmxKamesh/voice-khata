import { formatNum } from "./money";
import { shopStats } from "./stats";
import type { Lang, Snapshot } from "./types";

/** Guide-first: the app explains what it can do, asks about the problem, then states it and the next step. */

const en = (lang: Lang) => lang === "en-IN";

export type GuideProblem = {
  kind: "debt" | "low" | "slow" | "empty";
  /** The problem in simple words. */
  problem: string;
  /** The next step, as a short question or instruction. */
  next: string;
  /** Debt only: customer id, so the screen can offer a WhatsApp reminder. */
  customerId?: string;
  name?: string;
  amount?: number;
};

export const GUIDE_EXAMPLES: { id: "udhaar" | "payment" | "stock" | "ask" | "briefing"; phrase: string; label: Record<"hi" | "en", string> }[] = [
  { id: "udhaar", phrase: "Ramesh ko saadhe char sau ka udhaar likh do", label: { hi: "Udhaar likhna", en: "Write credit" } },
  { id: "payment", phrase: "Sharma ji ne paanch sau diye", label: { hi: "Payment lena", en: "Take a payment" } },
  { id: "stock", phrase: "Maggi das packet aaya", label: { hi: "Stock badhana", en: "Add stock" } },
  { id: "ask", phrase: "kaun kaun paise dene wale hain", label: { hi: "Sawaal poochna", en: "Ask a question" } },
  { id: "briefing", phrase: "Subah ki briefing", label: { hi: "Subah ka hisaab", en: "Morning briefing" } },
];

export function guideIntro(lang: Lang): string {
  return en(lang)
    ? "Hello! I am Voice Khata. I can write credit and payments, update stock, answer questions, and give your morning briefing. Just speak."
    : "Namaste! Main Voice Khata hoon. Main udhaar aur payment likhta hoon, stock badhata hoon, sawaal ka jawaab deta hoon, aur subah ka hisaab sunata hoon. Bas boliye.";
}

export function guideQuestion(lang: Lang): string {
  return en(lang) ? "What is your biggest problem right now?" : "Aapki sabse badi problem kya hai?";
}

export function guideMore(lang: Lang): string {
  return en(lang) ? "Any other problem?" : "Koi aur problem hai?";
}

export function guideDone(lang: Lang): string {
  return en(lang)
    ? "Okay. Tap Madad any time and I will guide you again."
    : "Theek hai. Jab bhi zarurat ho, Madad dabaiye, main phir batata hoon.";
}

export function guideNoMore(lang: Lang): string {
  return en(lang) ? "That is all for now. Tell me if something else comes up." : "Abhi bas itna hi. Kuch aur ho to bol dijiye.";
}

function listOf(names: string[], lang: Lang): string {
  if (names.length <= 1) return names[0] ?? "";
  const and = en(lang) ? "and" : "aur";
  return `${names.slice(0, -1).join(", ")} ${and} ${names[names.length - 1]}`;
}

/** Problems found in the shop data, most important first: who owes money, what is running out, what is not selling. */
export function guideProblems(snap: Snapshot, lang: Lang, now = Date.now()): GuideProblem[] {
  const stats = shopStats(snap, now);
  const n = formatNum;
  const out: GuideProblem[] = [];
  const top = stats.debtors[0];
  if (top) {
    const days = top.daysSincePaid;
    const since = days <= 0 ? "" : en(lang) ? ` for ${days} day${days === 1 ? "" : "s"}` : ` ${days} din se`;
    out.push({
      kind: "debt",
      customerId: top.id,
      name: top.name,
      amount: top.balance,
      problem: en(lang)
        ? `${top.name} owes ${n(top.balance)} rupees${since}.`
        : `${top.name} ka ${n(top.balance)} rupaye${since} baaki hai.`,
      next: en(lang) ? "Shall I send a reminder?" : "Reminder bhejein?",
    });
  }
  const low = stats.low.slice(0, 3).map((item) => item.name);
  if (low.length) {
    out.push({
      kind: "low",
      problem: en(lang) ? `${listOf(low, lang)} ${low.length > 1 ? "are" : "is"} running low.` : `${listOf(low, lang)} kam hai.`,
      next: en(lang) ? "Order today." : "Aaj order karo.",
    });
  }
  const slow = stats.slow.slice(0, 2).map((item) => item.name);
  if (slow.length) {
    out.push({
      kind: "slow",
      problem: en(lang) ? `${listOf(slow, lang)} is not selling.` : `${listOf(slow, lang)} dheere bik raha hai.`,
      next: en(lang) ? "Try a small discount." : "Thoda discount laga ke dekhiye.",
    });
  }
  if (!out.length) {
    out.push({
      kind: "empty",
      problem: en(lang) ? "Your khata is empty so far." : "Abhi khata khaali hai.",
      next: en(lang)
        ? "Say your first entry: Ramesh ko paanch sau ka udhaar likh do."
        : "Pehli entry boliye: Ramesh ko paanch sau ka udhaar likh do.",
    });
  }
  return out;
}

/** One line for the end of the morning briefing: the single most useful thing to do today. */
export function nextStepLine(snap: Snapshot, lang: Lang, now = Date.now()): string {
  const first = guideProblems(snap, lang, now)[0];
  if (!first || first.kind === "empty") return "";
  if (first.kind === "debt") {
    return en(lang)
      ? `Next step: send ${first.name} a reminder, ${formatNum(first.amount ?? 0)} rupees are due.`
      : `Aaj ka pehla kaam: ${first.name} ko reminder bhejiye, ${formatNum(first.amount ?? 0)} rupaye baaki hain.`;
  }
  return en(lang) ? `Next step: ${first.problem} ${first.next}` : `Aaj ka pehla kaam: ${first.problem} ${first.next}`;
}

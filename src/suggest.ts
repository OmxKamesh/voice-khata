import { formatNum } from "./money";
import { shopStats } from "./stats";
import type { Pain } from "./interview";
import type { Lang, Snapshot } from "./types";

/** One next action the app offers before the shopkeeper has to think of a command. */

export type SuggestionKind = "remind" | "reorder" | "discount" | "first" | "ok";

export type Suggestion = {
  id: string;
  kind: SuggestionKind;
  say: string;
  yesLabel: string;
  noLabel: string;
  customerId?: string;
  name?: string;
  amount?: number;
  itemName?: string;
};

function L(lang: Lang, hi: string, bn: string, en: string): string {
  if (lang === "en-IN") return en;
  if (lang === "bn-IN") return bn;
  return hi;
}

function withJi(name: string): string {
  if (/\bji\b/i.test(name)) return name;
  return `${name} ji`;
}

function daysPhrase(days: number, lang: Lang): string {
  if (days <= 0) return "";
  if (lang === "en-IN") return days === 1 ? " for 1 day" : ` for ${days} days`;
  if (lang === "bn-IN") return ` ${days} din dhore`;
  return days === 1 ? " 1 din se" : ` ${days} din se`;
}

export function suggestions(snap: Snapshot, lang: Lang, now = Date.now(), prefer?: Pain): Suggestion[] {
  const stats = shopStats(snap, now);
  const yes = L(lang, "Haan, kar do", "Haan, kore din", "Yes, do it");
  const no = L(lang, "Abhi nahi", "Ekhon na", "Not now");
  const out: Suggestion[] = [];

  const top = stats.debtors[0];
  if (top) {
    const who = withJi(top.name);
    const money = formatNum(top.balance);
    const since = daysPhrase(top.daysSincePaid, lang);
    out.push({
      id: `remind:${top.id}:${top.balance}:${top.daysSincePaid}`,
      kind: "remind",
      customerId: top.id,
      name: top.name,
      amount: top.balance,
      yesLabel: L(lang, "Haan, reminder", "Haan, reminder", "Yes, send reminder"),
      noLabel: no,
      say: L(
        lang,
        `${who} ka ${money} baaki hai${since}, reminder bhej doon?`,
        `${who} er ${money} taka baki${since}, reminder pathabo?`,
        `${who} has ${money} rupees due${since}. Shall I send a reminder?`,
      ),
    });
  }

  const low = stats.low[0];
  if (low) {
    out.push({
      id: `reorder:${low.name}:${low.qty}`,
      kind: "reorder",
      itemName: low.name,
      yesLabel: L(lang, "Haan, stock bolo", "Haan, stock bolun", "Yes, update stock"),
      noLabel: no,
      say: L(
        lang,
        `${low.name} kam hai, sirf ${formatNum(low.qty)} ${low.unit} bacha hai. Stock update karun?`,
        `${low.name} kom, matro ${formatNum(low.qty)} ${low.unit} ache. Stock update korbo?`,
        `${low.name} is low, only ${formatNum(low.qty)} ${low.unit} left. Shall I take a stock update?`,
      ),
    });
  }

  const slow = stats.slow[0];
  if (slow) {
    out.push({
      id: `discount:${slow.name}`,
      kind: "discount",
      itemName: slow.name,
      yesLabel: yes,
      noLabel: no,
      say: L(
        lang,
        `${slow.name} dheere bik raha hai. Counter par thoda kam daam boliye? Main daam khate mein nahi likhta.`,
        `${slow.name} aste bikri hochhe. Counter e ektu kom daam bolben? Ami daam khatay likhi na.`,
        `${slow.name} is selling slowly. Offer a small discount at the counter? I do not store prices.`,
      ),
    });
  }

  if (!out.length) {
    out.push({
      id: "first",
      kind: stats.hasEntries ? "ok" : "first",
      yesLabel: L(lang, "Haan, suno", "Haan, shunun", "Yes, listen"),
      noLabel: no,
      say: stats.hasEntries
        ? L(
            lang,
            "Sab theek lag raha hai. Aap bolo: Ramesh ko paanch sau ka udhaar, ya Maggi das packet aaya.",
            "Sob thik lagche. Bolun: Ramesh ke 500 taka udhar, ba Maggi dos packet eseche.",
            "Nothing urgent. You can say: 500 credit for Ramesh, or 10 packets of Maggi came in.",
          )
        : L(
            lang,
            "Khata abhi khaali hai. Pehli entry boliye: Ramesh ko paanch sau ka udhaar likh do.",
            "Khata ekhon khali. Prothom entry bolun: Ramesh ke 500 taka udhar.",
            "The khata is empty. Say the first entry: add 500 credit for Ramesh.",
          ),
    });
  }

  if (prefer === "stock") {
    out.sort((a, b) => rank(a.kind, true) - rank(b.kind, true));
  }
  return out;
}

function rank(kind: SuggestionKind, stockFirst: boolean): number {
  const order = stockFirst ? ["reorder", "discount", "remind", "first", "ok"] : ["remind", "reorder", "discount", "first", "ok"];
  const i = order.indexOf(kind);
  return i === -1 ? 9 : i;
}

export function nextSuggestion(snap: Snapshot, lang: Lang, now = Date.now(), prefer?: Pain): Suggestion {
  return suggestions(snap, lang, now, prefer)[0];
}

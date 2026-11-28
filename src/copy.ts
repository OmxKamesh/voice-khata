import type { Draft, Interpretation } from "./interpret";
import { balanceFor } from "./interpret";
import { formatNum } from "./money";
import { shopStats } from "./stats";
import type { Lang, Snapshot } from "./types";

/** One spoken sentence. The entry is not saved until the shopkeeper says yes or taps Haan. */
export function confirmationLine(draft: Draft, lang: Lang): string {
  if (draft.kind === "udhaar" || draft.kind === "payment") {
    const amount = formatNum(draft.amount);
    const fresh = draft.isNew;
    if (lang === "bn-IN") {
      const verb = draft.kind === "udhaar" ? "udhar" : "payment";
      const who = fresh ? `notun customer ${draft.customerName}` : draft.customerName;
      return `${who} er khatay ${amount} taka ${verb}, thik ache?`;
    }
    if (lang === "en-IN") {
      const who = fresh ? `new customer ${draft.customerName}` : draft.customerName;
      const verb = draft.kind === "udhaar" ? "credit" : "payment";
      return `Save ${amount} rupees ${verb} for ${who}, is that right?`;
    }
    const who = fresh ? `Naya customer ${draft.customerName}` : draft.customerName;
    const tail = draft.kind === "udhaar" ? "udhaar" : "payment";
    return `${who} ke khate mein ${amount} rupaye ${tail}, sahi hai?`;
  }
  if (draft.kind === "stock_in" || draft.kind === "stock_out") {
    const way = draft.kind === "stock_in" ? "in" : "out";
    if (lang === "bn-IN") {
      return `${draft.itemName} ${draft.qty} ${draft.unit} stock ${way}, thik ache?`;
    }
    if (lang === "en-IN") {
      return `${draft.itemName}, ${draft.qty} ${draft.unit} stock ${way}, is that right?`;
    }
    const wayHi = draft.kind === "stock_in" ? "andar aaye" : "bahar gaye";
    return `${draft.itemName} ke ${draft.qty} ${draft.unit} ${wayHi}, sahi hai?`;
  }
  if (draft.kind === "undo") {
    if (lang === "bn-IN") return `Shesh entry ta muche debo, ${draft.summary}, thik ache?`;
    if (lang === "en-IN") return `Undo the last entry, ${draft.summary}, is that right?`;
    return `Pichli entry hataun, ${draft.summary}, sahi hai?`;
  }
  if (draft.kind !== "correct") return "";
  const name = draft.customerName;
  const from = formatNum(draft.from);
  const to = formatNum(draft.to);
  if (lang === "bn-IN") return `${name} er hisab ${from} theke ${to} korbo, thik ache?`;
  if (lang === "en-IN") return `Change ${name} from ${from} to ${to} rupees, is that right?`;
  return `${name} ka hisaab ${from} se ${to} karun, sahi hai?`;
}

export function briefingSpeech(snap: Snapshot, lang: Lang, now = Date.now()): string {
  const stats = shopStats(snap, now);
  const n = formatNum;
  const top = stats.top
    ? lang === "bn-IN"
      ? `Ei hafte sobcheye beshi ${stats.top.name} bikri hoyeche, ${n(stats.top.qty)} ${stats.top.unit}.`
      : lang === "en-IN"
        ? `This week the top seller is ${stats.top.name}, ${n(stats.top.qty)} ${stats.top.unit}.`
        : `Is hafte sabse zyada ${stats.top.name} bika, ${n(stats.top.qty)} ${stats.top.unit}.`
    : lang === "en-IN"
      ? "No sales recorded this week."
      : lang === "bn-IN"
        ? "Ei hafte kono bikri nei."
        : "Is hafte abhi koi bikri nahi.";
  const low = stats.low.length
    ? lang === "en-IN"
      ? `Low stock: ${stats.low.map((item) => item.name).join(", ")}.`
      : lang === "bn-IN"
        ? `Stock kom: ${stats.low.map((item) => item.name).join(", ")}.`
        : `Stock kam hai: ${stats.low.map((item) => item.name).join(", ")}.`
    : lang === "en-IN"
      ? "Stock levels look fine."
      : lang === "bn-IN"
        ? "Stock thik ache."
        : "Stock theek hai.";
  const topDebtor = stats.debtors[0]
    ? lang === "en-IN"
      ? ` The biggest balance is ${stats.debtors[0].name} at ${n(stats.debtors[0].balance)} rupees.`
      : lang === "bn-IN"
        ? ` Sobcheye beshi baki ${stats.debtors[0].name} er ${n(stats.debtors[0].balance)} taka.`
        : ` Sabse zyada ${stats.debtors[0].name} par ${n(stats.debtors[0].balance)}.`
    : "";

  if (lang === "en-IN") {
    return `${snap.shopName} morning briefing. Yesterday ${n(stats.yesterdayUdhaar)} rupees credit and ${n(stats.yesterdayPayment)} collected. Today ${n(stats.todayUdhaar)} credit and ${n(stats.todayPayment)} collected. Total due ${n(stats.totalDue)} rupees.${topDebtor} ${top} ${low}`;
  }
  if (lang === "bn-IN") {
    return `${snap.shopName} er sokaler hisab. Gotokal ${n(stats.yesterdayUdhaar)} taka udhar, ${n(stats.yesterdayPayment)} jama. Aaj ${n(stats.todayUdhaar)} udhar ar ${n(stats.todayPayment)} jama. Mot baki ${n(stats.totalDue)} taka.${topDebtor} ${top} ${low}`;
  }
  return `${snap.shopName} ka subah ka hisaab. Kal ${n(stats.yesterdayUdhaar)} rupaye udhaar, ${n(stats.yesterdayPayment)} wasool. Aaj ${n(stats.todayUdhaar)} udhaar aur ${n(stats.todayPayment)} wasool. Kul baaki ${n(stats.totalDue)} rupaye.${topDebtor} ${top} ${low}`;
}

export function answerFor(result: Interpretation, snap: Snapshot, lang: Lang, now = Date.now()): string | null {
  const stats = shopStats(snap, now);
  if (result.type === "query_top") {
    if (!stats.top) {
      if (lang === "bn-IN") return "Ei hafte kono bikri nei.";
      if (lang === "en-IN") return "Nothing sold this week yet.";
      return "Is hafte abhi kuch nahi bika.";
    }
    if (lang === "bn-IN") return `Ei hafte sobcheye beshi ${stats.top.name} bikri hoyeche, ${formatNum(stats.top.qty)} ${stats.top.unit}.`;
    if (lang === "en-IN") return `Top seller this week is ${stats.top.name}, ${formatNum(stats.top.qty)} ${stats.top.unit}.`;
    return `Is hafte sabse zyada ${stats.top.name} bika, ${formatNum(stats.top.qty)} ${stats.top.unit}.`;
  }
  if (result.type === "query_dues") {
    if (!stats.debtors.length) {
      if (lang === "bn-IN") return "Karor baki nei. Hisab barabar.";
      if (lang === "en-IN") return "Nobody owes money. The khata is clear.";
      return "Koi baaki nahi. Hisaab barabar.";
    }
    const list = stats.debtors
      .slice(0, 5)
      .map((row) => `${row.name} ${formatNum(row.balance)}`)
      .join(", ");
    if (lang === "bn-IN") return `Taka dite hobe: ${list}. Mot ${formatNum(stats.totalDue)} taka.`;
    if (lang === "en-IN") return `People who owe money: ${list}. Total ${formatNum(stats.totalDue)} rupees.`;
    return `Paise dene wale: ${list}. Kul ${formatNum(stats.totalDue)} rupaye.`;
  }
  if (result.type === "query_balance") {
    const amount = balanceFor(result.customerId, snap);
    if (lang === "bn-IN") return `${result.name} er baki ${formatNum(amount)} taka.`;
    if (lang === "en-IN") return `${result.name} owes ${formatNum(amount)} rupees.`;
    return `${result.name} ka baaki ${formatNum(amount)} rupaye hai.`;
  }
  if (result.type === "unknown_customer") {
    if (lang === "bn-IN") return `${result.name} naam e kono khata nei.`;
    if (lang === "en-IN") return `No khata yet for ${result.name}.`;
    return `${result.name} naam ka koi khata nahi.`;
  }
  if (result.type === "nothing_to_undo") {
    if (lang === "bn-IN") return "Undo korar moto kichu nei.";
    if (lang === "en-IN") return "There is nothing to undo.";
    return "Hataane ko koi entry nahi.";
  }
  if (result.type === "nothing_to_correct") {
    if (lang === "bn-IN") return "Sesh entry ta pelam na.";
    if (lang === "en-IN") return "I could not find an entry to correct.";
    return "Theek karne ki entry nahi mili.";
  }
  if (result.type === "low_confidence") {
    if (lang === "bn-IN") return "Bujhte parlam na. Abar bolun.";
    if (lang === "en-IN") return "I did not catch that. Please say it again.";
    return "Samajh nahi aaya. Dobara boliye.";
  }
  if (result.type === "need") {
    return missingPrompt(result.missing[0] ?? "amount", lang);
  }
  if (result.type === "confirm") return confirmationLine(result.draft, lang);
  if (result.type === "briefing") return briefingSpeech(snap, lang, now);
  return null;
}

export function missingPrompt(field: string, lang: Lang): string {
  const hi: Record<string, string> = {
    customer: "Kaun sa customer? Naam dobara boliye.",
    amount: "Rashi kitni hai? Poori baat dobara boliye.",
    item: "Kaun si cheez? Naam boliye.",
    qty: "Kitni matra? Dobara boliye.",
  };
  const bn: Record<string, string> = {
    customer: "Kon customer? Naam abar bolun.",
    amount: "Koto taka? Abar bolun.",
    item: "Ki jinish? Naam bolun.",
    qty: "Koto ta? Abar bolun.",
  };
  const en: Record<string, string> = {
    customer: "Which customer? Say the name again.",
    amount: "How much? Say the whole line again.",
    item: "Which item? Say the name.",
    qty: "How many? Say it again.",
  };
  const table = lang === "bn-IN" ? bn : lang === "en-IN" ? en : hi;
  return table[field] ?? table.amount;
}

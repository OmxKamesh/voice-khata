import type { Draft, Interpretation } from "./interpret";
import { balanceFor } from "./interpret";
import { formatNum } from "./money";
import { formatDay } from "./time";
import { inWords, LARGE_AMOUNT, LARGE_QTY } from "./words";
import { nextStepLine } from "./guide";
import { shopStats } from "./stats";
import type { Lang, Snapshot } from "./types";

const L3 = <T,>(lang: Lang, hi: T, bn: T, en: T): T => (lang === "bn-IN" ? bn : lang === "en-IN" ? en : hi);

/** "450, char sau pachaas" — digits and words, so a misheard number is caught by ear. */
function both(n: number, lang: Lang): string {
  const w = inWords(n, lang);
  return w ? `${formatNum(n)}, ${w}` : formatQtyText(n);
}

function formatQtyText(n: number): string {
  return Number.isInteger(n) ? formatNum(n) : String(Math.round(n * 100) / 100);
}

/** One spoken sentence. The entry is not saved until the shopkeeper says yes or taps Haan. */
export function confirmationLine(draft: Draft, lang: Lang): string {
  if (draft.kind === "udhaar" || draft.kind === "payment") {
    const name = draft.customerName;
    const amt = both(draft.amount, lang);
    const big = draft.amount >= LARGE_AMOUNT ? L3(lang, "Bada amount hai, dhyan se suniye, ", "Boro amount, mon diye shunun, ", "That is a large amount, please check, ") : "";
    const fresh = draft.isNew ? L3(lang, `${name} naya customer hai, `, `${name} notun customer, `, `${name} is a new customer, `) : "";
    if (draft.kind === "udhaar") {
      return big + fresh + L3(
        lang,
        `${name} ke naam ${amt} rupaye udhaar, aaj ki tareekh, save karun?`,
        `${name} er naame ${amt} taka udhar, ajker tarikh, save korbo?`,
        `${amt} rupees credit for ${name}, dated today, shall I save it?`,
      );
    }
    return big + fresh + L3(
      lang,
      `${name} se ${amt} rupaye wapas mile, aaj ki tareekh, save karun?`,
      `${name} ${amt} taka ferot diyechhen, ajker tarikh, save korbo?`,
      `${amt} rupees received from ${name}, dated today, shall I save it?`,
    );
  }
  if (draft.kind === "stock_in" || draft.kind === "stock_out") {
    const q = `${both(draft.qty, lang)} ${draft.unit}`;
    const conv = draft.baseUnit && draft.baseUnit !== draft.unit ? L3(lang, `, yaani ${formatQtyText(draft.baseQty)} ${draft.baseUnit}`, `, mane ${formatQtyText(draft.baseQty)} ${draft.baseUnit}`, `, that is ${formatQtyText(draft.baseQty)} ${draft.baseUnit}`) : "";
    const big = draft.qty >= LARGE_QTY ? L3(lang, "Badi matra hai, ", "Onek beshi, ", "That is a big quantity, ") : "";
    const fresh = draft.isNew ? L3(lang, `${draft.itemName} nayi cheez hai, `, `${draft.itemName} notun jinish, `, `${draft.itemName} is a new item, `) : "";
    if (draft.kind === "stock_in") {
      return big + fresh + L3(lang, `${draft.itemName} ke ${q}${conv} aaye, save karun?`, `${draft.itemName} ${q}${conv} eseche, save korbo?`, `${q} of ${draft.itemName}${conv} came in, shall I save it?`);
    }
    return big + fresh + L3(lang, `${draft.itemName} ke ${q}${conv} bik gaye, save karun?`, `${draft.itemName} ${q}${conv} bikri hoyeche, save korbo?`, `${q} of ${draft.itemName}${conv} sold, shall I save it?`);
  }
  if (draft.kind === "undo") {
    return L3(lang, `Pichli entry hataun, ${draft.summary}, sahi hai?`, `Shesh entry ta muche debo, ${draft.summary}, thik ache?`, `Undo the last entry, ${draft.summary}, is that right?`);
  }
  if (draft.kind !== "correct") return "";
  const name = draft.customerName;
  const unit = draft.unit ? ` ${draft.unit}` : "";
  const from = formatQtyText(draft.from);
  const to = both(draft.to, lang);
  if (draft.target === "move") {
    return L3(lang, `${name} ${from}${unit} se badal kar ${to}${unit} karun?`, `${name} ${from}${unit} theke ${to}${unit} korbo?`, `Change ${name} from ${from}${unit} to ${to}${unit}?`);
  }
  return L3(lang, `${name} ka hisaab ${from} se ${to} rupaye karun, sahi hai?`, `${name} er hisab ${from} theke ${to} taka korbo, thik ache?`, `Change ${name} from ${from} to ${to} rupees, is that right?`);
}

function listOf(items: string[], lang: Lang): string {
  if (items.length <= 1) return items.join("");
  return `${items.slice(0, -1).join(", ")} ${L3(lang, "aur", "ar", "and")} ${items[items.length - 1]}`;
}

function daysText(days: number, lang: Lang): string {
  if (days <= 0) return L3(lang, "aaj se", "aaj theke", "since today");
  return L3(lang, `${days} din se`, `${days} din dhore`, `for ${days} day${days === 1 ? "" : "s"}`);
}

/** Short morning briefing: about to run out, slow stock to discount, who owes money. */
export function briefingSpeech(snap: Snapshot, lang: Lang, now = Date.now()): string {
  const stats = shopStats(snap, now);
  const n = formatNum;
  const head = L3(
    lang,
    `${snap.shopName} ka subah ka hisaab. Kal ${n(stats.yesterdayUdhaar)} rupaye udhaar, ${n(stats.yesterdayPayment)} wasool.`,
    `${snap.shopName} er sokaler hisab. Gotokal ${n(stats.yesterdayUdhaar)} taka udhar, ${n(stats.yesterdayPayment)} jama.`,
    `${snap.shopName} morning briefing. Yesterday ${n(stats.yesterdayUdhaar)} rupees credit and ${n(stats.yesterdayPayment)} collected.`,
  );
  const lowNames = stats.low.map((item) => item.name);
  const low = lowNames.length
    ? L3(lang, `Jaldi khatam hone wala maal: ${listOf(lowNames, lang)}, order kar lijiye.`, `Taratari shesh hobe: ${listOf(lowNames, lang)}, order korun.`, `About to run out: ${listOf(lowNames, lang)}, time to reorder.`)
    : L3(lang, "Stock theek hai.", "Stock thik ache.", "Stock levels look fine.");
  const slowNames = stats.slow.slice(0, 3).map((item) => item.name);
  const slow = slowNames.length
    ? L3(lang, `Dheere bik raha hai: ${listOf(slowNames, lang)}, discount soch sakte hain.`, `Dhire bikri hochhe: ${listOf(slowNames, lang)}, chhar dite paren.`, `Slow moving: ${listOf(slowNames, lang)}, consider a discount.`)
    : "";
  const owed = stats.debtors.slice(0, 3).map((d) => `${d.name} ${n(d.balance)}, ${daysText(d.daysSincePaid, lang)}`);
  const dues = owed.length
    ? L3(lang, `Paisa baaki: ${owed.join("; ")}. Kul baaki ${n(stats.totalDue)} rupaye.`, `Taka baki: ${owed.join("; ")}. Mot baki ${n(stats.totalDue)} taka.`, `Money due: ${owed.join("; ")}. Total due ${n(stats.totalDue)} rupees.`)
    : L3(lang, "Kisi ka paisa baaki nahi.", "Karor taka baki nei.", "Nobody owes money.");
  const top = stats.top
    ? L3(lang, `Is hafte sabse zyada ${stats.top.name} bika, ${n(stats.top.qty)} ${stats.top.unit}.`, `Ei hafte sobcheye beshi ${stats.top.name} bikri hoyeche, ${n(stats.top.qty)} ${stats.top.unit}.`, `Top seller this week: ${stats.top.name}, ${n(stats.top.qty)} ${stats.top.unit}.`)
    : "";
  return [head, low, slow, dues, top, nextStepLine(snap, lang, now)].filter(Boolean).join(" ");
}

/** Prefilled WhatsApp reminder for one customer, in the language they were first spoken about in. */
export function reminderMessage(shop: string, name: string, amount: number, lang: Lang): string {
  const who = name.replace(/\s+(ji|bhai)$/i, "");
  return L3(
    lang,
    `Namaste ${who} ji, ${shop} mein aapka ${formatNum(amount)} rupaye baaki hai. Suvidha ho to jama kar dijiye. Dhanyavaad.`,
    `Nomoskar ${who}, ${shop} e apnar ${formatNum(amount)} taka baki ache. Subidha moto jama diye deben. Dhonnobad.`,
    `Hello ${who}, ${formatNum(amount)} rupees is pending at ${shop}. Please pay when convenient. Thank you.`,
  );
}

/** Spoken when a customer is opened in Khata: balance and the last two entries. */
export function khataSpeech(snap: Snapshot, customerId: string, lang: Lang): string {
  const customer = snap.customers.find((c) => c.id === customerId);
  if (!customer) return "";
  const balance = balanceFor(customerId, snap);
  const recent = snap.entries
    .filter((e) => e.customerId === customerId && !e.undone)
    .sort((a, b) => b.createdAt - a.createdAt)
    .slice(0, 2)
    .map((e) => `${formatDay(e.createdAt, lang)} ${formatNum(e.amount)} ${e.kind === "udhaar" ? L3(lang, "udhaar", "udhar", "credit") : L3(lang, "wapas", "jama", "paid")}`);
  const head = balance > 0
    ? L3(lang, `${customer.name} ka baaki ${formatNum(balance)} rupaye.`, `${customer.name} er baki ${formatNum(balance)} taka.`, `${customer.name} owes ${formatNum(balance)} rupees.`)
    : L3(lang, `${customer.name} ka hisaab barabar hai.`, `${customer.name} er hisab barabar.`, `${customer.name} is settled.`);
  const tail = recent.length ? L3(lang, ` Pichli entry: ${recent.join(", ")}.`, ` Shesh entry: ${recent.join(", ")}.`, ` Recent: ${recent.join(", ")}.`) : "";
  return head + tail;
}

/** Spoken when an item is opened in Stock: quantity and whether it is running low. */
export function stockSpeech(item: { name: string; qty: number; unit: string; lowAt: number }, lang: Lang): string {
  const q = `${formatQtyText(item.qty)} ${item.unit}`;
  const low = item.qty <= item.lowAt;
  return L3(
    lang,
    `${item.name} abhi ${q} hai.${low ? " Stock kam hai, order kar lijiye." : ""}`,
    `${item.name} ekhon ${q} ache.${low ? " Stock kom, order korun." : ""}`,
    `${item.name}: ${q} in stock.${low ? " Running low, time to reorder." : ""}`,
  );
}

export function packQuestion(unit: string, baseUnit: string, lang: Lang): string {
  return L3(lang, `Ek ${unit} mein kitne ${baseUnit}?`, `Ek ${unit} e koto ${baseUnit}?`, `How many ${baseUnit} in one ${unit}?`);
}

export function retryLine(lang: Lang): string {
  return L3(lang, "Main dobara sun lu?", "Abar shunbo?", "Shall I listen again?");
}

export function giveUpLine(lang: Lang): string {
  return L3(
    lang,
    "Abhi samajh nahi aaya. Udhaar, payment, stock, ya briefing — kaunsa?",
    "Ekhono bujhte parlam na. Udhar, payment, stock, na briefing — konta?",
    "I still did not get that. Credit, payment, stock or briefing — which one?",
  );
}

export function guessLine(lang: Lang): string {
  return L3(lang, "Shayad aapne yeh kaha, kaunsa?", "Hoyto eta bollen, konta?", "Did you mean one of these?");
}

export function whichLine(names: string[], lang: Lang): string {
  const joined = names.join(L3(lang, " ya ", " na ", " or "));
  return L3(lang, `${joined}, kaun sa?`, `${joined}, kon jon?`, `${joined}, which one?`);
}

export function yesNoLine(lang: Lang): string {
  return L3(lang, "Haan ya nahi boliye.", "Hyan ba na bolun.", "Please say yes or no.");
}

export function changeLine(lang: Lang): string {
  return L3(lang, "Sahi number boliye.", "Thik sonkhya ta bolun.", "Say the right number.");
}

export function emptyLedgerLine(lang: Lang): string {
  return L3(
    lang,
    "Abhi khate mein koi entry nahi. Pehla udhaar boliye, jaise: Ramesh ko 450 rupaye udhaar.",
    "Ekhono khatay kono entry nei. Prothom udhar bolun, jemon: Ramesh ke 450 taka udhar.",
    "There are no entries yet. Say the first one, for example: 450 rupees credit for Ramesh.",
  );
}

/** "Udhaar likho" chip: tells the owner what to say, then listens. */
export function chipPrompt(kind: "udhaar" | "stock", lang: Lang): string {
  if (kind === "udhaar") return L3(lang, "Naam aur rakam boliye, jaise: Ramesh ko 450 udhaar.", "Naam ar taka bolun, jemon: Ramesh ke 450 udhar.", "Say the name and amount, like: 450 credit for Ramesh.");
  return L3(lang, "Cheez aur matra boliye, jaise: Parle-G ke 10 carton aaye.", "Jinish ar porimaan bolun, jemon: Parle-G 10 carton eseche.", "Say the item and quantity, like: 10 cartons of Parle-G came.");
}

/** Pending voice notes waiting for the network. */
export function noteSavedLine(lang: Lang): string {
  return L3(lang, "Network nahi hai. Awaaz save kar li, network aate hi pakki karenge.", "Network nei. Awaj rekhe dilam, network ele pakka korbo.", "No network. I saved your voice note and will confirm it when you are back online.");
}

export function noteReplayLine(lang: Lang): string {
  return L3(lang, "Network wapas aa gaya. Save ki hui awaaz suniye aur wahi baat dobara boliye.", "Network fire eseche. Rakha awaj shune abar bolun.", "You are back online. Play the saved note and say it again.");
}

export function answerFor(result: Interpretation, snap: Snapshot, lang: Lang, now = Date.now()): string | null {
  const stats = shopStats(snap, now);
  if (result.type === "query_top") {
    if (!stats.hasEntries) return emptyLedgerLine(lang);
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
    if (!stats.hasEntries) return emptyLedgerLine(lang);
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
  if (result.type === "need-pack") return packQuestion(result.unit, result.baseUnit, lang);
  if (result.type === "pick-customer" || result.type === "pick-balance") return whichLine(result.options.map((o) => o.name), lang);
  if (result.type === "guesses") return guessLine(lang);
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

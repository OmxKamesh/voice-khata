import type { Lang } from "./types";

/** Spoken number words, so the confirmation repeats an amount in words and digits ("char sau pachaas, 450"). */

const HI = [
  "", "ek", "do", "teen", "char", "paanch", "chhah", "saat", "aath", "nau", "das",
  "gyarah", "barah", "terah", "chaudah", "pandrah", "solah", "satrah", "atharah", "unnis", "bees",
  "ikkis", "bais", "teis", "chaubis", "pachchis", "chhabbis", "sattais", "atthais", "untis", "tees",
  "iktis", "battis", "taintis", "chauntis", "paintis", "chhattis", "saintis", "adtis", "untalis", "chalis",
  "iktalis", "bayalis", "taintalis", "chavalis", "paintalis", "chhiyalis", "saintalis", "adtalis", "unchas", "pachaas",
  "ikyavan", "bavan", "tirpan", "chauvan", "pachpan", "chhappan", "sattavan", "atthavan", "unsath", "saath",
  "iksath", "basath", "tirsath", "chausath", "painsath", "chhiyasath", "sadsath", "adsath", "unhattar", "sattar",
  "ikhattar", "bahattar", "tihattar", "chauhattar", "pachhattar", "chhihattar", "satattar", "athattar", "unasi", "assi",
  "ikyasi", "bayasi", "tirasi", "chaurasi", "pachasi", "chhiyasi", "sattasi", "athasi", "navasi", "nabbe",
  "ikyanve", "banve", "tiranve", "chauranve", "pachanve", "chhiyanve", "sattanve", "atthanve", "ninyanve",
];

const BN = [
  "", "ek", "dui", "tin", "char", "pach", "chhoy", "sat", "at", "noy", "dosh",
  "egaro", "baro", "tero", "choddo", "ponero", "sholo", "sotero", "atharo", "unish", "kuri",
  "ekush", "baish", "teish", "chobbish", "pochish", "chhabbish", "satash", "athash", "untirish", "tirish",
  "ekatrish", "batrish", "tetrish", "choutrish", "poytrish", "chhatrish", "saitrish", "atatrish", "unchollish", "chollish",
  "ekchollish", "beyallish", "tetallish", "chuyallish", "poytallish", "chhechollish", "satchollish", "atchollish", "unponchash", "ponchash",
  "ekanno", "bawanno", "tippanno", "chuwanno", "pochpanno", "chhappanno", "satanno", "atanno", "unshat", "shat",
  "ekshotti", "bashotti", "teshotti", "choushotti", "poyshotti", "chheshotti", "satshotti", "atshotti", "unsottor", "sottor",
  "ekattor", "bahattor", "tiyattor", "chuyattor", "pochattor", "chhiyattor", "sattattor", "athattor", "unashi", "ashi",
  "ekashi", "birashi", "tirashi", "churashi", "pochashi", "chhiyashi", "sataashi", "atashi", "unanobboi", "nobboi",
  "ekanobboi", "biranobboi", "tiranobboi", "churanobboi", "pochanobboi", "chhiyanobboi", "satanobboi", "atanobboi", "niranobboi",
];

const EN_ONES = ["", "one", "two", "three", "four", "five", "six", "seven", "eight", "nine", "ten",
  "eleven", "twelve", "thirteen", "fourteen", "fifteen", "sixteen", "seventeen", "eighteen", "nineteen"];
const EN_TENS = ["", "", "twenty", "thirty", "forty", "fifty", "sixty", "seventy", "eighty", "ninety"];

function en99(n: number): string {
  if (n < 20) return EN_ONES[n];
  const t = EN_TENS[Math.floor(n / 10)];
  return n % 10 ? `${t}-${EN_ONES[n % 10]}` : t;
}

/** Indian grouping: lakh, thousand, hundred. Whole numbers only; returns "" for 0 or fractions. */
export function inWords(value: number, lang: Lang): string {
  const n = Math.round(value);
  if (!Number.isFinite(value) || n <= 0 || Math.abs(value - n) > 1e-6 || n >= 10_000_000) return "";
  const lakh = Math.floor(n / 100_000);
  const thousand = Math.floor((n % 100_000) / 1000);
  const hundred = Math.floor((n % 1000) / 100);
  const rest = n % 100;

  if (lang === "en-IN") {
    const parts: string[] = [];
    if (lakh) parts.push(`${en99(lakh)} lakh`);
    if (thousand) parts.push(`${en99(thousand)} thousand`);
    if (hundred) parts.push(`${EN_ONES[hundred]} hundred`);
    if (rest) parts.push(en99(rest));
    return parts.join(" ");
  }

  const table = lang === "bn-IN" ? BN : HI;
  const words = {
    lakh: "lakh",
    thousand: lang === "bn-IN" ? "hajar" : "hazaar",
    hundred: lang === "bn-IN" ? "sho" : "sau",
  };
  const parts: string[] = [];
  if (lakh) parts.push(`${table[lakh]} ${words.lakh}`);
  if (thousand) parts.push(`${table[thousand]} ${words.thousand}`);
  if (hundred) parts.push(lang === "bn-IN" ? `${table[hundred]}${words.hundred}` : `${table[hundred]} ${words.hundred}`);
  if (rest) parts.push(table[rest]);
  return parts.join(" ");
}

/** A money amount that needs a second look before saving. */
export const LARGE_AMOUNT = 20_000;
/** A stock quantity that needs a second look before saving. */
export const LARGE_QTY = 500;

import type { Lang } from "./types";

/**
 * Guess which language mix an utterance is in, so the reply comes back in the same mix.
 * Script decides first (Bengali / Devanagari). Roman text is scored by common words.
 */
const BN_WORDS = new Set([
  "ache", "achhe", "taka", "eseche", "esechhe", "hoyeche", "hoyechhe", "diyeche", "diyechhe", "dilam", "bolun",
  "korbo", "korun", "theke", "pherot", "diyeche", "dusho", "charsho", "ekhon", "kono", "nei", "kar", "kader", "bikri", "shesh", "muche", "ferot", "udhar", "thik",
]);
const HI_WORDS = new Set([
  "hai", "hain", "ko", "ne", "ka", "ki", "ke", "diya", "diye", "aaya", "aaye", "rupaye", "rupees", "udhaar", "likh", "likho",
  "kar", "karo", "wala", "wali", "bika", "bik", "sunao", "kiska", "kya", "kitna", "baaki", "baki", "paisa", "paise",
  "hatao", "wapas", "vapas", "jama", "sabse", "zyada", "hafte", "aaj", "kal", "nahi", "haan", "galat", "ji",
]);
const EN_WORDS = new Set([
  "the", "of", "for", "paid", "sold", "came", "credit", "who", "what", "delete", "last", "entry", "owes", "money",
  "this", "week", "most", "yes", "no", "received", "gave", "how", "much", "many", "briefing", "morning",
]);

export function detectLang(text: string, fallback: Lang = "hi-IN"): Lang {
  if (/[ঀ-৿]/.test(text)) return "bn-IN";
  if (/[ऀ-ॿ]/.test(text)) return "hi-IN";
  const words = text.toLowerCase().replace(/[^a-z\s]/g, " ").split(/\s+/).filter(Boolean);
  if (!words.length) return fallback;
  let bn = 0;
  let hi = 0;
  let en = 0;
  for (const w of words) {
    if (BN_WORDS.has(w)) bn += 1;
    if (HI_WORDS.has(w)) hi += 1;
    if (EN_WORDS.has(w)) en += 1;
  }
  if (bn === 0 && hi === 0 && en === 0) return fallback;
  if (bn > hi && bn >= en) return "bn-IN";
  if (en > hi && en > bn) return "en-IN";
  return "hi-IN";
}

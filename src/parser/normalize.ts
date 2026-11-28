/**
 * Turn Hinglish, Hindi and Bengali speech-to-text into a spaced latin string
 * the rule parser can read. Known words are dictionary-mapped. Names that
 * are not in the dictionary are transliterated.
 */

const DEV_DIGITS = "०१२३४५६७८९";
const BN_DIGITS = "০১২৩৪৫৬৭৮৯";

const NATIVE: [string, string][] = [
  ["बिक गए", " bika "],
  ["बिक गये", " bika "],
  ["बिक गया", " bika "],
  ["बिक गई", " bika "],
  ["बिके", " bika "],
  ["बिकी", " bika "],
  ["किसका", " kiska "],
  ["किसके", " kiske "],
  ["किनका", " kinka "],
  ["पैसा", " paisa "],
  ["ब्रीफिंग", " briefing "],
  ["ब्रिफिंग", " briefing "],
  ["कार्टन", " carton "],
  ["कार्टून", " carton "],
  ["आखिरी", " last "],
  ["लास्ट", " last "],
  ["वाली", " wali "],
  ["किए", " kiye "],
  ["किये", " kiye "],
  ["किया", " kiya "],
  ["सामान", " saman "],
  ["একশো", " ek sau "],
  ["একশ", " ek sau "],
  ["দুশো", " dui sau "],
  ["দুশ", " dui sau "],
  ["তিনশো", " teen sau "],
  ["তিনশ", " teen sau "],
  ["পাঁচশ", " paanch sau "],
  ["ছশো", " chhe sau "],
  ["সাতশো", " saat sau "],
  ["আটশো", " aath sau "],
  ["নশো", " nau sau "],
  ["সকালের", " subah "],
  ["ব্রিফিং", " briefing "],
  ["শোনাও", " sunao "],
  ["কার্টন", " carton "],
  ["এন্ট্রি", " entry "],
  ["মুছে দাও", " undo "],
  ["মুছে ফেলো", " undo "],
  ["ফেরত", " wapas "],
  ["জমা", " jama "],
  ["ভুল", " galat "],
  ["শেষ", " last "],
  ["गलत हो गया", " undo "],
  ["ठीक है", " theek hai "],
  ["लिख दो", " likh "],
  ["हटा दो", " undo "],
  ["कर दो", " kar "],
  ["साढ़े", " saadhe "],
  ["साढे", " saadhe "],
  ["पौने", " paune "],
  ["ढाई", " dhai "],
  ["डेढ़", " dedh "],
  ["हज़ार", " hazaar "],
  ["हजार", " hazaar "],
  ["रुपये", " rupaye "],
  ["रुपया", " rupaye "],
  ["उधार", " udhaar "],
  ["उधारी", " udhaar "],
  ["बकाया", " baki "],
  ["बाकी", " baki "],
  ["लिखो", " likh "],
  ["लिख", " likh "],
  ["दिए", " diye "],
  ["दिया", " diya "],
  ["जमा", " jama "],
  ["वसूल", " wasool "],
  ["आया", " aaya "],
  ["आये", " aaye "],
  ["आए", " aaye "],
  ["आयी", " aayi "],
  ["बिका", " bika "],
  ["बेचा", " becha "],
  ["खत्म", " khatam "],
  ["पैकेट", " packet "],
  ["किलो", " kilo "],
  ["हिसाब", " hisaab "],
  ["सुनाओ", " sunao "],
  ["सुबह", " subah "],
  ["कौन", " kaun "],
  ["सबसे", " sabse "],
  ["ज़्यादा", " zyada "],
  ["ज्यादा", " zyada "],
  ["हफ़्ते", " hafte "],
  ["हफ्ते", " hafte "],
  ["कितना", " kitna "],
  ["पैसे", " paise "],
  ["देने", " dene "],
  ["वाले", " wale "],
  ["वाला", " wala "],
  ["सही", " sahi "],
  ["गलत", " galat "],
  ["वापस", " wapas "],
  ["पिछली", " pichli "],
  ["पिछला", " pichla "],
  ["एंट्री", " entry "],
  ["हटाओ", " undo "],
  ["क्या", " kya "],
  ["इस", " is "],
  ["और", " aur "],
  ["में", " mein "],
  ["नहीं", " nahi "],
  ["नही", " nahi "],
  ["हाँ", " haan "],
  ["हां", " haan "],
  ["हैं", " hain "],
  ["पच्चीस", " pachees "],
  ["चालीस", " chalis "],
  ["पचास", " pachaas "],
  ["सत्तर", " sattar "],
  ["अस्सी", " assi "],
  ["नब्बे", " nabbe "],
  ["ग्यारह", " gyarah "],
  ["बारह", " barah "],
  ["तेरह", " terah "],
  ["चौदह", " chaudah "],
  ["पंद्रह", " pandrah "],
  ["सोलह", " solah "],
  ["सत्रह", " satrah "],
  ["अठारह", " atharah "],
  ["उन्नीस", " unnis "],
  ["पाँच", " paanch "],
  ["पांच", " paanch "],
  ["तीन", " teen "],
  ["चार", " char "],
  ["आठ", " aath "],
  ["सात", " saat "],
  ["छह", " chhe "],
  ["नौ", " nau "],
  ["दस", " das "],
  ["बीस", " bees "],
  ["तीस", " tees "],
  ["साठ", " saath "],
  ["सौ", " sau "],
  ["लाख", " lakh "],
  ["एक", " ek "],
  ["दो", " do "],
  ["जी", " ji "],
  ["को", " ko "],
  ["के", " ke "],
  ["की", " ki "],
  ["का", " ka "],
  ["ने", " ne "],
  ["पे", " pe "],
  ["पर", " par "],
  ["से", " se "],
  ["है", " hai "],
  ["मैगी", " maggi "],
  ["मैगी", " maggi "],

  ["ঠিক আছে", " theek hai "],
  ["সবচেয়ে", " sabse "],
  ["দিয়েছে", " diye "],
  ["দিয়েছে", " diye "],
  ["প্যাকেট", " packet "],
  ["চারশো", " char sau "],
  ["চারশ", " char sau "],
  ["পাঁচশো", " paanch sau "],
  ["সাড়ে", " saadhe "],
  ["হাজার", " hazaar "],
  ["বিক্রি", " bikri "],
  ["হয়েছে", " hua "],
  ["এসেছে", " aaya "],
  ["উধার", " udhaar "],
  ["উধার", " udhaar "],
  ["আজকে", " aaj "],
  ["টাকা", " taka "],
  ["বাকি", " baki "],
  ["হিসাব", " hisaab "],
  ["পঞ্চাশ", " pachaas "],
  ["দুই", " dui "],
  ["তিন", " teen "],
  ["চার", " char "],
  ["পাঁচ", " paanch "],
  ["কিলো", " kilo "],
  ["বেশি", " zyada "],
  ["ম্যাগি", " maggi "],
  ["দশ", " das "],
  ["এক", " ek "],
  ["শো", " sau "],
  ["কার", " kaun "],
  ["কী", " kya "],
  ["কি", " kya "],
  ["কে", " ko "],
  ["এর", " ka "],
  ["হ্যাঁ", " haan "],
  ["না", " na "],
];

const ROMAN: [string, string][] = [
  ["delete the last entry", "undo"],
  ["remove the last entry", "undo"],
  ["delete last entry", "undo"],
  ["remove last entry", "undo"],
  ["bik gaye", "bika"],
  ["bik gaya", "bika"],
  ["bik gayi", "bika"],
  ["bik gye", "bika"],
  ["galat ho gaya wapas karo", "undo"],
  ["galat ho gaya vapas karo", "undo"],
  ["pichli entry hata do", "undo"],
  ["pichla entry hata do", "undo"],
  ["last entry delete", "undo"],
  ["galat ho gaya", "undo"],
  ["pichla entry hata", "undo"],
  ["pichli entry hata", "undo"],
  ["wapas karo", "undo"],
  ["vapas karo", "undo"],
  ["pichla hata", "undo"],
  ["last hata", "undo"],
  ["undo karo", "undo"],
  ["undo kar", "undo"],
  ["hata do", "undo"],
  ["hatao", "undo"],
  ["mat karo", "nahi"],
  ["rehne do", "nahi"],
  ["likh do", "likh"],
  ["kar do", "kar"],
  ["jod do", "jod"],
  ["thik ache", "theek hai"],
  ["thik hai", "theek hai"],
  ["haan ji", "haan"],
  ["ji haan", "haan"],
  ["likho", "likh"],
  ["karo", "kar"],
];

const DEV_CONS: Record<string, string> = {
  क: "k", ख: "kh", ग: "g", घ: "gh", ङ: "n",
  च: "ch", छ: "chh", ज: "j", झ: "jh", ञ: "n",
  ट: "t", ठ: "th", ड: "d", ढ: "dh", ण: "n",
  त: "t", थ: "th", द: "d", ध: "dh", न: "n",
  प: "p", फ: "f", ब: "b", भ: "bh", म: "m",
  य: "y", र: "r", ल: "l", व: "v", श: "sh", ष: "sh", स: "s", ह: "h",
  क़: "q", ख़: "kh", ग़: "g", ज़: "z", ड़: "r", ढ़: "dh", फ़: "f", य़: "y",
};

const BN_CONS: Record<string, string> = {
  ক: "k", খ: "kh", গ: "g", ঘ: "gh", ঙ: "n",
  চ: "ch", ছ: "chh", জ: "j", ঝ: "jh", ঞ: "n",
  ট: "t", ঠ: "th", ড: "d", ঢ: "dh", ণ: "n",
  ত: "t", থ: "th", দ: "d", ধ: "dh", ন: "n",
  প: "p", ফ: "f", ব: "b", ভ: "bh", ম: "m",
  য: "y", র: "r", ল: "l", শ: "sh", ষ: "sh", স: "s", হ: "h",
  য়: "y", ড়: "r", ঢ়: "dh",
};

const DEV_VOW: Record<string, string> = {
  अ: "a", आ: "aa", इ: "i", ई: "ee", उ: "u", ऊ: "uu",
  ए: "e", ऐ: "ai", ओ: "o", औ: "au", ऋ: "ri",
};

const BN_VOW: Record<string, string> = {
  অ: "a", আ: "aa", ই: "i", ঈ: "ee", উ: "u", ঊ: "uu",
  এ: "e", ঐ: "oi", ও: "o", ঔ: "ou",
};

const DEV_MATRA: Record<string, string> = {
  "ा": "aa", "ि": "i", "ी": "ee", "ु": "u", "ू": "uu",
  "े": "e", "ै": "ai", "ो": "o", "ौ": "au", "ृ": "ri",
};

const BN_MATRA: Record<string, string> = {
  "া": "aa", "ি": "i", "ী": "ee", "ু": "u", "ূ": "uu",
  "ে": "e", "ৈ": "oi", "ো": "o", "ৌ": "ou",
};

const HALANT = new Set(["्", "্"]);
const NUKTA = new Set(["़"]);
const ANUSVARA = new Set(["ं", "ँ", "ং", "ঁ"]);

function mapDigits(input: string): string {
  let out = "";
  for (const ch of input) {
    const d1 = DEV_DIGITS.indexOf(ch);
    if (d1 >= 0) {
      out += String(d1);
      continue;
    }
    const d2 = BN_DIGITS.indexOf(ch);
    if (d2 >= 0) {
      out += String(d2);
      continue;
    }
    out += ch;
  }
  return out;
}

function escapeReg(s: string): string {
  return s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function replacePhrases(input: string, pairs: [string, string][]): string {
  const sorted = [...pairs].sort((a, b) => b[0].length - a[0].length);
  let s = input;
  for (const [from, to] of sorted) {
    if ([...from].length <= 2) {
      const re = new RegExp(`(^|\\s)${escapeReg(from)}(?=\\s|$)`, "g");
      s = s.replace(re, `$1${to}`);
    } else if (s.includes(from)) {
      s = s.split(from).join(to);
    }
  }
  return s;
}

function isCons(ch: string | undefined): boolean {
  return !!ch && (!!DEV_CONS[ch] || !!BN_CONS[ch]);
}

function baseOf(ch: string): string {
  return DEV_CONS[ch] || BN_CONS[ch] || "";
}

function matraOf(ch: string | undefined): string | undefined {
  if (!ch) return undefined;
  return DEV_MATRA[ch] || BN_MATRA[ch];
}

function vowelOf(ch: string): string | undefined {
  return DEV_VOW[ch] || BN_VOW[ch];
}

function nextSolid(chars: string[], index: number): number {
  let j = index;
  while (j < chars.length && NUKTA.has(chars[j])) j += 1;
  return j;
}

function consonantHasExplicitVowel(chars: string[], index: number): boolean {
  const j = nextSolid(chars, index + 1);
  const n = chars[j];
  if (!n) return false;
  if (matraOf(n)) return true;
  return false;
}

function hasVowelBefore(chars: string[], index: number): boolean {
  for (let k = index - 1; k >= 0; k -= 1) {
    const ch = chars[k];
    if (ch === " " || ch === "\n") return false;
    if (HALANT.has(ch) || NUKTA.has(ch)) continue;
    if (vowelOf(ch) || matraOf(ch)) return true;
    if (isCons(ch)) return true;
  }
  return false;
}

function transliterateWord(word: string): string {
  const chars = [...word];
  let out = "";
  for (let i = 0; i < chars.length; i += 1) {
    const ch = chars[i];
    if (NUKTA.has(ch)) continue;
    const vow = vowelOf(ch);
    if (vow) {
      out += vow;
      continue;
    }
    if (ANUSVARA.has(ch)) {
      out += "n";
      continue;
    }
    if (!isCons(ch)) {
      out += ch;
      continue;
    }
    const base = baseOf(ch);
    const j = nextSolid(chars, i + 1);
    const nxt = chars[j];
    if (nxt && HALANT.has(nxt)) {
      out += base;
      i = j;
      continue;
    }
    const matra = matraOf(nxt);
    if (matra) {
      out += base + matra;
      i = j;
      continue;
    }
    const end = !nxt || nxt === " " || /[a-z0-9-]/i.test(nxt);
    if (end) {
      out += base;
      continue;
    }
    const prev = chars[i - 1];
    const follower = !!prev && HALANT.has(prev);
    const nextIsCons = isCons(nxt);
    const nextVowel = nextIsCons && consonantHasExplicitVowel(chars, j);
    if (follower && nextVowel) {
      out += base;
      continue;
    }
    if (hasVowelBefore(chars, i) && nextVowel) {
      out += base;
      continue;
    }
    out += base + "a";
  }
  return out.replace(/aa/g, "a").replace(/uu/g, "u");
}

export function transliterate(input: string): string {
  return input
    .split(/(\s+)/)
    .map((part) => (/[\u0900-\u097F\u0980-\u09FF]/.test(part) ? transliterateWord(part) : part))
    .join("");
}

function foldRoman(input: string): string {
  let s = input;
  s = s.replace(/\b(saadhe|sadhe|sade|saade|sarhe)\b/g, "saadhe");
  s = s.replace(/\b(savva|sava|sauva)\b/g, "savva");
  s = s.replace(/\b(paune|pauna|pone)\b/g, "paune");
  s = s.replace(/\b(dhai|adhai|dhayi|arai)\b/g, "dhai");
  s = s.replace(/\b(dedh|derh|dhedh)\b/g, "dedh");
  s = s.replace(/\b(hazaar|hazar|hajaar|hajjar|hajar|thousand)\b/g, "hazaar");
  s = s.replace(/\b(hundred)\b/g, "sau");
  s = s.replace(/\b(udhaar|udhar|udhaari|udhari|credit)\b/g, "udhaar");
  s = s.replace(/\b(rupaye|rupye|rupees|rupee|rupay|rs)\b/g, "rupaye");
  s = s.replace(/\b(pachaas|pachas|pachhas|pacchas|ponchas)\b/g, "pachaas");
  s = s.replace(/\b(paanch|panch)\b/g, "paanch");
  s = s.replace(/\b(chaar)\b/g, "char");
  s = s.replace(/\b(bees|bis)\b/g, "bees");
  s = s.replace(/\b(gyarah|gyara)\b/g, "gyarah");
  s = s.replace(/\b(baaki|baqi|bakaya)\b/g, "baki");
  s = s.replace(/\b(vapas|vaapas|waapas|pherot|ferot|pherat|ferat)\b/g, "wapas");
  // Roman Bengali hundreds: "dusho" = 200, "charsho" = 400, "pachsho" = 500
  const BN_HUNDREDS: Record<string, string> = { ek: "ek", du: "do", dui: "do", tin: "teen", char: "char", pach: "paanch", panch: "paanch", chho: "chhe", sat: "saat", at: "aath", no: "nau" };
  s = s.replace(/\b(ek|dui|du|tin|char|pach|panch|chho|sat|at|no)\s?(sho|shoh|show)\b/g, (_m, n: string) => `${BN_HUNDREDS[n]} sau`);
  s = s.replace(/\b(ponchash|ponchas|panchash)\b/g, "pachaas");
  s = s.replace(/\b(cartons|karton|kartoon|cartoon)\b/g, "carton");
  s = s.replace(/\b(zyaada|jyada|jyaada|jada)\b/g, "zyada");
  s = s.replace(/\b(hisaab|hisab)\b/g, "hisaab");
  s = s.replace(/\b(theek|thik)\b/g, "theek");
  s = s.replace(/\b(haan|haa|han)\b/g, "haan");
  s = s.replace(/\b(nahin)\b/g, "nahi");
  s = s.replace(/\b(packets|pkt)\b/g, "packet");
  s = s.replace(/\b(kilos|kgs|kg)\b/g, "kilo");
  s = s.replace(/\b(pieces|pcs)\b/g, "piece");
  s = s.replace(/\b(charso|charsho|chaarso|charsau)\b/g, "char sau");
  s = s.replace(/\b(ekso|eksho)\b/g, "ek sau");
  s = s.replace(/\b(dohazaar|dohazar|dohajaar)\b/g, "do hazaar");
  s = s.replace(/\b(ek|do|teen|tin|char|paanch|chhe|saat|aath|nau|das|dui)(sau|hazaar)\b/g, "$1 $2");
  s = s.replace(/\b(\d+)(sau|hazaar)\b/g, "$1 $2");
  s = s.replace(/\b(jee)\b/g, "ji");
  s = s.replace(/\b(paid)\b/g, "paid");
  return s;
}

export function normalize(raw: string): string {
  let s = raw.normalize("NFC").replace(/[A-Z]/g, (c) => c.toLowerCase());
  s = mapDigits(s);
  s = s.replace(/(\d),(?=\d)/g, "$1");
  s = s.replace(/[₹₨।!?.,;:()"'“”‘’]/g, " ");
  s = replacePhrases(s, NATIVE);
  s = s.replace(/([\u0900-\u097F])को/g, "$1 ko ");
  s = s.replace(/([\u0980-\u09FF])কে/g, "$1 ko ");
  s = transliterate(s);
  s = s.replace(/[A-Z]/g, (c) => c.toLowerCase());
  s = replacePhrases(s, ROMAN);
  s = foldRoman(s);
  s = s.replace(/[^a-z0-9\s-]/g, " ");
  s = s.replace(/\s+/g, " ").trim();
  return s;
}

export function tokenize(normalized: string): string[] {
  return normalized.length ? normalized.split(" ") : [];
}

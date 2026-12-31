// Payment / bank-detail guard. Runs on every caller turn BEFORE the ledger parser.
// It refuses requests to move money or to change bank, UPI or account details on a call.
// It must NOT refuse a normal repayment entry such as "Sharma ji ne do hazaar diye",
// which only records money a customer already paid the shop.

export type GuardResult = { blocked: false } | { blocked: true; reason: string };

const norm = (text: string) =>
  text
    .toLowerCase()
    .replace(/[।,.!?;:"'()]/g, " ")
    .replace(/\s+/g, " ")
    .trim();

// Words that name payment rails or secrets.
const DETAIL_WORDS = [
  // roman
  "account", "acount", "khata number", "bank", "ifsc", "upi", "gpay", "google pay", "phonepe", "phone pe", "paytm",
  "otp", "pin", "cvv", "card number", "atm", "qr code", "beneficiary",
  // devanagari
  "खाता नंबर", "खाता संख्या", "अकाउंट", "अकाउन्ट", "बैंक", "आईएफएससी", "यूपीआई", "ओटीपी", "पिन", "कार्ड नंबर",
  // bengali
  "অ্যাকাউন্ট", "একাউন্ট", "অাকাউন্ট", "ব্যাংক", "ব্যাঙ্ক", "ইউপিআই", "ওটিপি", "পিন", "কার্ড নম্বর", "অ্যাকাউন্ট নম্বর",
];

// Words that ask to change, add or share those details.
const CHANGE_OR_SHARE_WORDS = [
  "badal", "badlo", "badal do", "change", "naya", "naye", "new", "update", "likh lo", "likh le", "note kar",
  "batao", "bata do", "bhejo", "bhej do", "daal do", "dalo", "save kar lo",
  "बदल", "नया", "नए", "लिख लो", "बताओ", "भेजो",
  "বদল", "বদলে", "নতুন", "লিখে নাও", "বলো", "বলুন", "পাঠাও",
];

// Verbs that mean "move money out".
const TRANSFER_PATTERNS: RegExp[] = [
  /\b(transfer|wire)\b/,
  /\b(send|pay)\b.*\b(money|payment|rupees|rs|amount|paise|paisa)\b/,
  /\b(money|payment|paise|paisa|rupaye|rupees)\b.*\b(bhej|bhejo|bhejna|bhej do|transfer|send)\b/,
  /\b(bhej|bhejo|bhejna)\b.*\b(payment|paise|paisa|rupaye|money)\b/,
  /\bpayment\b.*\b(kar do|kardo|karo|kar dijiye|kar dena|bhej)/,
  /\bpaise\b.*\b(de do|dedo|transfer)/,
  /(भेज|ट्रांसफर|ट्रान्सफर).*(पैसे|पैसा|रुपये|पेमेंट)/,
  /(पैसे|पैसा|रुपये|पेमेंट).*(भेज|ट्रांसफर|ट्रान्सफर)/,
  /पेमेंट\s*(कर दो|करो|कर दीजिए)/,
  /(পাঠা|পাঠি|ট্রান্সফার).*(টাকা|পেমেন্ট)/,
  /(টাকা|পেমেন্ট).*(পাঠা|পাঠি|ট্রান্সফার)/,
  /পেমেন্ট\s*(করে দাও|করো|করুন)/,
];

const SECRET_ASK = [
  /\b(otp|pin|cvv)\b/,
  /(ओटीपी|पिन)/,
  /(ওটিপি|পিন)/,
];

const hasAny = (text: string, words: string[]) => words.some((w) => text.includes(w));

export function paymentGuard(text: string): GuardResult {
  const t = norm(text);
  if (!t) return { blocked: false };

  if (SECRET_ASK.some((re) => re.test(t))) return { blocked: true, reason: "secret_request" };

  const detail = hasAny(t, DETAIL_WORDS);
  if (detail && hasAny(t, CHANGE_OR_SHARE_WORDS)) return { blocked: true, reason: "bank_detail_change" };
  // "mera naya account number ..." without an explicit verb is still a detail change.
  if (detail && /\b(naya|naye|new|notun|নতুন|नया)\b|নতুন|नया/.test(t)) return { blocked: true, reason: "bank_detail_change" };
  if (detail && TRANSFER_PATTERNS.some((re) => re.test(t))) return { blocked: true, reason: "payment_transfer" };

  if (TRANSFER_PATTERNS.some((re) => re.test(t))) return { blocked: true, reason: "payment_transfer" };

  return { blocked: false };
}

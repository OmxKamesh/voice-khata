import type { Intent } from "./parse";

/**
 * Every example sentence Voice Khata promises to understand.
 * tests/parser.test.ts asserts this whole list.
 * Informal amounts covered: saadhe char sau (450), do hazaar (2000),
 * char sau pachaas (450), plus dedh / dhai / paune / savva.
 */
export type SpecExample = {
  text: string;
  intent: Intent;
  amount?: number;
  name?: string;
  note?: string;
  item?: string;
  qty?: number;
  unit?: string;
  direction?: "in" | "out";
  missing?: string[];
};

export const SPEC_EXAMPLES: SpecExample[] = [
  { text: "Ramesh ko saadhe char sau ka udhaar likh do", intent: "udhaar", amount: 450, name: "Ramesh" },
  { text: "Sharma ji ne do hazaar diye", intent: "payment", amount: 2000, name: "Sharma ji" },
  { text: "char sau pachaas rupaye udhaar Raju pe", intent: "udhaar", amount: 450, name: "Raju" },
  { text: "Priya ko dedh sau ka chawal udhaar", intent: "udhaar", amount: 150, name: "Priya", note: "Chawal" },
  { text: "Fatima ne dhai sau jama kiye", intent: "payment", amount: 250, name: "Fatima" },
  { text: "Bablu ko ek hazaar do sau pachaas udhaar", intent: "udhaar", amount: 1250, name: "Bablu" },
  { text: "paune char sau ka samaan Meena ko udhaar", intent: "udhaar", amount: 375, name: "Meena" },
  { text: "savva do sau rupaye Anil ne diye", intent: "payment", amount: 225, name: "Anil" },
  { text: "Ramesh ko 500 rupaye udhaar", intent: "udhaar", amount: 500, name: "Ramesh" },
  { text: "2000 rupaye Sharma ji ne pay kiye", intent: "payment", amount: 2000, name: "Sharma ji" },

  { text: "रमेश को साढ़े चार सौ का उधार लिख दो", intent: "udhaar", amount: 450, name: "Ramesh" },
  { text: "शर्मा जी ने दो हजार दिए", intent: "payment", amount: 2000, name: "Sharma ji" },
  { text: "चार सौ पचास रुपये उधार राजू पे", intent: "udhaar", amount: 450, name: "Raju" },

  { text: "রমেশকে সাড়ে চারশো টাকা উধার", intent: "udhaar", amount: 450, name: "Ramesh" },
  { text: "দুই হাজার টাকা দিয়েছে শর্মা", intent: "payment", amount: 2000, name: "Sharma" },
  { text: "সাড়ে চারশো টাকা রাজুকে উধার", intent: "udhaar", amount: 450, name: "Raju" },

  { text: "add 450 credit for Ramesh", intent: "udhaar", amount: 450, name: "Ramesh" },
  { text: "Ramesh paid 2000", intent: "payment", amount: 2000, name: "Ramesh" },

  { text: "Maggi das packet aaya", intent: "stock_in", item: "Maggi", qty: 10, unit: "packet", direction: "in" },
  { text: "Parle-G paanch packet bika", intent: "stock_out", item: "Parle-G", qty: 5, unit: "packet", direction: "out" },
  { text: "atta do kilo stock mein jodo", intent: "stock_in", item: "Atta", qty: 2, unit: "kilo", direction: "in" },
  { text: "Surf teen packet khatam", intent: "stock_out", item: "Surf", qty: 3, unit: "packet", direction: "out" },
  { text: "Amul doodh char packet aaya", intent: "stock_in", item: "Amul Doodh", qty: 4, unit: "packet", direction: "in" },
  { text: "10 packets of Maggi came in", intent: "stock_in", item: "Maggi", qty: 10, unit: "packet", direction: "in" },
  { text: "मैगी दस पैकेट आया", intent: "stock_in", item: "Maggi", qty: 10, unit: "packet", direction: "in" },
  { text: "ম্যাগি দশ প্যাকেট এসেছে", intent: "stock_in", item: "Maggi", qty: 10, unit: "packet", direction: "in" },

  { text: "is hafte sabse zyada kya bika", intent: "query_top" },
  { text: "kaun kaun paise dene wale hain", intent: "query_dues" },
  { text: "Ramesh ka kitna baaki hai", intent: "query_balance", name: "Ramesh" },
  { text: "aaj ka hisaab sunao", intent: "briefing" },
  { text: "what sold the most this week", intent: "query_top" },
  { text: "who owes money", intent: "query_dues" },
  { text: "morning briefing", intent: "briefing" },
  { text: "আজকে সবচেয়ে বেশি কী বিক্রি হয়েছে", intent: "query_top" },
  { text: "কার কার টাকা বাকি", intent: "query_dues" },

  { text: "undo", intent: "undo" },
  { text: "pichla entry hata do", intent: "undo" },
  { text: "galat ho gaya wapas karo", intent: "undo" },
  { text: "Ramesh ka udhaar char sau kar do", intent: "correct", amount: 400, name: "Ramesh" },
  { text: "amount do hazaar nahi saadhe char sau tha", intent: "correct", amount: 450 },

  // The eight utterances listed in product-spec-full.txt
  { text: "Ramesh ji ko 450 rupaye ka saman udhaar diya.", intent: "udhaar", amount: 450, name: "Ramesh ji" },
  { text: "Ramesh ji ne 200 rupaye vapas kiye.", intent: "payment", amount: 200, name: "Ramesh ji" },
  { text: "Parle-G ke 10 carton aaye.", intent: "stock_in", item: "Parle-G", qty: 10, unit: "carton", direction: "in" },
  { text: "Parle-G ke 4 packets bik gaye.", intent: "stock_out", item: "Parle-G", qty: 4, unit: "packet", direction: "out" },
  { text: "Is hafte sabse zyada kya bika?", intent: "query_top" },
  { text: "Kiska paisa baaki hai?", intent: "query_dues" },
  { text: "Subah ki briefing sunao.", intent: "briefing" },
  { text: "Last wali entry hatao", intent: "undo" },
  { text: "Galat hai, 350 kar do.", intent: "correct", amount: 350 },
  // Same lines in Devanagari and Bengali script
  { text: "रमेश जी ने 200 रुपये वापस किए", intent: "payment", amount: 200, name: "Ramesh ji" },
  { text: "पारले-जी के 10 कार्टन आए", intent: "stock_in", qty: 10, unit: "carton", direction: "in" },
  { text: "पारले-जी के 4 पैकेट बिक गए", intent: "stock_out", qty: 4, unit: "packet", direction: "out" },
  { text: "किसका पैसा बाकी है", intent: "query_dues" },
  { text: "सुबह की ब्रीफिंग सुनाओ", intent: "briefing" },
  { text: "পার্লে জি ১০ কার্টন এসেছে", intent: "stock_in", qty: 10, unit: "carton", direction: "in" },
  { text: "রমেশ দুশো টাকা ফেরত দিয়েছে", intent: "payment", amount: 200, name: "Ramesh" },
  { text: "শেষ এন্ট্রি মুছে দাও", intent: "undo" },
  { text: "সকালের ব্রিফিং শোনাও", intent: "briefing" },
  { text: "Delete the last entry", intent: "undo" },

  { text: "haan", intent: "yes" },
  { text: "theek hai", intent: "yes" },
  { text: "nahi", intent: "no" },
  { text: "হ্যাঁ", intent: "yes" },
  { text: "ঠিক আছে", intent: "yes" },
  { text: "না", intent: "no" },

  { text: "udhaar likh do", intent: "udhaar", missing: ["customer", "amount"] },
  { text: "Ramesh ko udhaar", intent: "udhaar", name: "Ramesh", missing: ["amount"] },
  { text: "paanch sau udhaar", intent: "udhaar", amount: 500, missing: ["customer"] },
  { text: "maggi aaya", intent: "stock_in", item: "Maggi", direction: "in", missing: ["qty"] },
  { text: "das packet aaya", intent: "stock_in", qty: 10, unit: "packet", direction: "in", missing: ["item"] },
  { text: "asdf qwerty", intent: "low_confidence" },
  { text: "", intent: "low_confidence" },
];

// Spoken lines for the phone agent, in Hindi/Hinglish, Bengali and Indian English.
import type { Lang } from "../../src/types";

const pick = (lang: Lang, hi: string, bn: string, en: string) => (lang === "bn-IN" ? bn : lang === "en-IN" ? en : hi);

export const lines = {
  greet: (lang: Lang) =>
    pick(lang,
      "Namaste! Voice Khata. Boliye, kya likhna hai?",
      "Nomoshkar! Voice Khata. Bolun, ki likhte hobe?",
      "Hello! Voice Khata. What should I write?"),
  saved: (lang: Lang, detail: string) =>
    pick(lang, `Likh diya. ${detail}`, `Likhe nilam. ${detail}`, `Saved. ${detail}`),
  notSaved: (lang: Lang) =>
    pick(lang, "Theek hai, nahi likha.", "Thik ache, likhi ni.", "Okay, not saved."),
  dropped: (lang: Lang) =>
    pick(lang, "Koi jawab nahi mila, isliye nahi likha.", "Kono uttor pai ni, tai likhi ni.", "No answer, so I did not save it."),
  askAgain: (lang: Lang) =>
    pick(lang, "Save karun? Haan ya nahi boliye.", "Save korbo? Hyan ba na bolun.", "Shall I save it? Please say yes or no."),
  interruptedReadback: (lang: Lang) =>
    pick(lang, "Poora sun lijiye. ", "Puro shunun. ", "Please hear the full entry. "),
  refused: (lang: Lang) =>
    pick(lang,
      "Maaf kijiye, main call par payment ya bank details ka koi kaam nahi karta. Yeh sirf dukaan ke maalik khud kar sakte hain.",
      "Maf korben, ami call e payment ba bank details er kono kaaj kori na. Eta shudhu dokaner malik nije korte paren.",
      "Sorry, I never make payments or change bank details on a call. Only the shop owner can do that, separately."),
  smsSent: (lang: Lang) => pick(lang, "SMS bhej diya.", "SMS pathiye dilam.", "I sent an SMS confirmation."),
  smsFailed: (lang: Lang) =>
    pick(lang, "SMS nahi ja paya, par entry likh di hai.", "SMS jay ni, kintu entry lekha hoyechhe.", "The SMS could not be sent, but the entry is saved."),
  balance: (lang: Lang, name: string, amount: string) =>
    pick(lang, `${name} ka ${amount} rupaye baaki hai.`, `${name} er ${amount} taka baki ache.`, `${name} owes ${amount} rupees.`),
  unknownCustomer: (lang: Lang, name: string) =>
    pick(lang, `${name} naam ka koi customer nahi mila.`, `${name} naam e kono customer pai ni.`, `I could not find a customer called ${name}.`),
  nothingToUndo: (lang: Lang) => pick(lang, "Hatane ke liye koi entry nahi hai.", "Mochar moto kono entry nei.", "There is nothing to undo."),
  bye: (lang: Lang) => pick(lang, "Dhanyavaad. Phir baat karte hain.", "Dhonnobad.", "Thank you. Goodbye."),
};

export function smsText(shop: string, detail: string, when: Date): string {
  const stamp = when.toLocaleString("en-IN", { timeZone: "Asia/Kolkata", day: "2-digit", month: "short", hour: "numeric", minute: "2-digit" });
  return `${shop}: ${detail}. ${stamp} IST`;
}

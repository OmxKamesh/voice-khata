/**
 * A scripted counter demo. It never opens the microphone.
 * One beat injects a real utterance through the parser and confirmation,
 * then says haan by itself so a noisy hall cannot stall the pitch.
 */

export type DemoStep =
  | { type: "say"; hi: string; bn: string; en: string; capMs: number }
  | { type: "suggestion"; capMs: number }
  | { type: "heard"; text: string; capMs: number }
  | { type: "auto-yes" }
  | { type: "done"; hi: string; bn: string; en: string; capMs: number };

export const DEMO_UTTERANCE = "Ramesh ko paanch sau ka udhaar likh do";

export const DEMO_STEPS: DemoStep[] = [
  {
    type: "say",
    capMs: 9000,
    hi: "Namaste. Main Voice Khata hoon. Yeh Lakshmi Kirana ka khata hai. Aap sirf suniye. Mic ki zarurat nahi.",
    bn: "Nomoskar. Ami Voice Khata. Eta Lakshmi Kirana r khata. Apni shudhu shunun. Mic lagbe na.",
    en: "Hello. I am Voice Khata. This is Lakshmi Kirana's khata. Just listen. No microphone needed.",
  },
  { type: "suggestion", capMs: 8000 },
  {
    type: "say",
    capMs: 5000,
    hi: "Ab main ek entry likhta hoon, jaise aapne bola ho. Pehle suniye, phir haan.",
    bn: "Ekhon ami ekta entry likhchhi, jemon apni bolechen. Age shunun, tarpor haan.",
    en: "Now I will write one entry, as if you said it. First listen, then yes.",
  },
  { type: "heard", text: DEMO_UTTERANCE, capMs: 8000 },
  { type: "auto-yes" },
  { type: "suggestion", capMs: 8000 },
  {
    type: "done",
    capMs: 6000,
    hi: "Likh diya. Demo khatam. Ab aap mic dabao aur boliye, ya Madad dabaiye.",
    bn: "Lekha hoye geche. Demo sesh. Ekhon mic chhepe bolun, ba Madad chhapun.",
    en: "Saved. The demo is done. Now tap the mic and speak, or tap Help.",
  },
];

export function demoBudgetMs(steps: DemoStep[] = DEMO_STEPS): number {
  return steps.reduce((sum, step) => sum + ("capMs" in step ? step.capMs : 0), 0);
}

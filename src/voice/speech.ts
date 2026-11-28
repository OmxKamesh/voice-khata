import type { Lang } from "../types";

type Rec = {
  lang: string;
  continuous: boolean;
  interimResults: boolean;
  start: () => void;
  stop: () => void;
  abort: () => void;
  onresult: ((ev: RecEvent) => void) | null;
  onerror: ((ev: { error?: string }) => void) | null;
  onend: (() => void) | null;
};

type RecEvent = {
  resultIndex: number;
  results: ArrayLike<{ isFinal: boolean; 0: { transcript: string } }>;
};

function Recognition(): { new (): Rec } | null {
  const w = window as Window & {
    SpeechRecognition?: { new (): Rec };
    webkitSpeechRecognition?: { new (): Rec };
  };
  return w.SpeechRecognition || w.webkitSpeechRecognition || null;
}

export function canListen(): boolean {
  return Recognition() !== null;
}

export function startListen(
  lang: Lang,
  handlers: {
    onPartial: (text: string) => void;
    onFinal: (text: string) => void;
    onError: (message: string) => void;
    onEnd: () => void;
  },
): { stop: () => void } {
  const Ctor = Recognition();
  if (!Ctor) {
    handlers.onError("unsupported");
    handlers.onEnd();
    return { stop: () => undefined };
  }
  const rec = new Ctor();
  rec.lang = lang;
  rec.continuous = false;
  rec.interimResults = true;
  rec.onresult = (ev) => {
    let interim = "";
    let finalText = "";
    for (let i = ev.resultIndex; i < ev.results.length; i += 1) {
      const row = ev.results[i];
      const text = row[0]?.transcript ?? "";
      if (row.isFinal) finalText += text;
      else interim += text;
    }
    if (interim) handlers.onPartial(interim);
    if (finalText.trim()) handlers.onFinal(finalText.trim());
  };
  rec.onerror = (ev) => handlers.onError(ev.error || "speech-error");
  rec.onend = () => handlers.onEnd();
  try {
    rec.start();
  } catch {
    handlers.onError("start-failed");
    handlers.onEnd();
  }
  return {
    stop: () => {
      try {
        rec.stop();
      } catch {
        /* already stopped */
      }
    },
  };
}

export async function transcribeWithSarvam(blob: Blob, lang: Lang): Promise<string> {
  const body = new FormData();
  body.append("file", blob, "speech.webm");
  body.append("model", "saaras:v4");
  body.append("mode", "translit");
  body.append("language_code", lang);
  const res = await fetch("/api/sarvam/stt", { method: "POST", body });
  if (!res.ok) throw new Error("sarvam-stt");
  const data = (await res.json()) as { transcript?: string };
  return (data.transcript || "").trim();
}

export function startSarvamRecording(onStop: (blob: Blob) => void): { stop: () => void } | null {
  if (!navigator.mediaDevices?.getUserMedia) return null;
  const chunks: BlobPart[] = [];
  let recorder: MediaRecorder | null = null;
  let stream: MediaStream | null = null;
  let closed = false;
  navigator.mediaDevices
    .getUserMedia({ audio: true })
    .then((live) => {
      stream = live;
      if (closed) {
        live.getTracks().forEach((track) => track.stop());
        onStop(new Blob());
        return;
      }
      recorder = new MediaRecorder(live);
      recorder.ondataavailable = (ev) => {
        if (ev.data.size) chunks.push(ev.data);
      };
      recorder.onstop = () => {
        live.getTracks().forEach((track) => track.stop());
        onStop(new Blob(chunks, { type: recorder?.mimeType || "audio/webm" }));
      };
      recorder.start();
    })
    .catch(() => onStop(new Blob()));
  return {
    stop: () => {
      closed = true;
      if (recorder && recorder.state !== "inactive") recorder.stop();
      else if (!recorder) stream?.getTracks().forEach((track) => track.stop());
    },
  };
}

export async function speak(text: string, lang: Lang, useSarvam: boolean): Promise<void> {
  if (!text) return;
  if (useSarvam) {
    try {
      const res = await fetch("/api/sarvam/tts", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ text, language_code: lang }),
      });
      if (res.ok) {
        const data = (await res.json()) as { audios?: string[] };
        const b64 = data.audios?.[0];
        if (b64) {
          const audio = new Audio(`data:audio/wav;base64,${b64}`);
          await audio.play();
          return;
        }
      }
    } catch {
      /* fall back to the browser voice */
    }
  }
  if (typeof window === "undefined" || !window.speechSynthesis) return;
  const utterance = new SpeechSynthesisUtterance(text);
  utterance.lang = lang;
  utterance.rate = 0.96;
  const voices = window.speechSynthesis.getVoices();
  const voice = voices.find((item) => item.lang === lang) || voices.find((item) => item.lang.startsWith(lang.slice(0, 2)));
  if (voice) utterance.voice = voice;
  window.speechSynthesis.cancel();
  window.speechSynthesis.speak(utterance);
}

export async function sarvamConfigured(): Promise<boolean> {
  try {
    const res = await fetch("/api/config");
    if (!res.ok) return false;
    const data = (await res.json()) as { sarvam?: boolean };
    return !!data.sarvam;
  } catch {
    return false;
  }
}

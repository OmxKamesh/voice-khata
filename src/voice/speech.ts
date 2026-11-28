import type { Lang } from "../types";

type Rec = {
  lang: string;
  continuous: boolean;
  interimResults: boolean;
  maxAlternatives: number;
  start: () => void;
  stop: () => void;
  abort: () => void;
  onresult: ((ev: RecEvent) => void) | null;
  onerror: ((ev: { error?: string }) => void) | null;
  onend: (() => void) | null;
};

type RecEvent = {
  resultIndex: number;
  results: ArrayLike<{ isFinal: boolean; length: number; [index: number]: { transcript: string } }>;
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
    /** Best transcript first, then up to two alternatives. */
    onFinal: (text: string, alternatives: string[]) => void;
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
  rec.maxAlternatives = 3;
  rec.onresult = (ev) => {
    let interim = "";
    let finalText = "";
    let alternatives: string[] = [];
    for (let i = ev.resultIndex; i < ev.results.length; i += 1) {
      const row = ev.results[i];
      const text = row[0]?.transcript ?? "";
      if (row.isFinal) {
        finalText += text;
        alternatives = [];
        for (let a = 1; a < row.length; a += 1) {
          const alt = row[a]?.transcript?.trim();
          if (alt) alternatives.push(alt);
        }
      } else interim += text;
    }
    if (interim) handlers.onPartial(interim);
    if (finalText.trim()) handlers.onFinal(finalText.trim(), alternatives);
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

/**
 * Sarvam speech-to-text. Pass "unknown" to let Sarvam detect Hindi, Bengali or English;
 * the detected language comes back so the reply can use the same one.
 */
export async function transcribeWithSarvam(blob: Blob, lang: Lang | "unknown"): Promise<{ text: string; lang?: Lang }> {
  const body = new FormData();
  body.append("file", blob, "speech.webm");
  body.append("model", "saaras:v4");
  body.append("mode", "translit");
  body.append("language_code", lang);
  const res = await fetch("/api/sarvam/stt", { method: "POST", body });
  if (!res.ok) throw new Error("sarvam-stt");
  const data = (await res.json()) as { transcript?: string; language_code?: string };
  const detected = data.language_code === "hi-IN" || data.language_code === "bn-IN" || data.language_code === "en-IN" ? data.language_code : undefined;
  return { text: (data.transcript || "").trim(), lang: detected };
}

/** After speech, this much quiet ends the recording (Sarvam mode and voice notes). */
const SILENCE_MS = 1200;

/**
 * Record the mic to a Blob. Used for Sarvam speech-to-text and for offline voice notes.
 * Stops by itself about 1.2 s after the speaker goes quiet, so "haan" does not wait for a timeout.
 */
export function startSarvamRecording(onStop: (blob: Blob) => void): { stop: () => void } | null {
  if (!navigator.mediaDevices?.getUserMedia) return null;
  const chunks: BlobPart[] = [];
  let recorder: MediaRecorder | null = null;
  let stream: MediaStream | null = null;
  let closed = false;
  let audioCtx: AudioContext | null = null;
  let vadTimer: number | undefined;

  const stopRecorder = () => {
    window.clearInterval(vadTimer);
    if (audioCtx) {
      void audioCtx.close().catch(() => undefined);
      audioCtx = null;
    }
    if (recorder && recorder.state !== "inactive") recorder.stop();
  };

  /** Simple voice activity check: learn the room's noise for 300 ms, then wait for speech followed by quiet. */
  const watchSilence = (live: MediaStream) => {
    try {
      const Ctx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      audioCtx = new Ctx();
      const source = audioCtx.createMediaStreamSource(live);
      const analyser = audioCtx.createAnalyser();
      analyser.fftSize = 1024;
      source.connect(analyser);
      const buf = new Float32Array(analyser.fftSize);
      const started = Date.now();
      let noise = 0;
      let noiseSamples = 0;
      let speechMs = 0;
      let quietSince = 0;
      vadTimer = window.setInterval(() => {
        analyser.getFloatTimeDomainData(buf);
        let sum = 0;
        for (let i = 0; i < buf.length; i += 1) sum += buf[i] * buf[i];
        const rms = Math.sqrt(sum / buf.length);
        const now = Date.now();
        if (now - started < 300) {
          noise += rms;
          noiseSamples += 1;
          return;
        }
        const threshold = Math.max(0.012, (noiseSamples ? noise / noiseSamples : 0) * 2.5);
        if (rms > threshold) {
          speechMs += 100;
          quietSince = 0;
        } else if (speechMs >= 200) {
          if (!quietSince) quietSince = now;
          if (now - quietSince >= SILENCE_MS) stopRecorder();
        }
      }, 100);
    } catch {
      /* no Web Audio: the caller's time limit or a second tap stops it */
    }
  };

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
        window.clearInterval(vadTimer);
        live.getTracks().forEach((track) => track.stop());
        onStop(new Blob(chunks, { type: recorder?.mimeType || "audio/webm" }));
      };
      recorder.start();
      watchSilence(live);
    })
    .catch(() => onStop(new Blob()));
  return {
    stop: () => {
      closed = true;
      if (recorder && recorder.state !== "inactive") stopRecorder();
      else if (!recorder) stream?.getTracks().forEach((track) => track.stop());
    },
  };
}

let currentAudio: HTMLAudioElement | null = null;

export function stopSpeaking() {
  if (currentAudio) {
    currentAudio.pause();
    currentAudio = null;
  }
  if (typeof window !== "undefined" && window.speechSynthesis) window.speechSynthesis.cancel();
}

/** Speak and resolve when the voice has finished, so the app can start listening for "haan" right after. */
export async function speak(text: string, lang: Lang, useSarvam: boolean): Promise<void> {
  if (!text) return;
  stopSpeaking();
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
          currentAudio = audio;
          await new Promise<void>((resolve) => {
            audio.onended = () => resolve();
            audio.onerror = () => resolve();
            audio.play().catch(() => resolve());
          });
          if (currentAudio === audio) currentAudio = null;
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
  await new Promise<void>((resolve) => {
    let done = false;
    const finish = () => {
      if (done) return;
      done = true;
      window.clearTimeout(guard);
      resolve();
    };
    // Some browsers never fire onend; fall back to a length estimate.
    const guard = window.setTimeout(finish, Math.min(30_000, 1500 + text.length * 85));
    utterance.onend = finish;
    utterance.onerror = finish;
    window.speechSynthesis.speak(utterance);
  });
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

import { useEffect, useRef, useState } from "react";
import { commitDraft } from "./commit";
import { Sheet } from "./components/Sheet";
import { TabBar, type ScreenId } from "./components/TabBar";
import {
  answerFor,
  changeLine,
  chipPrompt,
  confirmationLine,
  giveUpLine,
  missingPrompt,
  noteReplayLine,
  noteSavedLine,
  packQuestion,
  reminderMessage,
  retryLine,
  yesNoLine,
} from "./copy";
import { addNote, clearKhata, deleteNote, listNotes, loadSnapshot, saveMeta, seedDemo } from "./db";
import { t } from "./i18n";
import {
  changeDraft,
  confirmAnswer,
  guessesFor,
  interpret,
  withPackSize,
  type Draft,
  type Interpretation,
} from "./interpret";
import { detectLang } from "./lang";
import { formatINR, formatQty, uid } from "./money";
import { matchByName } from "./parser/match";
import { parseUtterance } from "./parser/parse";
import { Briefing } from "./screens/Briefing";
import { Guide, type GuideStep } from "./screens/Guide";
import { guideDone, guideIntro, guideMore, guideNoMore, guideProblems, guideQuestion } from "./guide";
import { freshInterview, interviewSavedLine, interviewSay, reduceInterview, type InterviewState, type Pain } from "./interview";
import { applyInterview } from "./setupInterview";
import { nextSuggestion, suggestions, type Suggestion } from "./suggest";
import { DEMO_STEPS, type DemoStep } from "./demoScript";
import { Home, type ChipKind } from "./screens/Home";
import { Interview } from "./screens/Interview";
import { Khata } from "./screens/Khata";
import { Settings } from "./screens/Settings";
import { Stock } from "./screens/Stock";
import { recentActivity, shopStats } from "./stats";
import { EMPTY_SNAPSHOT, type Lang, type Snapshot, type VoiceNote } from "./types";
import {
  canListen,
  voiceConfig,
  speak,
  startListen,
  startSarvamRecording,
  stopSpeaking,
  transcribeWithSarvam,
} from "./voice/speech";

/** Everything the bottom sheet can show. */
type Pending =
  | Interpretation
  | { type: "retry"; heard: string; options: Draft[] }
  | { type: "categories"; heard: string; options: Draft[] }
  | { type: "replay-note"; note: VoiceNote };

/** Short listening window for a noisy shop. */
const LISTEN_MS = 8000;

export function App() {
  const [snap, setSnap] = useState<Snapshot>(EMPTY_SNAPSHOT);
  const [screen, setScreen] = useState<ScreenId>("home");
  const [pending, setPendingState] = useState<Pending | null>(null);
  const [typed, setTyped] = useState(() => readFlag("vk-typed"));
  const [preferSarvam, setPreferSarvam] = useState(() => localRead("vk-sarvam") !== "0");
  const [voiceReady, setVoiceReady] = useState({ stt: false, tts: false });
  const [speakOn, setSpeakOnState] = useState(() => localRead("vk-speak") !== "0");
  const [langMode, setLangModeState] = useState<Lang | "auto">(() => (localRead("vk-langmode") as Lang | "auto" | null) ?? "auto");
  const [replyLang, setReplyLang] = useState<Lang>(() => (localRead("vk-replylang") as Lang | null) ?? "hi-IN");
  const [lastSaved, setLastSaved] = useState(() => localRead("vk-last") ?? "");
  const [notes, setNotes] = useState<VoiceNote[]>([]);
  const [draft, setDraft] = useState("");
  const [listening, setListening] = useState(false);
  const [partial, setPartial] = useState("");
  const [speechOk, setSpeechOk] = useState(true);
  const [toast, setToast] = useState("");
  const [guide, setGuide] = useState<GuideStep | null>(null);
  const [interview, setInterviewState] = useState<InterviewState | null>(null);
  const [suggest, setSuggest] = useState<Suggestion | null>(null);
  const [demoOn, setDemoOn] = useState(false);
  const [painPrefer, setPainPrefer] = useState<Pain | "">(() => (localRead("vk-pain") as Pain | null) || "");
  const [online, setOnline] = useState(() => (typeof navigator === "undefined" ? true : navigator.onLine));

  const stopRef = useRef<{ stop: () => void } | null>(null);
  const timerRef = useRef<number | undefined>(undefined);
  const snapRef = useRef(snap);
  snapRef.current = snap;
  const pendingRef = useRef<Pending | null>(null);
  const failsRef = useRef(0);
  const bargeRef = useRef(0);
  const lastSpokenRef = useRef<{ text: string; lang: Lang } | null>(null);
  const noteModeRef = useRef(false);
  const interviewRef = useRef<InterviewState | null>(null);
  const demoModeRef = useRef(false);
  const suggestListenRef = useRef(false);
  const speakChain = useRef<Promise<void>>(Promise.resolve());
  const suggestRef = useRef<Suggestion | null>(null);
  const langRef = useRef<Lang>("hi-IN");
  const painRef = useRef<Pain | "">(painPrefer);
  painRef.current = painPrefer;

  function setInterview(next: InterviewState | null) {
    interviewRef.current = next;
    setInterviewState(next);
  }

  function setPending(next: Pending | null) {
    pendingRef.current = next;
    setPendingState(next);
  }

  useEffect(() => {
    loadSnapshot()
      .then((loaded) => {
        snapRef.current = loaded;
        setSnap(loaded);
        const params = new URLSearchParams(window.location.search);
        if (params.get("demo") === "1") {
          localWrite("vk-guided", "1");
          void runDemo();
          return;
        }
        const empty = loaded.customers.length === 0 && loaded.items.length === 0 && loaded.entries.length === 0;
        if (params.get("interview") === "1" || (empty && localRead("vk-interviewed") !== "1")) {
          localWrite("vk-guided", "1");
          setInterview(freshInterview(loaded.shopName));
          return;
        }
        if (localRead("vk-guided") !== "1") {
          localWrite("vk-guided", "1");
          setGuide({ step: "intro" });
          return;
        }
        refreshSuggestion(loaded, true);
      })
      .catch(() => setToast("Khata nahi khula."));
    void listNotes().then(setNotes).catch(() => undefined);
    setSpeechOk(canListen());
    voiceConfig().then(setVoiceReady);
    const on = () => {
      setOnline(true);
      noteModeRef.current = false;
    };
    const off = () => setOnline(false);
    window.addEventListener("online", on);
    window.addEventListener("offline", off);
    return () => {
      window.removeEventListener("online", on);
      window.removeEventListener("offline", off);
    };
  }, []);

  useEffect(() => {
    if (!toast) return;
    const id = window.setTimeout(() => setToast(""), 2600);
    return () => window.clearTimeout(id);
  }, [toast]);

  // Listening: Sarvam speech-to-text (saarika), then the browser. Speaking: the proxy's Cartesia/Sarvam chain, then the browser.
  const useSarvam = preferSarvam && voiceReady.stt;
  const useServerVoice = preferSarvam && voiceReady.tts;
  const serverVoiceReady = voiceReady.stt || voiceReady.tts;
  const lang: Lang = langMode === "auto" ? replyLang : langMode;
  const listenLang: Lang = langMode === "auto" ? (replyLang === "bn-IN" ? "bn-IN" : "hi-IN") : langMode;
  langRef.current = lang;
  const stats = shopStats(snap);
  const guideProblemList = guideProblems(snap, lang);

  // Guide-first: say each step out loud as it opens (nothing waits on the voice).
  const guideKey = guide ? (guide.step === "problem" || guide.step === "more" ? `${guide.step}${guide.index}` : guide.step) : "";
  useEffect(() => {
    if (!guide) return;
    let text = "";
    if (guide.step === "intro") text = guideIntro(lang);
    else if (guide.step === "ask") text = guideQuestion(lang);
    else if (guide.step === "problem") {
      const p = guideProblemList[guide.index] ?? guideProblemList[0];
      text = `${p.problem} ${p.next}`;
    } else text = guideMore(lang);
    void say(text, lang);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [guideKey]);

  const interviewKey = interview
    ? `${interview.phase}:${interview.draft.proposedShop ?? ""}:${interview.draft.pendingDebt?.amount ?? ""}:${interview.draft.debts.length}:${interview.draft.items.length}`
    : "";
  useEffect(() => {
    if (!interview) return;
    const phase = interview.phase;
    const text = interviewSay(interview, lang);
    let cancelled = false;
    void (async () => {
      await say(text, lang);
      if (cancelled || demoModeRef.current) return;
      await delay(280);
      if (cancelled || interviewRef.current?.phase !== phase) return;
      startListening("", true);
    })();
    return () => {
      cancelled = true;
      stopListening();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [interviewKey]);

  function closeGuide(spoken?: "done" | "nomore") {
    stopSpeaking();
    setGuide(null);
    if (spoken) void say(spoken === "nomore" ? guideNoMore(lang) : guideDone(lang), lang);
  }

  // Back online with voice notes waiting: transcribe them (Sarvam) or ask the owner to say them again.
  const notesRef = useRef(notes);
  notesRef.current = notes;
  useEffect(() => {
    if (!online || !notesRef.current.length) return;
    if (useSarvam) void processNote(notesRef.current[0]);
    else void say(noteReplayLine(lang), lang);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [online, useSarvam]);

  /** Speak (if voice replies are on) and resolve when done. Remembered for "play last confirmation again". */
  async function say(text: string | null, voiceLang: Lang = lang) {
    if (!text) return;
    lastSpokenRef.current = { text, lang: voiceLang };
    if (!speakOn) return;
    const job = speak(text, voiceLang, useServerVoice).then(() => undefined);
    speakChain.current = job.catch(() => undefined);
    await speakChain.current;
  }

  /** Speak, then open the mic for the answer if the same question is still on screen. */
  async function ask(text: string, voiceLang: Lang, still: Pending) {
    await say(text, voiceLang);
    if (demoModeRef.current || interviewRef.current) return;
    if (pendingRef.current === still) {
      await delay(280);
      if (pendingRef.current === still && !demoModeRef.current && !interviewRef.current) startListening();
    }
  }

  function openResult(result: Pending, voiceLang: Lang = lang) {
    if (result.type === "yes" || result.type === "no") {
      setToast(t(voiceLang, "again"));
      return;
    }
    if (result.type === "briefing") {
      setPending(null);
      setScreen("briefing");
      void say(answerFor(result, snapRef.current, voiceLang), voiceLang);
      return;
    }
    setPending(result);
    bargeRef.current = 0;
    if (result.type === "confirm") void ask(confirmationLine(result.draft, voiceLang), voiceLang, result);
    else if (result.type === "need-pack") void ask(packQuestion(result.unit, result.baseUnit, voiceLang), voiceLang, result);
    else if (result.type === "need" || result.type === "pick-customer" || result.type === "pick-balance")
      void ask(answerFor(result, snapRef.current, voiceLang) ?? "", voiceLang, result);
    else if (result.type === "retry") void ask(retryLine(voiceLang), voiceLang, result);
    else if (result.type === "categories") void say(giveUpLine(voiceLang), voiceLang);
    else if (result.type === "replay-note") void say(noteReplayLine(voiceLang), voiceLang);
    else void say(answerFor(result, snapRef.current, voiceLang), voiceLang);
  }

  function heardLang(text: string, fromSarvam?: Lang): Lang {
    if (langMode !== "auto") return langMode;
    const detected = fromSarvam ?? detectLang(text, replyLang);
    setReplyLang(detected);
    localWrite("vk-replylang", detected);
    return detected;
  }

  function onHeard(text: string, alternatives: string[] = [], detected?: Lang) {
    if (interviewRef.current) {
      const next = reduceInterview(interviewRef.current, { type: "hear", text });
      setPartial(text);
      if (next.phase === "done") {
        void finishInterview(next);
        return;
      }
      if (next.phase === "cancelled") {
        closeInterview();
        return;
      }
      setInterview(next);
      return;
    }
    if (suggestListenRef.current && !pendingRef.current) {
      const answer = confirmAnswer(text);
      if (answer.type === "yes") {
        suggestListenRef.current = false;
        acceptSuggestion();
        return;
      }
      if (answer.type === "no") {
        suggestListenRef.current = false;
        dismissSuggestion();
        return;
      }
      suggestListenRef.current = false;
    }
    const current = snapRef.current;
    const p = pendingRef.current;
    const voiceLang = heardLang(text, detected);

    // A confirmation is open: only yes, no or a corrected number count.
    if (p?.type === "confirm") {
      const answer = [text, ...alternatives].map(confirmAnswer).find((a) => a.type !== "other") ?? { type: "other" as const };
      if (answer.type === "yes") return void save(p.draft, voiceLang);
      if (answer.type === "no") return cancel(voiceLang);
      if (answer.type === "change") return openResult({ type: "confirm", draft: changeDraft(p.draft, answer.value) }, voiceLang);
      // Barge-in: another voice or an unrelated line. Ignore it and ask once more.
      if (bargeRef.current++ < 1) void ask(yesNoLine(voiceLang), voiceLang, p);
      return;
    }
    if (p?.type === "need-pack") {
      const parsed = parseUtterance(text);
      if (parsed.amounts.length) {
        const per = parsed.amounts[parsed.amounts.length - 1];
        return openResult({ type: "confirm", draft: withPackSize(p.draft, per) }, voiceLang);
      }
      if (parsed.intent === "no") return cancel(voiceLang);
      if (bargeRef.current++ < 1) void ask(packQuestion(p.unit, p.baseUnit, voiceLang), voiceLang, p);
      return;
    }
    if (p?.type === "pick-customer" || p?.type === "pick-balance") {
      const match = matchByName(text, p.options);
      if (match.type === "one") {
        if (p.type === "pick-balance") return openResult({ type: "query_balance", customerId: match.id, name: match.name }, voiceLang);
        return chooseCustomer(match.id, match.name);
      }
    }

    const heard = p?.type === "need" ? `${p.heard} ${text}` : text;
    let result = interpret(heard, current);
    if (result.type === "low_confidence") {
      for (const alt of alternatives) {
        const r = interpret(alt, current);
        if (r.type !== "low_confidence") {
          result = r;
          break;
        }
      }
    }
    if (result.type === "low_confidence") return notUnderstood(text, alternatives, voiceLang);
    failsRef.current = 0;
    openResult(result, voiceLang);
  }

  /** First miss: "Main dobara sun lu?". Second miss: "Abhi samajh nahi aaya… kaunsa?" plus up to two guesses. */
  function notUnderstood(text: string, alternatives: string[], voiceLang: Lang) {
    const current = snapRef.current;
    const options: Draft[] = [...guessesFor(text, current)];
    for (const alt of alternatives) {
      const r = interpret(alt, current);
      if (r.type === "confirm") options.push(r.draft);
    }
    failsRef.current += 1;
    if (failsRef.current >= 2) {
      failsRef.current = 0;
      openResult({ type: "categories", heard: text, options: options.slice(0, 2) }, voiceLang);
    } else {
      openResult({ type: "retry", heard: text, options: options.slice(0, 2) }, voiceLang);
    }
  }

  function cancel(voiceLang: Lang) {
    setPending(null);
    setToast(voiceLang === "en-IN" ? "Not saved" : voiceLang === "bn-IN" ? "Lekha holo na" : "Nahi likha");
  }

  async function save(draftToSave: Draft, voiceLang: Lang = lang) {
    setPending(null);
    stopListening();
    await commitDraft(draftToSave, voiceLang);
    const next = await loadSnapshot();
    snapRef.current = next;
    setSnap(next);
    const key = draftToSave.kind === "undo" ? "hataDiya" : draftToSave.kind === "correct" ? "theekKiya" : "likhLiya";
    const line = savedSummary(draftToSave, voiceLang);
    setLastSaved(line);
    localWrite("vk-last", line);
    setToast(t(voiceLang, key));
    if (!demoModeRef.current) {
      const suggestion = nextSuggestion(next, voiceLang, Date.now(), painRef.current || undefined);
      suggestRef.current = suggestion;
      setSuggest(suggestion);
      const follow = suggestion.kind === "ok" ? "" : ` ${suggestion.say}`;
      void say(`${t(voiceLang, key)}.${follow}`, voiceLang).then(() => {
        if (suggestion.kind !== "ok") armSuggestListen();
      });
    }
    setScreen(draftToSave.kind === "stock_in" || draftToSave.kind === "stock_out" ? "stock" : "home");
  }

  function stopListening() {
    window.clearTimeout(timerRef.current);
    stopRef.current?.stop();
    stopRef.current = null;
    setListening(false);
  }

  function startListening(hint = "", quiet = false) {
    if (stopRef.current) return;
    stopSpeaking();
    setPartial(hint);
    setListening(true);
    if (navigator.vibrate && navigator.userActivation?.isActive) navigator.vibrate(12);
    window.clearTimeout(timerRef.current);
    timerRef.current = window.setTimeout(() => stopListening(), LISTEN_MS);

    // No network for speech-to-text: keep the owner's words as a voice note for later.
    if (!navigator.onLine || noteModeRef.current) {
      const handle = startSarvamRecording(async (blob) => {
        setListening(false);
        stopRef.current = null;
        if (!blob.size) return;
        const note: VoiceNote = { id: uid(), blob, lang: listenLang, createdAt: Date.now() };
        await addNote(note);
        setNotes(await listNotes());
        void say(noteSavedLine(lang), lang);
      });
      if (!handle) {
        setListening(false);
        setSpeechOk(false);
        return;
      }
      stopRef.current = handle;
      return;
    }

    if (useSarvam) {
      const handle = startSarvamRecording(async (blob) => {
        setListening(false);
        stopRef.current = null;
        window.clearTimeout(timerRef.current);
        let text = "";
        let detected: Lang | undefined;
        if (blob.size) {
          try {
            const heard = await transcribeWithSarvam(blob, langMode === "auto" ? "unknown" : listenLang);
            text = heard.text;
            detected = heard.lang;
          } catch {
            text = "";
          }
        }
        if (text) {
          setPartial(text);
          onHeard(text, [], detected);
          return;
        }
        beginBrowserListen(langRef.current === "en-IN" ? "Sarvam missed that. The browser is listening." : "Sarvam nahi chala, browser sun raha hai.", quiet);
      });
      if (!handle) {
        beginBrowserListen(undefined, quiet);
        return;
      }
      stopRef.current = handle;
      return;
    }
    beginBrowserListen(undefined, quiet);
  }

  function beginBrowserListen(notice?: string, quiet = false) {
    if (!canListen()) {
      setListening(false);
      setSpeechOk(false);
      if (!quiet) {
        setToast(
          langRef.current === "en-IN"
            ? "Allow the microphone in Chrome: the lock icon, then Microphone, Allow."
            : "Chrome mein mic allow kijiye: lock icon, phir Microphone, Allow.",
        );
      }
      return;
    }
    if (notice) setToast(notice);
    if (stopRef.current) return;
    stopSpeaking();
    setListening(true);
    window.clearTimeout(timerRef.current);
    timerRef.current = window.setTimeout(() => stopListening(), LISTEN_MS);
    stopRef.current = startListen(listenLang, {
      onPartial: setPartial,
      onFinal: (text, alternatives) => {
        setPartial(text);
        onHeard(text, alternatives);
      },
      onError: (message) => {
        if (message === "unsupported" || message === "not-allowed" || message === "service-not-allowed") {
          setSpeechOk(false);
          setToast(
            langRef.current === "en-IN"
              ? "Allow the microphone in Chrome: the lock icon, then Microphone, Allow."
              : "Chrome mein mic allow kijiye: lock icon, phir Microphone, Allow.",
          );
        }
        if (message === "network") {
          noteModeRef.current = true;
          setToast(noteSavedLine(langRef.current).split(".")[0]);
        }
      },
      onEnd: () => {
        window.clearTimeout(timerRef.current);
        stopRef.current = null;
        setListening(false);
      },
    });
  }

  function toggleListen() {
    if (listening) stopListening();
    else startListening();
  }

  function onChip(kind: ChipKind) {
    suggestListenRef.current = false;
    if (kind === "briefing") {
      openResult({ type: "briefing" });
      return;
    }
    const prompt = chipPrompt(kind, lang);
    if (typed) {
      setDraft("");
      setToast(prompt);
      return;
    }
    void say(prompt, lang).then(() => startListening(prompt));
  }

  async function processNote(note: VoiceNote) {
    try {
      const heard = await transcribeWithSarvam(note.blob, langMode === "auto" ? "unknown" : note.lang);
      await deleteNote(note.id);
      setNotes(await listNotes());
      if (heard.text) {
        setPartial(heard.text);
        onHeard(heard.text, [], heard.lang);
      }
    } catch {
      setToast(t(lang, "noMic"));
    }
  }

  function playNote(note: VoiceNote) {
    const url = URL.createObjectURL(note.blob);
    const audio = new Audio(url);
    audio.onended = () => URL.revokeObjectURL(url);
    void audio.play();
  }

  async function noteAgain(note: VoiceNote) {
    if (useSarvam && navigator.onLine) return processNote(note);
    // Browser speech cannot read a recording: play it, then listen while the owner repeats it.
    await deleteNote(note.id);
    setNotes(await listNotes());
    playNote(note);
    window.setTimeout(() => startListening(), 400);
  }

  function chooseCustomer(id: string, name: string) {
    const p = pendingRef.current;
    if (p?.type !== "pick-customer") return;
    if (p.purpose === "correct") {
      const entry = snapRef.current.entries
        .filter((row) => row.customerId === id && !row.undone)
        .sort((a, b) => b.createdAt - a.createdAt)[0];
      if (!entry) {
        openResult({ type: "nothing_to_correct" });
        return;
      }
      openResult({
        type: "confirm",
        draft: { kind: "correct", target: "entry", entryId: entry.id, customerName: name, from: entry.amount, to: p.amount, transcript: p.transcript },
      });
      return;
    }
    openResult({
      type: "confirm",
      draft: { kind: p.kind, customerId: id, customerName: name, isNew: false, amount: p.amount, note: p.note, transcript: p.transcript },
    });
  }

  function refreshSuggestion(nextSnap: Snapshot, speakIt: boolean) {
    const suggestion = nextSuggestion(nextSnap, langRef.current, Date.now(), painRef.current || undefined);
    suggestRef.current = suggestion;
    setSuggest(suggestion);
    if (!speakIt || demoModeRef.current || interviewRef.current || suggestion.kind === "ok") return;
    void say(suggestion.say, langRef.current).then(() => armSuggestListen());
  }

  function armSuggestListen() {
    if (demoModeRef.current || interviewRef.current || pendingRef.current) return;
    suggestListenRef.current = true;
    void delay(280).then(() => {
      if (suggestListenRef.current && !interviewRef.current && !pendingRef.current && !demoModeRef.current) startListening("", true);
    });
  }

  function dismissSuggestion() {
    suggestListenRef.current = false;
    stopListening();
    const current = suggestRef.current;
    const list = suggestions(snapRef.current, langRef.current, Date.now(), painRef.current || undefined).filter((item) => item.id !== current?.id);
    const next = list[0];
    if (!next) {
      suggestRef.current = null;
      setSuggest(null);
      return;
    }
    suggestRef.current = next;
    setSuggest(next);
    if (!demoModeRef.current && !interviewRef.current) void say(next.say, langRef.current).then(() => armSuggestListen());
  }

  function acceptSuggestion() {
    const current = suggestRef.current;
    suggestListenRef.current = false;
    stopListening();
    if (!current) return;
    if (current.kind === "remind" && current.name) {
      const customer = snapRef.current.customers.find((row) => row.id === current.customerId);
      const href = `https://wa.me/?text=${encodeURIComponent(reminderMessage(snapRef.current.shopName, current.name, current.amount ?? 0, customer?.lang ?? langRef.current))}`;
      suggestRef.current = null;
      setSuggest(null);
      void say(
        langRef.current === "en-IN" ? "Opening WhatsApp. Nothing is sent until you press send." : "WhatsApp khol raha hoon. Bhejne se pehle aap send dabayenge.",
        langRef.current,
      );
      window.open(href, "_blank", "noopener");
      return;
    }
    if (current.kind === "reorder") {
      suggestRef.current = null;
      setSuggest(null);
      onChip("stock");
      return;
    }
    if (current.kind === "first") {
      suggestRef.current = null;
      setSuggest(null);
      startListening(langRef.current === "en-IN" ? "Say the entry" : "Entry boliye");
      return;
    }
    dismissSuggestion();
  }

  function startInterview() {
    stopListening();
    stopSpeaking();
    setGuide(null);
    setPending(null);
    suggestListenRef.current = false;
    setInterview(freshInterview(snapRef.current.shopName || "Meri dukaan"));
  }

  function closeInterview() {
    stopListening();
    stopSpeaking();
    setInterview(null);
    localWrite("vk-interviewed", "1");
    localWrite("vk-guided", "1");
    refreshSuggestion(snapRef.current, false);
  }

  async function finishInterview(state: InterviewState) {
    setInterview(null);
    stopListening();
    await applyInterview(state.draft, langRef.current, snapRef.current);
    if (state.draft.pain) {
      setPainPrefer(state.draft.pain);
      painRef.current = state.draft.pain;
      localWrite("vk-pain", state.draft.pain);
    }
    localWrite("vk-interviewed", "1");
    localWrite("vk-guided", "1");
    const loaded = await loadSnapshot();
    snapRef.current = loaded;
    setSnap(loaded);
    const line = interviewSavedLine(state.draft, langRef.current);
    setToast(langRef.current === "en-IN" ? "Khata saved" : "Khata bana diya");
    const suggestion = nextSuggestion(loaded, langRef.current, Date.now(), state.draft.pain);
    suggestRef.current = suggestion;
    setSuggest(suggestion);
    await say(`${line} ${suggestion.say}`, langRef.current);
    armSuggestListen();
  }

  function stopDemo() {
    demoModeRef.current = false;
    setDemoOn(false);
    stopSpeaking();
    stopListening();
  }

  async function runDemo() {
    if (demoModeRef.current) return;
    demoModeRef.current = true;
    setDemoOn(true);
    suggestListenRef.current = false;
    setInterview(null);
    setGuide(null);
    setPending(null);
    stopListening();
    const seeded = await seedDemo();
    if (!demoModeRef.current) return;
    snapRef.current = seeded;
    setSnap(seeded);
    setScreen("home");
    const voice = langRef.current;
    for (const step of DEMO_STEPS) {
      if (!demoModeRef.current) return;
      if (step.type === "say" || step.type === "done") {
        const text = demoLine(step, voice);
        setPartial(text);
        await raceSpeak(text, step.capMs);
      } else if (step.type === "suggestion") {
        const suggestion = nextSuggestion(snapRef.current, voice, Date.now(), painRef.current || undefined);
        suggestRef.current = suggestion;
        setSuggest(suggestion);
        await raceSpeak(suggestion.say, step.capMs);
      } else if (step.type === "heard") {
        setPartial(step.text);
        onHeard(step.text);
        await raceSpeakChain(step.capMs);
      } else if (step.type === "auto-yes") {
        const pending = pendingRef.current;
        if (pending?.type === "confirm") await save(pending.draft, voice);
      }
    }
    if (!demoModeRef.current) return;
    demoModeRef.current = false;
    setDemoOn(false);
  }

  async function raceSpeak(text: string, capMs: number) {
    if (!demoModeRef.current) return;
    const job = say(text, langRef.current).catch(() => undefined);
    const started = Date.now();
    while (Date.now() - started < capMs) {
      if (!demoModeRef.current) {
        stopSpeaking();
        return;
      }
      const finished = await Promise.race([job.then(() => "done" as const), delay(200).then(() => "tick" as const)]);
      if (finished === "done") {
        await delay(280);
        return;
      }
    }
    stopSpeaking();
  }

  async function raceSpeakChain(capMs: number) {
    const job = speakChain.current;
    const started = Date.now();
    while (Date.now() - started < capMs) {
      if (!demoModeRef.current) {
        stopSpeaking();
        return;
      }
      const finished = await Promise.race([job.then(() => "done" as const), delay(200).then(() => "tick" as const)]);
      if (finished === "done") {
        await delay(400);
        return;
      }
    }
    stopSpeaking();
  }

  return (
    <div className="desk">
      <aside className="desk-note">
        <p className="eyebrow">Scaler × Wispr · Livelihoods</p>
        <h2>Voice Khata</h2>
        <p>Voice Khata leads. It interviews the shopkeeper, sets up the khata, then suggests the next udhaar or stock step. Speak, hear it back, then say haan.</p>
      </aside>
      <div className="phone" data-testid="app" data-entry-count={snap.entries.length}>
        <main>
          {screen === "home" ? (
            <Home
              lang={lang}
              shop={snap.shopName}
              stats={stats}
              recent={recentActivity(snap)}
              typed={typed}
              draft={draft}
              listening={listening}
              partial={partial}
              speechOk={speechOk}
              lastSaved={lastSaved}
              notes={notes}
              canTranscribe={useSarvam && online}
              onDraft={setDraft}
              onSubmit={() => {
                const text = draft.trim();
                if (!text) return;
                setDraft("");
                setPartial(text);
                onHeard(text);
              }}
              onListen={toggleListen}
              onHelp={() => setGuide({ step: "intro" })}
              onChip={onChip}
              onPlayNote={playNote}
              onNoteAgain={(note) => void noteAgain(note)}
              onDiscardNote={(note) => void deleteNote(note.id).then(listNotes).then(setNotes)}
              suggestion={suggest}
              onSuggestYes={acceptSuggestion}
              onSuggestNo={dismissSuggestion}
              onDemo={() => {
                if (demoModeRef.current) stopDemo();
                else void runDemo();
              }}
              demoRunning={demoOn}
              onInterview={snap.customers.length === 0 && snap.items.length === 0 && snap.entries.length === 0 ? startInterview : undefined}
            />
          ) : null}
          {screen === "khata" ? <Khata lang={lang} snap={snap} onSpeak={(text) => void say(text)} /> : null}
          {screen === "stock" ? <Stock lang={lang} snap={snap} onSpeak={(text) => void say(text)} /> : null}
          {screen === "briefing" ? <Briefing lang={lang} snap={snap} stats={stats} onSpeak={(text) => void say(text)} /> : null}
          {screen === "settings" ? (
            <Settings
              lang={lang}
              langMode={langMode}
              speakOn={speakOn}
              canReplay={!!lastSpokenRef.current}
              onLangMode={(mode) => {
                setLangModeState(mode);
                localWrite("vk-langmode", mode);
                if (mode !== "auto") {
                  setSnap({ ...snap, lang: mode });
                  void saveMeta(snap.shopName, mode);
                }
              }}
              onSpeakOn={(on) => {
                setSpeakOnState(on);
                localWrite("vk-speak", on ? "1" : "0");
                if (!on) stopSpeaking();
              }}
              onReplay={() => {
                const last = lastSpokenRef.current;
                if (last) void speak(last.text, last.lang, useServerVoice);
              }}
              shop={snap.shopName}
              typed={typed}
              sarvamReady={serverVoiceReady}
              preferSarvam={preferSarvam}
              onShop={(value) => {
                const next = { ...snap, shopName: value };
                setSnap(next);
                void saveMeta(value, snap.lang);
              }}
              onTyped={(on) => {
                setTyped(on);
                writeFlag("vk-typed", on);
              }}
              onSarvam={(on) => {
                setPreferSarvam(on);
                localWrite("vk-sarvam", on ? "1" : "0");
              }}
              onDemo={() => {
                void seedDemo().then((next) => {
                  snapRef.current = next;
                  setSnap(next);
                  setLastSaved("");
                  localWrite("vk-last", "");
                  setScreen("home");
                  setToast(t(lang, "demo"));
                  refreshSuggestion(next, true);
                });
              }}
              onPlayDemo={() => {
                if (demoModeRef.current) stopDemo();
                else void runDemo();
              }}
              onInterview={startInterview}
              onClear={() => {
                void clearKhata().then((next) => {
                  setSnap(next);
                  setLastSaved("");
                  localWrite("vk-last", "");
                  setToast(t(lang, "clear"));
                });
              }}
            />
          ) : null}
        </main>
        {!online ? <p className="offline">{t(lang, "offline")}</p> : null}
        {toast ? (
          <p className="toast" role="status">
            {toast}
          </p>
        ) : null}
        <TabBar
          lang={lang}
          screen={screen}
          onChange={(id) => {
            setScreen(id);
            if (listening) stopListening();
          }}
        />
        {guide && !interview ? (
          <Guide lang={lang} snap={snap} state={guide} problems={guideProblemList} onStep={setGuide} onClose={closeGuide} />
        ) : null}
        {pending && !guide && !interview ? (
          <PendingSheet
            pending={pending}
            snap={snap}
            lang={lang}
            listening={listening}
            onYes={() => {
              if (pending.type === "confirm") void save(pending.draft);
            }}
            onNo={() => {
              stopListening();
              stopSpeaking();
              setPending(null);
            }}
            onChange={() => {
              void say(changeLine(lang), lang).then(() => startListening());
            }}
            onListen={toggleListen}
            onPickCustomer={chooseCustomer}
            onPickBalance={(id, name) => openResult({ type: "query_balance", customerId: id, name })}
            onGuess={(d) => openResult({ type: "confirm", draft: d })}
            onCategory={(kind) => {
              setPending(null);
              if (kind === "briefing") openResult({ type: "briefing" });
              else {
                const prompt = chipPrompt(kind === "stock" ? "stock" : "udhaar", lang);
                void say(prompt, lang).then(() => startListening(prompt));
              }
            }}
          />
        ) : null}
        {interview ? (
          <Interview
            lang={lang}
            state={interview}
            listening={listening}
            partial={partial}
            onHear={(text) => onHeard(text)}
            onYes={() => {
              const current = interviewRef.current;
              if (!current) return;
              const next = reduceInterview(current, { type: "yes" });
              if (next.phase === "done") void finishInterview(next);
              else if (next.phase === "cancelled") closeInterview();
              else setInterview(next);
            }}
            onNo={() => {
              const current = interviewRef.current;
              if (!current) return;
              const next = reduceInterview(current, { type: "no" });
              if (next.phase === "cancelled") closeInterview();
              else setInterview(next);
            }}
            onSkip={() => {
              const current = interviewRef.current;
              if (!current) return;
              const next = reduceInterview(current, { type: "skip" });
              if (next.phase === "done" || next.phase === "cancelled") closeInterview();
              else setInterview(next);
            }}
            onClose={() => closeInterview()}
          />
        ) : null}
      </div>
    </div>
  );
}

function delay(ms: number) {
  return new Promise<void>((resolve) => window.setTimeout(resolve, ms));
}

function demoLine(step: Extract<DemoStep, { type: "say" | "done" }>, voice: Lang): string {
  if (voice === "en-IN") return step.en;
  if (voice === "bn-IN") return step.bn;
  return step.hi;
}

/** One line for "Last saved" on Home. */
function savedSummary(draft: Draft, lang: Lang): string {
  if (draft.kind === "udhaar" || draft.kind === "payment") {
    return `${draft.customerName} · ${formatINR(draft.amount)} ${draft.kind === "udhaar" ? t(lang, "udhaar") : t(lang, "payment")}`;
  }
  if (draft.kind === "stock_in" || draft.kind === "stock_out") {
    return `${draft.itemName} · ${draft.kind === "stock_in" ? "+" : "−"}${formatQty(draft.qty)} ${draft.unit}`;
  }
  if (draft.kind === "undo") return `${t(lang, "hataDiya")} · ${draft.summary}`;
  if (draft.kind === "correct") return `${draft.customerName} · ${formatQty(draft.from)} → ${formatQty(draft.to)}`;
  return "";
}

function PendingSheet({
  pending,
  snap,
  lang,
  listening,
  onYes,
  onNo,
  onChange,
  onListen,
  onPickCustomer,
  onPickBalance,
  onGuess,
  onCategory,
}: {
  pending: Pending;
  snap: Snapshot;
  lang: Lang;
  listening: boolean;
  onYes: () => void;
  onNo: () => void;
  onChange: () => void;
  onListen: () => void;
  onPickCustomer: (id: string, name: string) => void;
  onPickBalance: (id: string, name: string) => void;
  onGuess: (draft: Draft) => void;
  onCategory: (kind: "udhaar" | "payment" | "stock" | "briefing") => void;
}) {
  const micBtn = (
    <button
      type="button"
      className={listening ? "icon-btn is-listening" : "icon-btn"}
      data-testid="sheet-mic"
      onClick={onListen}
      aria-label={t(lang, "listen")}
    >
      ●
    </button>
  );

  if (pending.type === "confirm") {
    const draft = pending.draft;
    const line = confirmationLine(draft, lang);
    const badge =
      (draft.kind === "udhaar" || draft.kind === "payment") && draft.isNew
        ? t(lang, "newCustomer")
        : (draft.kind === "stock_in" || draft.kind === "stock_out") && draft.isNew
          ? t(lang, "newItem")
          : "";
    return (
      <Sheet title={line}>
        {badge ? <p className="badge">{badge}</p> : null}
        <ConfirmBody draft={draft} lang={lang} />
        <p className="heard">
          {t(lang, "heard")}: {draft.transcript}
        </p>
        <div className="btn-row">
          {micBtn}
          <button type="button" className="btn ghost" data-testid="confirm-no" onClick={onNo}>
            {t(lang, "no")}
          </button>
          <button type="button" className="btn ghost" data-testid="confirm-change" onClick={onChange}>
            {t(lang, "change")}
          </button>
          <button type="button" className="btn solid" data-testid="confirm-yes" onClick={onYes}>
            {t(lang, "yes")}
          </button>
        </div>
      </Sheet>
    );
  }
  if (pending.type === "need-pack") {
    return (
      <Sheet title={packQuestion(pending.unit, pending.baseUnit, lang)}>
        <div className="confirm-body">
          <p>{pending.draft.itemName}</p>
          <strong>
            {formatQty(pending.draft.qty)} {pending.unit}
          </strong>
          <span>
            1 {pending.unit} = ? {pending.baseUnit}
          </span>
        </div>
        <div className="btn-row">
          {micBtn}
          <button type="button" className="btn ghost" onClick={onNo}>
            {t(lang, "no")}
          </button>
        </div>
      </Sheet>
    );
  }
  if (pending.type === "pick-customer" || pending.type === "pick-balance") {
    return (
      <Sheet title={answerFor(pending, snap, lang) ?? t(lang, "which")}>
        <div className="pick-list">
          {pending.options.map((option) => (
            <button
              key={option.id}
              type="button"
              className="btn solid wide"
              onClick={() =>
                pending.type === "pick-balance" ? onPickBalance(option.id, option.name) : onPickCustomer(option.id, option.name)
              }
            >
              {option.name}
            </button>
          ))}
        </div>
        <button type="button" className="btn ghost wide" onClick={onNo}>
          {t(lang, "no")}
        </button>
      </Sheet>
    );
  }
  if (pending.type === "retry" || pending.type === "categories") {
    const title = pending.type === "retry" ? retryLine(lang) : giveUpLine(lang);
    return (
      <Sheet title={title}>
        <p className="heard" data-testid="answer-text">
          {t(lang, "heard")}: {pending.heard}
        </p>
        {pending.options.length ? (
          <div className="pick-list" data-testid="guesses">
            {pending.options.map((d, i) => (
              <button key={i} type="button" className="btn ghost wide" onClick={() => onGuess(d)}>
                {savedSummary(d, lang)}?
              </button>
            ))}
          </div>
        ) : null}
        {pending.type === "retry" ? (
          <button type="button" className="btn solid wide" data-testid="need-again" onClick={onListen}>
            {t(lang, "tryAgain")}
          </button>
        ) : (
          <div className="chips chips-4" data-testid="categories">
            <button type="button" className="chip" onClick={() => onCategory("udhaar")}>
              {t(lang, "udhaar")}
            </button>
            <button type="button" className="chip" onClick={() => onCategory("payment")}>
              {t(lang, "payment")}
            </button>
            <button type="button" className="chip" onClick={() => onCategory("stock")}>
              {t(lang, "stockChip")}
            </button>
            <button type="button" className="chip" onClick={() => onCategory("briefing")}>
              {t(lang, "briefing")}
            </button>
          </div>
        )}
        <button type="button" className="btn ghost wide" onClick={onNo}>
          {t(lang, "close")}
        </button>
      </Sheet>
    );
  }
  if (pending.type === "replay-note") return null;
  const line =
    pending.type === "need" ? missingPrompt(pending.missing[0] ?? "amount", lang) : (answerFor(pending, snap, lang) ?? "");
  return (
    <Sheet title={line || t(lang, "again")}>
      <p className="answer" data-testid="answer-text">
        {line}
      </p>
      {pending.type === "need" ? (
        <button type="button" className="btn solid wide" data-testid="need-again" onClick={onListen}>
          {t(lang, "again")}
        </button>
      ) : null}
      <button type="button" className="btn ghost wide" onClick={onNo}>
        {t(lang, "close")}
      </button>
    </Sheet>
  );
}

function ConfirmBody({ draft, lang }: { draft: Draft; lang: Lang }) {
  if (draft.kind === "udhaar" || draft.kind === "payment") {
    return (
      <div className="confirm-body">
        <p>{draft.customerName}</p>
        <strong data-testid="confirm-amount">{formatINR(draft.amount)}</strong>
        <span>{draft.kind === "udhaar" ? t(lang, "udhaar") : t(lang, "payment")}</span>
      </div>
    );
  }
  if (draft.kind === "stock_in" || draft.kind === "stock_out") {
    return (
      <div className="confirm-body">
        <p>{draft.itemName}</p>
        <strong data-testid="confirm-amount">
          {formatQty(draft.qty)} {draft.unit}
        </strong>
        <span>
          {draft.kind === "stock_in" ? t(lang, "in") : t(lang, "out")}
          {draft.baseUnit !== draft.unit ? ` · ${formatQty(draft.baseQty)} ${draft.baseUnit}` : ""}
        </span>
      </div>
    );
  }
  if (draft.kind === "undo") {
    return (
      <div className="confirm-body">
        <p>Undo</p>
        <strong>{draft.summary}</strong>
      </div>
    );
  }
  if (draft.kind !== "correct") return null;
  const unit = draft.unit ? ` ${draft.unit}` : "";
  return (
    <div className="confirm-body">
      <p>{draft.customerName}</p>
      <strong data-testid="confirm-amount">
        {draft.target === "move" ? `${formatQty(draft.from)}${unit} → ${formatQty(draft.to)}${unit}` : `${formatINR(draft.from)} → ${formatINR(draft.to)}`}
      </strong>
    </div>
  );
}

function readFlag(key: string): boolean {
  return localRead(key) === "1";
}

function writeFlag(key: string, on: boolean) {
  localWrite(key, on ? "1" : "0");
}

function localRead(key: string): string | null {
  try {
    return localStorage.getItem(key);
  } catch {
    return null;
  }
}

function localWrite(key: string, value: string) {
  try {
    localStorage.setItem(key, value);
  } catch {
    /* private mode */
  }
}

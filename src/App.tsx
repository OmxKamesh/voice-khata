import { useEffect, useRef, useState } from "react";
import { commitDraft } from "./commit";
import { Sheet } from "./components/Sheet";
import { TabBar, type ScreenId } from "./components/TabBar";
import { answerFor, confirmationLine, missingPrompt } from "./copy";
import { clearKhata, loadSnapshot, saveMeta, seedDemo } from "./db";
import { t } from "./i18n";
import { interpret, type Draft, type Interpretation } from "./interpret";
import { formatINR } from "./money";
import { Briefing } from "./screens/Briefing";
import { Home } from "./screens/Home";
import { Khata } from "./screens/Khata";
import { Settings } from "./screens/Settings";
import { Stock } from "./screens/Stock";
import { recentActivity, shopStats } from "./stats";
import { EMPTY_SNAPSHOT, type Lang, type Snapshot } from "./types";
import { canListen, sarvamConfigured, speak, startListen, startSarvamRecording, transcribeWithSarvam } from "./voice/speech";

export function App() {
  const [snap, setSnap] = useState<Snapshot>(EMPTY_SNAPSHOT);
  const [screen, setScreen] = useState<ScreenId>("home");
  const [pending, setPending] = useState<Interpretation | null>(null);
  const [typed, setTyped] = useState(() => readFlag("vk-typed"));
  const [preferSarvam, setPreferSarvam] = useState(() => localRead("vk-sarvam") !== "0");
  const [sarvamReady, setSarvamReady] = useState(false);
  const [draft, setDraft] = useState("");
  const [listening, setListening] = useState(false);
  const [partial, setPartial] = useState("");
  const [speechOk, setSpeechOk] = useState(true);
  const [toast, setToast] = useState("");
  const [online, setOnline] = useState(() => (typeof navigator === "undefined" ? true : navigator.onLine));
  const stopRef = useRef<{ stop: () => void } | null>(null);
  const snapRef = useRef(snap);
  snapRef.current = snap;

  useEffect(() => {
    loadSnapshot()
      .then(setSnap)
      .catch(() => setToast("Khata nahi khula."));
    setSpeechOk(canListen());
    sarvamConfigured().then(setSarvamReady);
    const on = () => setOnline(true);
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
    const id = window.setTimeout(() => setToast(""), 2400);
    return () => window.clearTimeout(id);
  }, [toast]);

  const lang = snap.lang;
  const stats = shopStats(snap);
  const useSarvam = preferSarvam && sarvamReady;

  function say(text: string | null, voiceLang: Lang = lang) {
    if (text) void speak(text, voiceLang, useSarvam);
  }

  function openResult(result: Interpretation, voiceLang: Lang = snapRef.current.lang) {
    if (result.type === "yes" || result.type === "no") {
      setToast(t(voiceLang, "again"));
      return;
    }
    if (result.type === "briefing") {
      setPending(null);
      setScreen("briefing");
      say(answerFor(result, snapRef.current, voiceLang), voiceLang);
      return;
    }
    setPending(result);
    if (result.type === "confirm") say(confirmationLine(result.draft, voiceLang), voiceLang);
    else if (result.type === "pick-customer" || result.type === "pick-balance") say(t(voiceLang, "which"), voiceLang);
    else say(answerFor(result, snapRef.current, voiceLang), voiceLang);
  }

  function onHeard(text: string) {
    const current = snapRef.current;
    const heard = pending?.type === "need" ? `${pending.heard} ${text}` : text;
    const result = interpret(heard, current);
    if (pending?.type === "confirm") {
      if (result.type === "yes") {
        void save(pending.draft);
        return;
      }
      if (result.type === "no") {
        setPending(null);
        return;
      }
    }
    openResult(result, current.lang);
  }

  async function save(draftToSave: Draft) {
    await commitDraft(draftToSave);
    const next = await loadSnapshot();
    setSnap(next);
    setPending(null);
    const key = draftToSave.kind === "undo" ? "hataDiya" : draftToSave.kind === "correct" ? "theekKiya" : "likhLiya";
    setToast(t(next.lang, key));
    setScreen(draftToSave.kind === "stock_in" || draftToSave.kind === "stock_out" ? "stock" : "home");
  }

  function stopListening() {
    stopRef.current?.stop();
    stopRef.current = null;
    setListening(false);
  }

  function toggleListen() {
    if (listening) {
      stopListening();
      return;
    }
    setPartial("");
    setListening(true);
    if (navigator.vibrate) navigator.vibrate(12);
    if (useSarvam) {
      const handle = startSarvamRecording(async (blob) => {
        setListening(false);
        if (!blob.size) {
          setSpeechOk(false);
          return;
        }
        try {
          const text = await transcribeWithSarvam(blob, snapRef.current.lang);
          if (text) onHeard(text);
        } catch {
          setToast(t(snapRef.current.lang, "noMic"));
        }
      });
      if (!handle) {
        setListening(false);
        setSpeechOk(false);
        return;
      }
      stopRef.current = handle;
      return;
    }
    stopRef.current = startListen(snap.lang, {
      onPartial: setPartial,
      onFinal: (text) => onHeard(text),
      onError: (message) => {
        if (message === "unsupported" || message === "not-allowed" || message === "service-not-allowed") setSpeechOk(false);
      },
      onEnd: () => setListening(false),
    });
  }

  function chooseCustomer(id: string, name: string) {
    if (pending?.type !== "pick-customer") return;
    if (pending.purpose === "correct") {
      const entry = snap.entries
        .filter((row) => row.customerId === id && !row.undone)
        .sort((a, b) => b.createdAt - a.createdAt)[0];
      if (!entry) {
        openResult({ type: "nothing_to_correct" });
        return;
      }
      openResult({
        type: "confirm",
        draft: {
          kind: "correct",
          entryId: entry.id,
          customerName: name,
          from: entry.amount,
          to: pending.amount,
          transcript: pending.transcript,
        },
      });
      return;
    }
    openResult({
      type: "confirm",
      draft: {
        kind: pending.kind,
        customerId: id,
        customerName: name,
        isNew: false,
        amount: pending.amount,
        note: pending.note,
        transcript: pending.transcript,
      },
    });
  }

  return (
    <div className="desk">
      <aside className="desk-note">
        <p className="eyebrow">Scaler × Wispr · Livelihoods</p>
        <h2>Voice Khata</h2>
        <p>A voice-first udhaar, payment and stock ledger for a small shop. Speak, hear it back, then say haan.</p>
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
              onDraft={setDraft}
              onSubmit={() => {
                const text = draft.trim();
                if (!text) return;
                setDraft("");
                onHeard(text);
              }}
              onListen={toggleListen}
              onChip={(phrase) => {
                if (typed) {
                  setDraft(phrase);
                  return;
                }
                setPartial(phrase);
                toggleListen();
              }}
            />
          ) : null}
          {screen === "khata" ? <Khata lang={lang} snap={snap} /> : null}
          {screen === "stock" ? <Stock lang={lang} snap={snap} /> : null}
          {screen === "briefing" ? (
            <Briefing lang={lang} snap={snap} stats={stats} onSpeak={(text) => say(text)} />
          ) : null}
          {screen === "settings" ? (
            <Settings
              lang={lang}
              shop={snap.shopName}
              typed={typed}
              sarvamReady={sarvamReady}
              preferSarvam={preferSarvam}
              onShop={(value) => {
                const next = { ...snap, shopName: value };
                setSnap(next);
                void saveMeta(value, snap.lang);
              }}
              onLang={(nextLang) => {
                const next = { ...snap, lang: nextLang };
                setSnap(next);
                void saveMeta(snap.shopName, nextLang);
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
                  setSnap(next);
                  setScreen("home");
                  setToast(t(next.lang, "demo"));
                });
              }}
              onClear={() => {
                void clearKhata().then((next) => {
                  setSnap(next);
                  setToast(t(next.lang, "clear"));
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
        {pending ? (
          <PendingSheet
            pending={pending}
            snap={snap}
            lang={lang}
            onYes={() => {
              if (pending.type === "confirm") void save(pending.draft);
            }}
            onNo={() => setPending(null)}
            onListen={toggleListen}
            onPickCustomer={chooseCustomer}
            onPickBalance={(id, name) => openResult({ type: "query_balance", customerId: id, name })}
          />
        ) : null}
      </div>
    </div>
  );
}

function PendingSheet({
  pending,
  snap,
  lang,
  onYes,
  onNo,
  onListen,
  onPickCustomer,
  onPickBalance,
}: {
  pending: Interpretation;
  snap: Snapshot;
  lang: Lang;
  onYes: () => void;
  onNo: () => void;
  onListen: () => void;
  onPickCustomer: (id: string, name: string) => void;
  onPickBalance: (id: string, name: string) => void;
}) {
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
          <button type="button" className="icon-btn" data-testid="sheet-mic" onClick={onListen} aria-label={t(lang, "listen")}>
            ●
          </button>
          <button type="button" className="btn ghost" data-testid="confirm-no" onClick={onNo}>
            {t(lang, "no")}
          </button>
          <button type="button" className="btn solid" data-testid="confirm-yes" onClick={onYes}>
            {t(lang, "yes")}
          </button>
        </div>
      </Sheet>
    );
  }
  if (pending.type === "pick-customer" || pending.type === "pick-balance") {
    return (
      <Sheet title={t(lang, "which")}>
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
          {draft.qty} {draft.unit}
        </strong>
        <span>{draft.kind === "stock_in" ? t(lang, "in") : t(lang, "out")}</span>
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
  return (
    <div className="confirm-body">
      <p>{draft.customerName}</p>
      <strong data-testid="confirm-amount">
        {formatINR(draft.from)} → {formatINR(draft.to)}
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

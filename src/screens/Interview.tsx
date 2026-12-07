import { interviewExamples, interviewProgress, interviewSay, isConfirmPhase, type InterviewState } from "../interview";
import type { Lang } from "../types";

function L(lang: Lang, hi: string, bn: string, en: string): string {
  if (lang === "en-IN") return en;
  if (lang === "bn-IN") return bn;
  return hi;
}

/** Full-screen spoken interview. Example chips are there so a noisy hall never leaves the shopkeeper stuck. */
export function Interview({
  lang,
  state,
  listening,
  partial,
  onHear,
  onYes,
  onNo,
  onSkip,
  onClose,
}: {
  lang: Lang;
  state: InterviewState;
  listening: boolean;
  partial: string;
  onHear: (text: string) => void;
  onYes: () => void;
  onNo: () => void;
  onSkip: () => void;
  onClose: () => void;
}) {
  const say = interviewSay(state, lang);
  const examples = interviewExamples(state, lang);
  const progress = interviewProgress(state.phase);
  const confirm = isConfirmPhase(state.phase);
  return (
    <div className="interview" role="dialog" aria-modal="true" aria-label={say} data-testid="interview" data-phase={state.phase}>
      <header className="interview-top">
        <p className="eyebrow">
          {L(lang, "Awaaz se khata", "Awaaz e khata", "Voice setup")} · {progress.step}/{progress.total}
        </p>
        <button type="button" className="help-btn" data-testid="interview-close" onClick={onClose}>
          {L(lang, "Band", "Bondho", "Close")}
        </button>
      </header>
      <h2 data-testid="interview-say">{say}</h2>
      <p className={listening ? "partial heard-big" : "partial"} data-testid="interview-heard">
        {listening ? L(lang, "Sun rahe hain… aap boliye", "Shunchhi… bolun", "Listening… go ahead") : partial ? `${L(lang, "Suna", "Shunechhi", "Heard")}: ${partial}` : L(lang, "Mic khud khulega. Ya neeche ka button dabaiye.", "Mic nije khulbe. Ba nicher button chhapun.", "The mic opens by itself. Or tap a button below.")}
      </p>
      {examples.length ? (
        <div className="chips chips-4" data-testid="interview-examples">
          {examples.map((example) => (
            <button key={example} type="button" className="chip" onClick={() => onHear(example)}>
              {example}
            </button>
          ))}
        </div>
      ) : null}
      {confirm ? (
        <div className="btn-row">
          <button type="button" className="btn ghost" data-testid="interview-no" onClick={onNo}>
            {L(lang, "Nahi, dobara", "Na, abar", "No, again")}
          </button>
          <button type="button" className="btn solid" data-testid="interview-yes" onClick={onYes}>
            {state.phase === "draft" ? L(lang, "Haan, bana do", "Haan, banao", "Yes, save it") : L(lang, "Haan, sahi hai", "Haan, thik", "Yes, that's right")}
          </button>
        </div>
      ) : (
        <button type="button" className="btn ghost wide" data-testid="interview-skip" onClick={onSkip}>
          {L(lang, "Baad mein", "Pore", "Not now")}
        </button>
      )}
      <form
        className="typed interview-type"
        onSubmit={(event) => {
          event.preventDefault();
          const data = new FormData(event.currentTarget);
          const text = String(data.get("line") ?? "").trim();
          if (text) onHear(text);
          event.currentTarget.reset();
        }}
      >
        <label htmlFor="interview-line">{L(lang, "Shabdon se, agar shor ho", "Lekhay, jodi shor hoy", "Type it if the hall is noisy")}</label>
        <input id="interview-line" name="line" data-testid="interview-type" autoComplete="off" />
      </form>
    </div>
  );
}

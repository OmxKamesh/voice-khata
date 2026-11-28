import type { ReactNode } from "react";
import { reminderMessage } from "../copy";
import { GUIDE_EXAMPLES, guideIntro, guideMore, guideQuestion, type GuideProblem } from "../guide";
import type { Lang, Snapshot } from "../types";

export type GuideStep = { step: "intro" } | { step: "ask" } | { step: "problem"; index: number } | { step: "more"; index: number };

const T = {
  hi: {
    title: "Madad",
    examples: "Aap aise bol sakte hain",
    next: "Aage",
    tell: "Dukaan dekh ke batao",
    own: "Main khud bolunga",
    ok: "Theek hai",
    remind: "Reminder bhejo",
    yes: "Haan",
    no: "Nahi",
    nextStep: "Agla kadam",
  },
  en: {
    title: "Help",
    examples: "You can say things like",
    next: "Next",
    tell: "Look at my shop and tell me",
    own: "I will speak myself",
    ok: "Okay",
    remind: "Send reminder",
    yes: "Yes",
    no: "No",
    nextStep: "Next step",
  },
};

/** Guide-first sheet: what the app can do, the question, the main problem and next step, then "any other problem?". */
export function Guide({
  lang,
  snap,
  state,
  problems,
  onStep,
  onClose,
}: {
  lang: Lang;
  snap: Snapshot;
  state: GuideStep;
  problems: GuideProblem[];
  onStep: (next: GuideStep) => void;
  onClose: (spoken?: "done" | "nomore") => void;
}) {
  const x = lang === "en-IN" ? T.en : T.hi;
  const key = lang === "en-IN" ? "en" : "hi";
  let heading = x.title;
  let body: ReactNode;

  if (state.step === "intro") {
    heading = guideIntro(lang);
    body = (
      <>
        <p className="hint">{x.examples}:</p>
        <ul className="guide-list" data-testid="guide-examples">
          {GUIDE_EXAMPLES.map((ex) => (
            <li key={ex.id}>
              <small>{ex.label[key]}</small>
              <strong>“{ex.phrase}”</strong>
            </li>
          ))}
        </ul>
        <button type="button" className="btn solid wide" data-testid="guide-next" onClick={() => onStep({ step: "ask" })}>
          {x.next}
        </button>
      </>
    );
  } else if (state.step === "ask") {
    heading = guideQuestion(lang);
    body = (
      <div className="btn-row guide-row">
        <button type="button" className="btn ghost" data-testid="guide-own" onClick={() => onClose("done")}>
          {x.own}
        </button>
        <button type="button" className="btn solid" data-testid="guide-tell" onClick={() => onStep({ step: "problem", index: 0 })}>
          {x.tell}
        </button>
      </div>
    );
  } else if (state.step === "problem") {
    const p = problems[state.index] ?? problems[0];
    heading = p.problem;
    const customer = p.customerId ? snap.customers.find((c) => c.id === p.customerId) : undefined;
    const href =
      p.kind === "debt" && p.name
        ? `https://wa.me/?text=${encodeURIComponent(reminderMessage(snap.shopName, p.name, p.amount ?? 0, customer?.lang ?? lang))}`
        : "";
    body = (
      <>
        <p className="guide-next" data-testid="guide-problem-next">
          <small>{x.nextStep}</small>
          {p.next}
        </p>
        <div className="btn-row guide-row">
          {href ? (
            <a className="btn solid wa" data-testid="guide-remind" href={href} target="_blank" rel="noreferrer">
              {x.remind}
            </a>
          ) : null}
          <button type="button" className="btn ghost" data-testid="guide-ok" onClick={() => onStep({ step: "more", index: state.index })}>
            {x.ok}
          </button>
        </div>
      </>
    );
  } else {
    heading = guideMore(lang);
    const more = state.index + 1 < problems.length;
    body = (
      <div className="btn-row guide-row">
        <button type="button" className="btn ghost" data-testid="guide-no" onClick={() => onClose("done")}>
          {x.no}
        </button>
        <button
          type="button"
          className="btn solid"
          data-testid="guide-yes"
          onClick={() => (more ? onStep({ step: "problem", index: state.index + 1 }) : onClose("nomore"))}
        >
          {x.yes}
        </button>
      </div>
    );
  }

  return (
    <div className="backdrop" role="presentation">
      <div className="sheet" role="dialog" aria-modal="true" aria-label={heading} data-testid="guide-sheet" data-step={state.step}>
        <div className="sheet-handle" />
        <h2 data-testid="guide-heading">{heading}</h2>
        {body}
      </div>
    </div>
  );
}

import { useRef } from "react";
import { t } from "../i18n";
import { formatINR, formatQty } from "../money";
import type { Suggestion } from "../suggest";
import type { Activity, ShopStats } from "../stats";
import { formatDay } from "../time";
import type { Lang, VoiceNote } from "../types";

export type ChipKind = "udhaar" | "stock" | "briefing";

const CHIPS: { id: ChipKind; key: "chipUdhaar" | "chipStock" | "chipBriefing" }[] = [
  { id: "udhaar", key: "chipUdhaar" },
  { id: "stock", key: "chipStock" },
  { id: "briefing", key: "chipBriefing" },
];

export function Home({
  lang,
  shop,
  stats,
  recent,
  typed,
  draft,
  listening,
  partial,
  speechOk,
  lastSaved,
  notes,
  canTranscribe,
  onDraft,
  onSubmit,
  onListen,
  onChip,
  onHelp,
  onPlayNote,
  onNoteAgain,
  onDiscardNote,
  suggestion,
  onSuggestYes,
  onSuggestNo,
  onDemo,
  demoRunning,
  onInterview,
}: {
  lang: Lang;
  shop: string;
  stats: ShopStats;
  recent: Activity[];
  typed: boolean;
  draft: string;
  listening: boolean;
  partial: string;
  speechOk: boolean;
  lastSaved: string;
  notes: VoiceNote[];
  canTranscribe: boolean;
  onDraft: (value: string) => void;
  onSubmit: () => void;
  onListen: () => void;
  onChip: (kind: ChipKind) => void;
  onHelp: () => void;
  onPlayNote: (note: VoiceNote) => void;
  onNoteAgain: (note: VoiceNote) => void;
  onDiscardNote: (note: VoiceNote) => void;
  suggestion?: Suggestion | null;
  onSuggestYes?: () => void;
  onSuggestNo?: () => void;
  onDemo?: () => void;
  demoRunning?: boolean;
  onInterview?: () => void;
}) {
  // Push-to-talk: tap to start/stop, or hold and release to stop.
  const pressedAt = useRef(0);
  const startedByPress = useRef(false);

  return (
    <section className={suggestion ? "screen home has-suggest" : "screen home"}>
      <header className="top">
        <div>
          <p className="eyebrow">{shop}</p>
          <h1>{t(lang, "app")}</h1>
        </div>
        <div className="top-right">
          <button type="button" className="help-btn" data-testid="help-button" onClick={onHelp}>
            {lang === "en-IN" ? "Help" : "Madad"}
          </button>
          <p className="saved">{t(lang, "saved")}</p>
        </div>
      </header>

      <div className="due-card">
        <p>{t(lang, "due")}</p>
        <strong data-testid="total-due">{formatINR(stats.totalDue)}</strong>
        <span>
          {stats.debtorCount} {t(lang, "people")}
          {stats.low.length ? ` · ${stats.low.length} ${t(lang, "low")}` : ""}
        </span>
      </div>

      {suggestion ? (
        <div className="suggest" data-testid="suggestion">
          <p className="eyebrow">{lang === "en-IN" ? "Next step" : lang === "bn-IN" ? "Porer kaj" : "Agla kaam"}</p>
          <p data-testid="suggestion-say">{suggestion.say}</p>
          <div className="btn-row">
            <button type="button" className="btn ghost" data-testid="suggestion-no" onClick={onSuggestNo}>
              {suggestion.noLabel}
            </button>
            <button type="button" className="btn solid" data-testid="suggestion-yes" onClick={onSuggestYes}>
              {suggestion.yesLabel}
            </button>
          </div>
        </div>
      ) : null}

      <button type="button" className="btn solid wide demo-go" data-testid="demo-play" onClick={onDemo}>
        {demoRunning
          ? lang === "en-IN"
            ? "Stop the demo"
            : "Demo roko"
          : lang === "en-IN"
            ? "60-second demo, sample shop, no mic"
            : "60 second demo, sample shop, mic nahi"}
      </button>

      <button
        type="button"
        className={listening ? "mic is-listening" : "mic"}
        data-testid="listen-button"
        aria-pressed={listening}
        onPointerDown={() => {
          pressedAt.current = Date.now();
          startedByPress.current = !listening;
          if (!listening) onListen();
        }}
        onPointerUp={() => {
          const held = Date.now() - pressedAt.current;
          if (startedByPress.current && held > 600 && listening) onListen();
          if (!startedByPress.current) onListen();
          startedByPress.current = false;
        }}
        onClick={(event) => {
          // Keyboard (Enter / Space) arrives as a click with detail 0.
          if (event.detail === 0) onListen();
        }}
      >
        <MicIcon />
        <span>{listening ? t(lang, "listening") : t(lang, "listen")}</span>
      </button>

      <p className={partial ? "partial heard-big" : "partial"} aria-live="polite" data-testid="partial">
        {partial ? (
          <>
            <small>{listening ? `${t(lang, "listening")}…` : `${t(lang, "heard")}:`}</small> {partial}
          </>
        ) : listening ? (
          "…"
        ) : (
          t(lang, "tag")
        )}
      </p>
      {lastSaved ? (
        <p className="last-saved" data-testid="last-saved">
          ✓ {t(lang, "lastSavedLabel")}: {lastSaved}
        </p>
      ) : null}
      {!speechOk ? (
        <p className="warn" data-testid="speech-unavailable">
          {t(lang, "noMic")}
        </p>
      ) : null}

      <div className="chips">
        {CHIPS.map((chip) => (
          <button key={chip.id} type="button" className="chip" data-testid={`chip-${chip.id}`} onClick={() => onChip(chip.id)}>
            {t(lang, chip.key)}
          </button>
        ))}
      </div>

      {notes.length ? (
        <div className="notes" data-testid="pending-notes">
          <h2 className="section-label">
            {t(lang, "pendingNotes")} · {notes.length}
          </h2>
          <ul className="list">
            {notes.map((note) => (
              <li key={note.id}>
                <div>
                  <strong>🎙 {formatDay(note.createdAt, lang)}</strong>
                  <small>{new Date(note.createdAt).toLocaleTimeString("en-IN", { hour: "numeric", minute: "2-digit" })}</small>
                </div>
                <div className="note-actions">
                  <button type="button" className="btn ghost" onClick={() => onPlayNote(note)}>
                    {t(lang, "play")}
                  </button>
                  <button type="button" className="btn solid" onClick={() => onNoteAgain(note)}>
                    {canTranscribe ? t(lang, "confirmNow") : t(lang, "again")}
                  </button>
                  <button type="button" className="btn ghost" aria-label={t(lang, "discard")} onClick={() => onDiscardNote(note)}>
                    ✕
                  </button>
                </div>
              </li>
            ))}
          </ul>
        </div>
      ) : null}

      {onInterview ? (
        <button type="button" className="btn ghost wide" data-testid="start-interview" onClick={onInterview}>
          {lang === "en-IN" ? "Set up my shop by voice" : "Awaaz se khata banao"}
        </button>
      ) : null}

      {typed ? (
        <form
          className="typed"
          data-testid="typed-form"
          onSubmit={(event) => {
            event.preventDefault();
            onSubmit();
          }}
        >
          <label htmlFor="typed-input">{t(lang, "typed")}</label>
          <textarea
            id="typed-input"
            data-testid="typed-input"
            rows={2}
            value={draft}
            placeholder={t(lang, "typedPh")}
            onChange={(event) => onDraft(event.target.value)}
          />
          <button type="submit" className="btn solid" data-testid="typed-submit">
            {t(lang, "check")}
          </button>
        </form>
      ) : null}

      <h2 className="section-label">{t(lang, "recent")}</h2>
      {recent.length === 0 ? (
        <p className="empty">{t(lang, "emptyRecent")}</p>
      ) : (
        <ul className="list">
          {recent.map((row) =>
            row.kind === "entry" ? (
              <li key={row.entry.id}>
                <div>
                  <strong>{row.name}</strong>
                  <small>
                    {row.entry.kind === "udhaar" ? t(lang, "udhaar") : t(lang, "payment")} · {formatDay(row.at, lang)}
                  </small>
                </div>
                <b className={row.entry.kind === "udhaar" ? "debt" : "paid"}>{formatINR(row.entry.amount)}</b>
              </li>
            ) : (
              <li key={row.move.id}>
                <div>
                  <strong>{row.item.name}</strong>
                  <small>
                    {row.move.direction === "in" ? t(lang, "in") : t(lang, "out")} · {formatDay(row.at, lang)}
                  </small>
                </div>
                <b>
                  {row.move.direction === "in" ? "+" : "−"}
                  {formatQty(row.move.qty)} {row.move.unit}
                </b>
              </li>
            ),
          )}
        </ul>
      )}
    </section>
  );
}

function MicIcon() {
  return (
    <svg viewBox="0 0 48 48" aria-hidden="true">
      <rect x="18" y="6" width="12" height="22" rx="6" fill="currentColor" />
      <path d="M12 22a12 12 0 0 0 24 0" fill="none" stroke="currentColor" strokeWidth="3" />
      <path d="M24 34v6M17 42h14" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" />
    </svg>
  );
}

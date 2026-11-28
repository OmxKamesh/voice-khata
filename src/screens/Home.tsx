import { t } from "../i18n";
import { formatINR, formatQty } from "../money";
import type { Activity, ShopStats } from "../stats";
import { formatDay } from "../time";
import type { Lang } from "../types";

const CHIPS = [
  { id: "udhaar", key: "udhaar" as const, phrase: "Ramesh ko saadhe char sau ka udhaar likh do" },
  { id: "payment", key: "payment" as const, phrase: "Sharma ji ne do hazaar diye" },
  { id: "stock", key: "stockChip" as const, phrase: "Maggi das packet aaya" },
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
  onDraft,
  onSubmit,
  onListen,
  onChip,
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
  onDraft: (value: string) => void;
  onSubmit: () => void;
  onListen: () => void;
  onChip: (phrase: string) => void;
}) {
  return (
    <section className="screen home">
      <header className="top">
        <div>
          <p className="eyebrow">{shop}</p>
          <h1>{t(lang, "app")}</h1>
        </div>
        <p className="saved">{t(lang, "saved")}</p>
      </header>

      <div className="due-card">
        <p>{t(lang, "due")}</p>
        <strong data-testid="total-due">{formatINR(stats.totalDue)}</strong>
        <span>
          {stats.debtorCount} {t(lang, "people")}
          {stats.low.length ? ` · ${stats.low.length} ${t(lang, "low")}` : ""}
        </span>
      </div>

      <button
        type="button"
        className={listening ? "mic is-listening" : "mic"}
        data-testid="listen-button"
        aria-pressed={listening}
        onClick={onListen}
      >
        <MicIcon />
        <span>{listening ? t(lang, "listening") : t(lang, "listen")}</span>
      </button>

      <p className="partial" aria-live="polite">
        {partial || (listening ? "…" : t(lang, "tag"))}
      </p>
      {!speechOk ? (
        <p className="warn" data-testid="speech-unavailable">
          {t(lang, "noMic")}
        </p>
      ) : null}

      <div className="chips">
        {CHIPS.map((chip) => (
          <button key={chip.id} type="button" className="chip" data-testid={`chip-${chip.id}`} onClick={() => onChip(chip.phrase)}>
            {t(lang, chip.key)}
          </button>
        ))}
      </div>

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

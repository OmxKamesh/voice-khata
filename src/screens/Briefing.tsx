import { useState } from "react";
import { briefingSpeech, reminderMessage } from "../copy";
import { t } from "../i18n";
import { formatINR, formatNum, formatQty } from "../money";
import type { Debtor, ShopStats } from "../stats";
import { formatLongDay } from "../time";
import type { Lang, Snapshot } from "../types";

/** Opens the phone's share sheet (or WhatsApp) with the text filled in. Nothing is sent by itself. */
async function shareText(title: string, text: string) {
  if (navigator.share) {
    try {
      await navigator.share({ title, text });
      return;
    } catch {
      /* cancelled or unsupported: fall through to WhatsApp */
    }
  }
  window.open(`https://wa.me/?text=${encodeURIComponent(text)}`, "_blank", "noopener,noreferrer");
}

export function Briefing({
  lang,
  snap,
  stats,
  onSpeak,
}: {
  lang: Lang;
  snap: Snapshot;
  stats: ShopStats;
  onSpeak: (text: string) => void;
}) {
  const [copied, setCopied] = useState(false);
  const speech = briefingSpeech(snap, lang);
  const href = `https://wa.me/?text=${encodeURIComponent(speech)}`;

  function reminder(d: Debtor) {
    const customer = snap.customers.find((c) => c.id === d.id);
    return reminderMessage(snap.shopName, d.name, d.balance, customer?.lang ?? lang);
  }

  return (
    <section className="screen">
      <header className="top">
        <div>
          <p className="eyebrow">{formatLongDay(Date.now(), lang)}</p>
          <h1>{t(lang, "briefing")}</h1>
        </div>
      </header>
      <div className="stat-grid">
        <article>
          <p>{t(lang, "yesterday")}</p>
          <strong>{formatINR(stats.yesterdayUdhaar)}</strong>
          <small>
            {t(lang, "udhaar")} · {formatINR(stats.yesterdayPayment)} {t(lang, "payment")}
          </small>
        </article>
        <article>
          <p>{t(lang, "week")}</p>
          <strong>{stats.top ? stats.top.name : "—"}</strong>
          <small>{stats.top ? `${formatNum(stats.top.qty)} ${stats.top.unit}` : t(lang, "emptyRecent")}</small>
        </article>
      </div>

      <p className="brief" data-testid="briefing-text">
        {speech}
      </p>
      <div className="btn-row">
        <button type="button" className="btn solid" data-testid="briefing-speak" onClick={() => onSpeak(speech)}>
          {t(lang, "speak")}
        </button>
        <a className="btn solid wa" data-testid="whatsapp-share" href={href} target="_blank" rel="noreferrer">
          {t(lang, "whatsapp")}
        </a>
        <button
          type="button"
          className="btn ghost"
          onClick={() => {
            void shareText(snap.shopName, speech).then(() => setCopied(true));
          }}
        >
          {t(lang, "share")}
        </button>
      </div>
      {copied ? <p className="hint">{t(lang, "whatsapp")}</p> : null}

      <section className="check" data-testid="check-reorder">
        <h2>
          <span className="dot dot-low" /> {t(lang, "reorder")} <small>{stats.low.length}</small>
        </h2>
        {stats.low.length ? (
          <ul className="list">
            {stats.low.map((item) => (
              <li key={item.name}>
                <strong>{item.name}</strong>
                <b className="debt">
                  {formatQty(item.qty)} {item.unit}
                </b>
              </li>
            ))}
          </ul>
        ) : (
          <p className="empty">{t(lang, "close")}</p>
        )}
      </section>

      <section className="check" data-testid="check-slow">
        <h2>
          <span className="dot dot-slow" /> {t(lang, "slow")} <small>{stats.slow.length}</small>
        </h2>
        {stats.slow.length ? (
          <ul className="list">
            {stats.slow.map((item) => (
              <li key={item.id}>
                <div>
                  <strong>{item.name}</strong>
                  <small>
                    {formatQty(item.soldWeek)} {t(lang, "lastOut")} · 7 {t(lang, "daysSince")}
                  </small>
                </div>
                <b>
                  {formatQty(item.qty)} {item.unit}
                </b>
              </li>
            ))}
          </ul>
        ) : (
          <p className="empty">{t(lang, "close")}</p>
        )}
      </section>

      <section className="check" data-testid="check-overdue">
        <h2>
          <span className="dot dot-due" /> {t(lang, "overdue")} <small>{formatINR(stats.totalDue)}</small>
        </h2>
        {stats.debtors.length ? (
          <ul className="list">
            {stats.debtors.map((d) => (
              <li key={d.id} className="due-row">
                <div>
                  <strong>{d.name}</strong>
                  <small>{d.daysSincePaid > 0 ? `${d.daysSincePaid} ${t(lang, "daysSince")}` : t(lang, "today")}</small>
                </div>
                <b className="debt">{formatINR(d.balance)}</b>
                <button
                  type="button"
                  className="btn solid wa remind"
                  data-testid={`remind-${d.id}`}
                  onClick={() => void shareText(snap.shopName, reminder(d))}
                >
                  {t(lang, "remind")}
                </button>
              </li>
            ))}
          </ul>
        ) : (
          <p className="empty">{t(lang, "settled")}</p>
        )}
      </section>
    </section>
  );
}

import { useState } from "react";
import { briefingSpeech } from "../copy";
import { t } from "../i18n";
import { formatINR, formatNum, formatQty } from "../money";
import type { ShopStats } from "../stats";
import { formatLongDay } from "../time";
import type { Lang, Snapshot } from "../types";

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

  async function share() {
    if (navigator.share) {
      try {
        await navigator.share({ title: snap.shopName, text: speech });
        return;
      } catch {
        /* fall through to the WhatsApp link */
      }
    }
    window.open(href, "_blank", "noopener,noreferrer");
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
          <p>{t(lang, "today")}</p>
          <strong>{formatINR(stats.todayUdhaar)}</strong>
          <small>
            {t(lang, "udhaar")} · {formatINR(stats.todayPayment)} {t(lang, "payment")}
          </small>
        </article>
        <article>
          <p>{t(lang, "due")}</p>
          <strong>{formatINR(stats.totalDue)}</strong>
          <small>
            {stats.debtors[0] ? `${stats.debtors[0].name} ${formatINR(stats.debtors[0].balance)}` : t(lang, "settled")}
          </small>
        </article>
        <article>
          <p>{t(lang, "week")}</p>
          <strong>{stats.top ? stats.top.name : "—"}</strong>
          <small>{stats.top ? `${formatNum(stats.top.qty)} ${stats.top.unit}` : t(lang, "emptyRecent")}</small>
        </article>
      </div>
      {stats.low.length ? (
        <p className="warn">
          {t(lang, "low")}: {stats.low.map((item) => `${item.name} ${formatQty(item.qty)}`).join(", ")}
        </p>
      ) : null}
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
            void share().then(() => setCopied(true));
          }}
        >
          {t(lang, "share")}
        </button>
      </div>
      {copied ? <p className="hint">{t(lang, "whatsapp")}</p> : null}
    </section>
  );
}

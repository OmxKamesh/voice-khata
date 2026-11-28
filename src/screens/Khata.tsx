import { useState } from "react";
import { t } from "../i18n";
import { formatINR } from "../money";
import { khataSpeech } from "../copy";
import { customerBalance } from "../stats";
import { formatDay } from "../time";
import type { Lang, Snapshot } from "../types";

export function Khata({ lang, snap, onSpeak }: { lang: Lang; snap: Snapshot; onSpeak: (text: string) => void }) {
  const [open, setOpen] = useState<string | null>(null);
  const rows = snap.customers
    .map((customer) => ({
      customer,
      balance: customerBalance(customer.id, snap.entries),
      lastAt: snap.entries.filter((e) => e.customerId === customer.id && !e.undone).reduce((m, e) => Math.max(m, e.createdAt), 0),
    }))
    .sort((a, b) => b.balance - a.balance || a.customer.name.localeCompare(b.customer.name));

  if (!rows.length) return <section className="screen"><p className="empty">{t(lang, "emptyKhata")}</p></section>;

  const selected = rows.find((row) => row.customer.id === open);

  return (
    <section className="screen">
      <header className="top">
        <h1>{t(lang, "khata")}</h1>
      </header>
      {selected ? (
        <div>
          <button type="button" className="btn ghost" onClick={() => setOpen(null)}>
            ← {t(lang, "khata")}
          </button>
          <h2>{selected.customer.name}</h2>
          <p className={selected.balance > 0 ? "big debt" : "big paid"}>
            {selected.balance > 0 ? formatINR(selected.balance) : t(lang, "settled")}
          </p>
          <ul className="list" data-testid="ledger-list">
            {snap.entries
              .filter((entry) => entry.customerId === selected.customer.id && !entry.undone)
              .sort((a, b) => b.createdAt - a.createdAt)
              .map((entry) => (
                <li key={entry.id}>
                  <div>
                    <strong>{entry.kind === "udhaar" ? t(lang, "udhaar") : t(lang, "payment")}</strong>
                    <small>
                      {formatDay(entry.createdAt, lang)}
                      {entry.note ? ` · ${entry.note}` : ""}
                    </small>
                  </div>
                  <b className={entry.kind === "udhaar" ? "debt" : "paid"}>{formatINR(entry.amount)}</b>
                </li>
              ))}
          </ul>
        </div>
      ) : (
        <ul className="list" data-testid="ledger-list">
          {rows.map((row) => (
            <li key={row.customer.id}>
              <button
                type="button"
                className="row-btn"
                onClick={() => {
                  setOpen(row.customer.id);
                  onSpeak(khataSpeech(snap, row.customer.id, lang));
                }}
              >
                <div>
                  <strong>{row.customer.name}</strong>
                  <small>
                    {row.balance > 0 ? t(lang, "owes") : t(lang, "settled")}
                    {row.lastAt ? ` · ${formatDay(row.lastAt, lang)}` : ""}
                  </small>
                </div>
                <b className={row.balance > 0 ? "debt" : "paid"}>{row.balance > 0 ? formatINR(row.balance) : "✓"}</b>
              </button>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

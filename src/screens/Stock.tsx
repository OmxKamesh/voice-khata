import { t } from "../i18n";
import { formatQty } from "../money";
import { formatDay } from "../time";
import type { Lang, Snapshot } from "../types";

export function Stock({ lang, snap }: { lang: Lang; snap: Snapshot }) {
  if (!snap.items.length) return <section className="screen"><p className="empty">{t(lang, "emptyStock")}</p></section>;
  const names = new Map(snap.items.map((item) => [item.id, item.name]));
  const moves = snap.moves.filter((move) => !move.undone).sort((a, b) => b.createdAt - a.createdAt).slice(0, 8);
  return (
    <section className="screen">
      <header className="top">
        <h1>{t(lang, "stock")}</h1>
      </header>
      <ul className="list">
        {snap.items
          .slice()
          .sort((a, b) => a.name.localeCompare(b.name))
          .map((item) => (
            <li key={item.id}>
              <div>
                <strong>{item.name}</strong>
                <small>
                  {formatQty(item.qty)} {item.unit}
                  {item.qty <= item.lowAt ? ` · ${t(lang, "low")}` : ""}
                </small>
              </div>
              <b className={item.qty <= item.lowAt ? "debt" : ""}>{formatQty(item.qty)}</b>
            </li>
          ))}
      </ul>
      <h2 className="section-label">{t(lang, "recent")}</h2>
      <ul className="list">
        {moves.map((move) => (
          <li key={move.id}>
            <div>
              <strong>{names.get(move.itemId)}</strong>
              <small>
                {move.direction === "in" ? t(lang, "in") : t(lang, "out")} · {formatDay(move.createdAt, lang)}
              </small>
            </div>
            <b>
              {move.direction === "in" ? "+" : "−"}
              {formatQty(move.qty)}
            </b>
          </li>
        ))}
      </ul>
    </section>
  );
}

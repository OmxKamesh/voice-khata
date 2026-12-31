// Server-side ledger for the phone agent. Same record shapes and the same commit
// behaviour as src/commit.ts, but kept in memory (optionally mirrored to a JSON file)
// because src/db.ts stores the khata in the browser's IndexedDB.
import fs from "node:fs";
import { buildDemo } from "../../src/demo";
import type { Draft } from "../../src/interpret";
import type { Customer, Lang, LedgerEntry, Snapshot, StockItem, StockMove } from "../../src/types";

const uid = () => crypto.randomUUID();

export class LedgerStore {
  snap: Snapshot;
  file?: string;

  constructor(opts: { seed?: Snapshot; file?: string } = {}) {
    this.file = opts.file;
    if (this.file && fs.existsSync(this.file)) {
      this.snap = JSON.parse(fs.readFileSync(this.file, "utf8")) as Snapshot;
    } else {
      this.snap = structuredClone(opts.seed ?? buildDemo());
    }
  }

  snapshot(): Snapshot {
    return this.snap;
  }

  reset(seed?: Snapshot) {
    this.snap = structuredClone(seed ?? buildDemo());
    this.persist();
  }

  private persist() {
    if (!this.file) return;
    fs.writeFileSync(this.file, JSON.stringify(this.snap, null, 2));
  }

  /** Apply a confirmed draft. Only saveGate may call this. */
  apply(draft: Draft, lang?: Lang, now = Date.now()): void {
    const s = this.snap;
    if (draft.kind === "udhaar" || draft.kind === "payment") {
      let customerId = draft.customerId;
      if (!customerId || !s.customers.some((c) => c.id === customerId)) {
        customerId = uid();
        const c: Customer = { id: customerId, name: draft.customerName, createdAt: now, lang };
        s.customers.push(c);
      }
      const e: LedgerEntry = {
        id: uid(),
        customerId,
        kind: draft.kind,
        amount: draft.amount,
        note: draft.note,
        transcript: draft.transcript,
        createdAt: now,
        undone: false,
      };
      s.entries.push(e);
    } else if (draft.kind === "stock_in" || draft.kind === "stock_out") {
      let itemId = draft.itemId;
      let item = itemId ? s.items.find((i) => i.id === itemId) : undefined;
      if (!item) {
        itemId = uid();
        item = {
          id: itemId,
          name: draft.itemName,
          unit: draft.unit,
          qty: 0,
          lowAt: draft.unit === "kilo" ? 2 : 5,
          createdAt: now,
        } as StockItem;
        s.items.push(item);
      }
      if (draft.perUnit) item.perUnit = { ...(item.perUnit ?? {}), [draft.perUnit.unit]: draft.perUnit.per };
      const base = draft.baseQty ?? draft.qty;
      item.qty += draft.kind === "stock_in" ? base : -base;
      const m: StockMove = {
        id: uid(),
        itemId: item.id,
        direction: draft.kind === "stock_in" ? "in" : "out",
        qty: draft.qty,
        unit: draft.unit,
        baseQty: base,
        transcript: draft.transcript,
        createdAt: now,
        undone: false,
      };
      s.moves.push(m);
    } else if (draft.kind === "undo") {
      if (draft.target === "entry") {
        const e = s.entries.find((x) => x.id === draft.id);
        if (e) e.undone = true;
      } else {
        const m = s.moves.find((x) => x.id === draft.id);
        if (m && !m.undone) {
          m.undone = true;
          const item = s.items.find((i) => i.id === m.itemId);
          if (item) {
            const base = m.baseQty ?? m.qty;
            item.qty += m.direction === "in" ? -base : base;
          }
        }
      }
    } else if (draft.kind === "correct") {
      if (draft.target === "move") {
        const m = s.moves.find((x) => x.id === draft.entryId);
        if (m) {
          const item = s.items.find((i) => i.id === m.itemId);
          const ratio = m.qty ? (m.baseQty ?? m.qty) / m.qty : 1;
          const newBase = Math.round(draft.to * ratio * 100) / 100;
          if (item && !m.undone) {
            const oldBase = m.baseQty ?? m.qty;
            item.qty += m.direction === "in" ? newBase - oldBase : oldBase - newBase;
          }
          m.qty = draft.to;
          m.baseQty = newBase;
        }
      } else {
        const e = s.entries.find((x) => x.id === draft.entryId);
        if (e) e.amount = draft.to;
      }
    }
    this.persist();
  }
}

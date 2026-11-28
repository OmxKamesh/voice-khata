import type { LedgerEntry, Snapshot, StockItem, StockMove } from "./types";
import { kolkataMidnight, startOfWeek } from "./time";

export type Debtor = { id: string; name: string; balance: number };

export type ShopStats = {
  totalDue: number;
  debtorCount: number;
  debtors: Debtor[];
  todayUdhaar: number;
  todayPayment: number;
  yesterdayUdhaar: number;
  yesterdayPayment: number;
  top: { name: string; qty: number; unit: string } | null;
  low: { name: string; qty: number; unit: string }[];
};

export function customerBalance(customerId: string, entries: LedgerEntry[]): number {
  return entries.reduce((sum, entry) => {
    if (entry.customerId !== customerId || entry.undone) return sum;
    return sum + (entry.kind === "udhaar" ? entry.amount : -entry.amount);
  }, 0);
}

function sumBetween(
  entries: LedgerEntry[],
  start: number,
  end: number,
  kind: "udhaar" | "payment",
): number {
  return entries.reduce((sum, entry) => {
    if (entry.undone || entry.kind !== kind) return sum;
    if (entry.createdAt < start || entry.createdAt >= end) return sum;
    return sum + entry.amount;
  }, 0);
}

export function shopStats(snap: Snapshot, now = Date.now()): ShopStats {
  const debtors = snap.customers
    .map((customer) => ({
      id: customer.id,
      name: customer.name,
      balance: customerBalance(customer.id, snap.entries),
    }))
    .filter((row) => row.balance > 0)
    .sort((a, b) => b.balance - a.balance || a.name.localeCompare(b.name));

  const today0 = kolkataMidnight(now);
  const tomorrow = today0 + 86_400_000;
  const yesterday = today0 - 86_400_000;
  const week = startOfWeek(now);
  const items = new Map(snap.items.map((item) => [item.id, item]));

  const sold = new Map<string, number>();
  for (const move of snap.moves) {
    if (move.undone || move.direction !== "out") continue;
    if (move.createdAt < week || move.createdAt >= tomorrow) continue;
    sold.set(move.itemId, (sold.get(move.itemId) ?? 0) + move.qty);
  }
  let top: ShopStats["top"] = null;
  for (const [itemId, qty] of sold) {
    const item = items.get(itemId);
    if (!item) continue;
    if (!top || qty > top.qty) top = { name: item.name, qty, unit: item.unit };
  }

  const low = snap.items
    .filter((item) => item.qty <= item.lowAt)
    .sort((a, b) => a.qty / Math.max(a.lowAt, 1) - b.qty / Math.max(b.lowAt, 1))
    .map((item) => ({ name: item.name, qty: item.qty, unit: item.unit }));

  return {
    totalDue: debtors.reduce((sum, row) => sum + row.balance, 0),
    debtorCount: debtors.length,
    debtors,
    todayUdhaar: sumBetween(snap.entries, today0, tomorrow, "udhaar"),
    todayPayment: sumBetween(snap.entries, today0, tomorrow, "payment"),
    yesterdayUdhaar: sumBetween(snap.entries, yesterday, today0, "udhaar"),
    yesterdayPayment: sumBetween(snap.entries, yesterday, today0, "payment"),
    top,
    low,
  };
}

export type Activity =
  | { kind: "entry"; at: number; entry: LedgerEntry; name: string }
  | { kind: "move"; at: number; move: StockMove; item: StockItem };

export function recentActivity(snap: Snapshot, limit = 6): Activity[] {
  const names = new Map(snap.customers.map((c) => [c.id, c.name]));
  const items = new Map(snap.items.map((item) => [item.id, item]));
  const rows: Activity[] = [];
  for (const entry of snap.entries) {
    if (entry.undone) continue;
    rows.push({ kind: "entry", at: entry.createdAt, entry, name: names.get(entry.customerId) ?? "Customer" });
  }
  for (const move of snap.moves) {
    if (move.undone) continue;
    const item = items.get(move.itemId);
    if (!item) continue;
    rows.push({ kind: "move", at: move.createdAt, move, item });
  }
  return rows.sort((a, b) => b.at - a.at).slice(0, limit);
}

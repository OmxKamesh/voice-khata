import { openDB, type DBSchema, type IDBPDatabase } from "idb";
import { buildDemo } from "./demo";
import type { Customer, Lang, LedgerEntry, Snapshot, StockItem, StockMove } from "./types";
import { EMPTY_SNAPSHOT } from "./types";

interface KhataDB extends DBSchema {
  customers: { key: string; value: Customer };
  entries: { key: string; value: LedgerEntry };
  items: { key: string; value: StockItem };
  moves: { key: string; value: StockMove };
  meta: { key: string; value: string };
}

let dbPromise: Promise<IDBPDatabase<KhataDB>> | null = null;

function getDb() {
  if (!dbPromise) {
    dbPromise = openDB<KhataDB>("voice-khata", 1, {
      upgrade(db) {
        db.createObjectStore("customers", { keyPath: "id" });
        db.createObjectStore("entries", { keyPath: "id" });
        db.createObjectStore("items", { keyPath: "id" });
        db.createObjectStore("moves", { keyPath: "id" });
        db.createObjectStore("meta");
      },
    });
  }
  return dbPromise;
}

export async function loadSnapshot(): Promise<Snapshot> {
  const db = await getDb();
  const [customers, entries, items, moves, shop, lang] = await Promise.all([
    db.getAll("customers"),
    db.getAll("entries"),
    db.getAll("items"),
    db.getAll("moves"),
    db.get("meta", "shop"),
    db.get("meta", "lang"),
  ]);
  return {
    customers,
    entries,
    items,
    moves,
    shopName: shop || EMPTY_SNAPSHOT.shopName,
    lang: (lang as Lang) || "hi-IN",
  };
}

export async function replaceAll(snap: Snapshot): Promise<void> {
  const db = await getDb();
  const tx = db.transaction(["customers", "entries", "items", "moves", "meta"], "readwrite");
  await Promise.all([
    tx.objectStore("customers").clear(),
    tx.objectStore("entries").clear(),
    tx.objectStore("items").clear(),
    tx.objectStore("moves").clear(),
  ]);
  for (const row of snap.customers) await tx.objectStore("customers").put(row);
  for (const row of snap.entries) await tx.objectStore("entries").put(row);
  for (const row of snap.items) await tx.objectStore("items").put(row);
  for (const row of snap.moves) await tx.objectStore("moves").put(row);
  await tx.objectStore("meta").put(snap.shopName, "shop");
  await tx.objectStore("meta").put(snap.lang, "lang");
  await tx.done;
}

export async function seedDemo(): Promise<Snapshot> {
  const current = await loadSnapshot();
  const demo = buildDemo(Date.now());
  demo.lang = current.lang;
  if (current.shopName && current.customers.length) demo.shopName = current.shopName;
  await replaceAll(demo);
  return loadSnapshot();
}

export async function clearKhata(): Promise<Snapshot> {
  const current = await loadSnapshot();
  await replaceAll({ ...EMPTY_SNAPSHOT, shopName: current.shopName, lang: current.lang });
  return loadSnapshot();
}

export async function saveMeta(shopName: string, lang: Lang): Promise<void> {
  const db = await getDb();
  await db.put("meta", shopName, "shop");
  await db.put("meta", lang, "lang");
}

export async function putCustomer(row: Customer): Promise<void> {
  const db = await getDb();
  await db.put("customers", row);
}

export async function putEntry(row: LedgerEntry): Promise<void> {
  const db = await getDb();
  await db.put("entries", row);
}

export async function putItem(row: StockItem): Promise<void> {
  const db = await getDb();
  await db.put("items", row);
}

export async function putMove(row: StockMove): Promise<void> {
  const db = await getDb();
  await db.put("moves", row);
}

export async function markEntryUndone(id: string): Promise<void> {
  const db = await getDb();
  const entry = await db.get("entries", id);
  if (!entry) return;
  entry.undone = true;
  await db.put("entries", entry);
}

export async function setEntryAmount(id: string, amount: number): Promise<void> {
  const db = await getDb();
  const entry = await db.get("entries", id);
  if (!entry) return;
  entry.amount = amount;
  await db.put("entries", entry);
}

export async function applyStock(itemId: string, delta: number): Promise<void> {
  const db = await getDb();
  const item = await db.get("items", itemId);
  if (!item) return;
  item.qty = Math.round((item.qty + delta) * 100) / 100;
  await db.put("items", item);
}

export async function undoMove(id: string): Promise<void> {
  const db = await getDb();
  const move = await db.get("moves", id);
  if (!move || move.undone) return;
  move.undone = true;
  const item = await db.get("items", move.itemId);
  if (item) {
    const delta = move.direction === "in" ? -move.qty : move.qty;
    item.qty = Math.round((item.qty + delta) * 100) / 100;
    await db.put("items", item);
  }
  await db.put("moves", move);
}

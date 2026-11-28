import {
  applyStock,
  markEntryUndone,
  putCustomer,
  putEntry,
  putItem,
  putMove,
  setEntryAmount,
  setItemPerUnit,
  setMoveQty,
  undoMove,
} from "./db";
import type { Draft } from "./interpret";
import { uid } from "./money";
import type { Lang } from "./types";

export async function commitDraft(draft: Draft, lang?: Lang): Promise<void> {
  const now = Date.now();
  if (draft.kind === "udhaar" || draft.kind === "payment") {
    let customerId = draft.customerId;
    if (!customerId) {
      customerId = uid();
      await putCustomer({ id: customerId, name: draft.customerName, createdAt: now, lang });
    }
    await putEntry({
      id: uid(),
      customerId,
      kind: draft.kind,
      amount: draft.amount,
      note: draft.note,
      transcript: draft.transcript,
      createdAt: now,
      undone: false,
    });
    return;
  }
  if (draft.kind === "stock_in" || draft.kind === "stock_out") {
    let itemId = draft.itemId;
    if (!itemId) {
      itemId = uid();
      await putItem({
        id: itemId,
        name: draft.itemName,
        unit: draft.unit,
        qty: 0,
        lowAt: draft.unit === "kilo" ? 2 : 5,
        createdAt: now,
      });
    }
    if (draft.perUnit) await setItemPerUnit(itemId, draft.perUnit.unit, draft.perUnit.per);
    const base = draft.baseQty ?? draft.qty;
    await applyStock(itemId, draft.kind === "stock_in" ? base : -base);
    await putMove({
      id: uid(),
      itemId,
      direction: draft.kind === "stock_in" ? "in" : "out",
      qty: draft.qty,
      unit: draft.unit,
      baseQty: base,
      transcript: draft.transcript,
      createdAt: now,
      undone: false,
    });
    return;
  }
  if (draft.kind === "undo") {
    if (draft.target === "entry") await markEntryUndone(draft.id);
    else await undoMove(draft.id);
    return;
  }
  if (draft.kind === "correct") {
    if (draft.target === "move") await setMoveQty(draft.entryId, draft.to);
    else await setEntryAmount(draft.entryId, draft.to);
  }
}

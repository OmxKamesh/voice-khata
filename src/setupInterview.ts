import { commitDraft } from "./commit";
import { putItem, saveMeta } from "./db";
import type { InterviewDraft } from "./interview";
import { uid } from "./money";
import type { Lang, Snapshot } from "./types";

/**
 * Write a confirmed interview draft. Call this only after the shopkeeper
 * has said haan on the draft. Unknown stock quantities use lowAt -1 so the
 * morning briefing does not call them "low" before a real count.
 */
export async function applyInterview(draft: InterviewDraft, lang: Lang, existing: Snapshot): Promise<void> {
  const shopName = draft.shopName.trim() || existing.shopName;
  await saveMeta(shopName, lang);
  const itemNames = new Set(existing.items.map((item) => item.name.toLowerCase()));
  for (const name of draft.items) {
    if (itemNames.has(name.toLowerCase())) continue;
    itemNames.add(name.toLowerCase());
    await putItem({
      id: uid(),
      name,
      unit: "packet",
      qty: 0,
      lowAt: -1,
      createdAt: Date.now(),
    });
  }
  for (const debt of draft.debts) {
    const match = existing.customers.find((customer) => customer.name.toLowerCase() === debt.name.toLowerCase());
    await commitDraft(
      {
        kind: "udhaar",
        customerId: match?.id,
        customerName: match?.name ?? debt.name,
        isNew: !match,
        amount: debt.amount,
        transcript: "interview",
      },
      lang,
    );
  }
}

"use server";

import { revalidatePath } from "next/cache";
import { db } from "@/lib/db";
import { requireUser } from "@/lib/auth";
import { writeAudit } from "@/lib/audit";
import { postCashbookToLedger, unpostSource } from "@/lib/posting";
import {
  CASHBOOK_CATEGORY_META,
  CASHBOOK_TYPES,
  isCashbookCategory,
  type CashbookCategory,
  type CashbookType,
} from "@/lib/enums";
import {
  FieldErrors,
  date,
  money,
  optionalId,
  str,
  type ActionState,
} from "@/lib/form";

/**
 * Cashbook entries are the generic money-in / money-out record.
 *
 * When a counterparty is named, the matching ledger row is written in the SAME
 * transaction — that is what the client meant by "when an entry is done in the
 * cashbook the party ledger should update accordingly". The two can never drift
 * because they are never written apart.
 */

export async function saveCashbookAction(
  _prev: ActionState,
  form: FormData,
): Promise<ActionState> {
  const user = await requireUser();
  const errors = new FieldErrors();

  const id = str(form, "id");
  const entryDate = date(form, "date", errors, "Date");
  const amountPaisa = money(form, "amount", errors, "Amount", { required: true });
  const narration = str(form, "narration");

  const type = str(form, "type") as CashbookType;
  if (!CASHBOOK_TYPES.includes(type)) {
    errors.add("type", "Choose whether this is a receipt or a payment.");
  }
  if (amountPaisa <= 0) {
    errors.add("amount", "Amount must be more than zero.");
  }

  const categoryRaw = str(form, "category");
  const category = (isCashbookCategory(categoryRaw)
    ? categoryRaw
    : type === "PAYMENT"
      ? "OTHER_PAYMENT"
      : "OTHER_RECEIPT") as CashbookCategory;

  // A receipt category on a payment (or the reverse) would misfile the entry
  // and break any report grouped by category.
  if (CASHBOOK_CATEGORY_META[category].type !== type) {
    errors.add(
      "category",
      `"${CASHBOOK_CATEGORY_META[category].label}" cannot be used on a ${type.toLowerCase()}.`,
    );
  }

  // The counterparty arrives as "PARTY:<id>" so one <select> can offer all
  // three account types without three separate fields.
  const counterparty = optionalId(form, "counterparty");
  let partyId: string | null = null;
  let weavingId: string | null = null;
  let brokerId: string | null = null;

  if (counterparty) {
    const [kind, accountId] = counterparty.split(":");
    if (kind === "PARTY") partyId = accountId;
    else if (kind === "WEAVING") weavingId = accountId;
    else if (kind === "BROKER") brokerId = accountId;
    else errors.add("counterparty", "That account is not valid.");
  }

  let pakkiParchiId = optionalId(form, "pakkiParchiId");
  let dealId: string | null = null;

  if (category === "PAKKI_PARCHI") {
    if (!pakkiParchiId) {
      errors.add("pakkiParchiId", "Choose which Pakki Parchi this is against.");
    } else {
      const parchi = await db.pakkiParchi.findFirst({
        where: { id: pakkiParchiId, deletedAt: null },
        include: { deal: { select: { id: true, partyId: true } } },
      });
      if (!parchi) {
        errors.add("pakkiParchiId", "That bill no longer exists.");
      } else {
        // The bill determines the account, so a receipt against it can never be
        // posted to the wrong party.
        partyId = parchi.deal.partyId;
        weavingId = null;
        brokerId = null;
        dealId = parchi.deal.id;
      }
    }
  } else {
    pakkiParchiId = null;
  }

  if (errors.any) return errors.toState();

  const data = {
    date: entryDate,
    type,
    category,
    amountPaisa,
    narration,
    partyId,
    weavingId,
    brokerId,
    pakkiParchiId,
    dealId,
  };

  try {
    await db.$transaction(async (tx) => {
      if (id) {
        const before = await tx.cashbookEntry.findUnique({ where: { id } });
        if (!before || before.deletedAt) throw new Error("Entry not found.");

        // Rows the deal flow created belong to that deal; editing them here
        // would put the deal and its postings out of step.
        if (before.systemGenerated) {
          throw new Error(
            "This entry was created by a deal. Edit it from the deal page instead.",
          );
        }

        await unpostSource(tx, { cashbookEntryId: id });
        const after = await tx.cashbookEntry.update({ where: { id }, data });
        await postCashbookToLedger(tx, after);

        await writeAudit(tx, {
          entityType: "CashbookEntry",
          entityId: id,
          action: "UPDATE",
          before,
          after,
          summary: `Updated ${type.toLowerCase()} of Rs ${amountPaisa / 100}`,
          userId: user.id,
        });
        return;
      }

      const created = await tx.cashbookEntry.create({ data });
      await postCashbookToLedger(tx, created);

      await writeAudit(tx, {
        entityType: "CashbookEntry",
        entityId: created.id,
        action: "CREATE",
        after: created,
        summary: `${type === "RECEIPT" ? "Received" : "Paid"} Rs ${amountPaisa / 100}`,
        userId: user.id,
      });
    });
  } catch (error) {
    return {
      error: error instanceof Error ? error.message : "Could not save the entry.",
    };
  }

  revalidateBooks();
  return { ok: true };
}

export async function deleteCashbookAction(
  _prev: ActionState,
  form: FormData,
): Promise<ActionState> {
  const user = await requireUser();
  const id = str(form, "id");
  if (!id) return { error: "Missing entry." };

  try {
    await db.$transaction(async (tx) => {
      const before = await tx.cashbookEntry.findUnique({ where: { id } });
      if (!before || before.deletedAt) throw new Error("Entry not found.");
      if (before.systemGenerated) {
        throw new Error(
          "This entry was created by a deal. Delete it from the deal page instead.",
        );
      }

      await unpostSource(tx, { cashbookEntryId: id });
      await tx.cashbookEntry.update({
        where: { id },
        data: { deletedAt: new Date() },
      });

      await writeAudit(tx, {
        entityType: "CashbookEntry",
        entityId: id,
        action: "DELETE",
        before,
        summary: `Deleted ${before.type.toLowerCase()} of Rs ${before.amountPaisa / 100}`,
        userId: user.id,
      });
    });
  } catch (error) {
    return {
      error: error instanceof Error ? error.message : "Could not delete the entry.",
    };
  }

  revalidateBooks();
  return { ok: true };
}

function revalidateBooks() {
  revalidatePath("/");
  revalidatePath("/cashbook");
  revalidatePath("/ledgers/party");
  revalidatePath("/ledgers/weaving");
  revalidatePath("/ledgers/broker");
  revalidatePath("/balance-sheet");
}

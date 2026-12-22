"use server";

import { revalidatePath } from "next/cache";
import { db } from "@/lib/db";
import { requireUser } from "@/lib/auth";
import { writeAudit } from "@/lib/audit";
import { postCashbookToLedger, unpostSource } from "@/lib/posting";
import {
  NEW_PARTY,
  NEW_WEAVING,
  isCashbookStatus,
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

/** An optional due date — blank stays null rather than falling back to today. */
function optionalDate(form: FormData, key: string, errors: FieldErrors, label: string): Date | null {
  const raw = str(form, key);
  if (raw === "") return null;
  const parsed = new Date(`${raw}T12:00:00`);
  if (Number.isNaN(parsed.getTime())) {
    errors.add(key, `${label} is not a valid date.`);
    return null;
  }
  return parsed;
}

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
  const narration = str(form, "narration");
  const dueDate = optionalDate(form, "dueDate", errors, "Due date");
  const statusRaw = str(form, "status");
  if (statusRaw && !isCashbookStatus(statusRaw)) {
    errors.add("status", "Choose a valid status.");
  }
  const status = statusRaw && isCashbookStatus(statusRaw) ? statusRaw : null;

  // The row form has one amount typed into "In" or "Out", never a separate
  // type selector — that single column IS the type. Exactly one must be set.
  const amountInPaisa = money(form, "amountIn", errors, "Amount in");
  const amountOutPaisa = money(form, "amountOut", errors, "Amount out");

  if (amountInPaisa > 0 && amountOutPaisa > 0) {
    errors.add("amountIn", "Enter an amount in only one of In or Out, not both.");
  }
  if (amountInPaisa === 0 && amountOutPaisa === 0) {
    errors.add("amountIn", "Enter an amount in either In or Out.");
  }

  const type: CashbookType = amountInPaisa > 0 ? "RECEIPT" : "PAYMENT";
  const amountPaisa = amountInPaisa > 0 ? amountInPaisa : amountOutPaisa;

  // "Name" is one selector covering parties, weavings, unpaid Pakki Parchi
  // bills, and "create a new party/weaving" — "PARTY:<id>" / "WEAVING:<id>" /
  // "PARCHI:<id>" / NEW_PARTY / NEW_WEAVING. Everything but a bill infers its
  // category from the side (in/out) and the kind of account chosen, so the
  // row never needs a category field of its own:
  //   bill                  -> PAKKI_PARCHI          (receipt only)
  //   any receipt           -> OTHER_RECEIPT
  //   payment to a weaving  -> WEAVING_PAYMENT
  //   payment to a party    -> OTHER_PAYMENT          (e.g. a refund)
  //   payment, no account   -> EXPENSE
  const account = optionalId(form, "account");
  const newAccountName = str(form, "newAccountName");

  if (
    (account === NEW_PARTY || account === NEW_WEAVING) &&
    !newAccountName
  ) {
    errors.add("account", "Name the new account before adding it.");
  }

  if (errors.any) return errors.toState();

  const data = {
    date: entryDate,
    type,
    narration,
    amountPaisa,
    dueDate,
    status,
  };

  try {
    await db.$transaction(async (tx) => {
      // Resolved inside the transaction — including creating a brand new
      // party or weaving — so a new account created here rolls back together
      // with everything else if the entry turns out to be invalid.
      let partyId: string | null = null;
      let weavingId: string | null = null;
      let supplierId: string | null = null;
      let pakkiParchiId: string | null = null;
      let dealId: string | null = null;
      let kind: "PARTY" | "WEAVING" | "SUPPLIER" | "PARCHI" | null = null;

      if (account === NEW_PARTY) {
        kind = "PARTY";
        const created = await tx.party.create({ data: { name: newAccountName } });
        partyId = created.id;
        await writeAudit(tx, {
          entityType: "Party",
          entityId: created.id,
          action: "CREATE",
          after: created,
          summary: `Added party "${created.name}" while recording a cashbook entry`,
          userId: user.id,
        });
      } else if (account === NEW_WEAVING) {
        kind = "WEAVING";
        const created = await tx.weaving.create({ data: { name: newAccountName } });
        weavingId = created.id;
        await writeAudit(tx, {
          entityType: "Weaving",
          entityId: created.id,
          action: "CREATE",
          after: created,
          summary: `Added weaving "${created.name}" while recording a cashbook entry`,
          userId: user.id,
        });
      } else if (account) {
        const [rawKind, accountId] = account.split(":");

        if (rawKind === "PARTY") {
          kind = "PARTY";
          partyId = accountId;
        } else if (rawKind === "WEAVING") {
          kind = "WEAVING";
          weavingId = accountId;
        } else if (rawKind === "SUPPLIER") {
          kind = "SUPPLIER";
          supplierId = accountId;
        } else if (rawKind === "PARCHI") {
          kind = "PARCHI";
          if (type !== "RECEIPT") {
            throw new Error("A bill can only receive a payment — enter the amount in In.");
          }
          const parchi = await tx.pakkiParchi.findFirst({
            where: { id: accountId, deletedAt: null },
            include: { deal: { select: { id: true, partyId: true } } },
          });
          if (!parchi) throw new Error("That bill no longer exists.");
          // The bill determines the account, so a receipt against it can
          // never be posted to the wrong party.
          partyId = parchi.deal.partyId;
          dealId = parchi.deal.id;
          pakkiParchiId = parchi.id;
        } else {
          throw new Error("That account is not valid.");
        }
      }

      const category: CashbookCategory =
        kind === "PARCHI"
          ? "PAKKI_PARCHI"
          : type === "RECEIPT"
            ? "OTHER_RECEIPT"
            : kind === "WEAVING"
              ? "WEAVING_PAYMENT"
              : kind === "SUPPLIER"
                ? "SUPPLIER_PAYMENT"
                : kind === "PARTY"
                  ? "OTHER_PAYMENT"
                  : "EXPENSE";

      const entryData = {
        ...data,
        category,
        partyId,
        weavingId,
        supplierId,
        pakkiParchiId,
        dealId,
      };

      if (id) {
        const before = await tx.cashbookEntry.findUnique({ where: { id } });
        if (!before || before.deletedAt) throw new Error("Entry not found.");

        // Editing a row a deal generated no longer redirects to the deal
        // page — by request, Cashbook is the single place transactions are
        // edited. This does mean the deal's own stored figures (e.g. its
        // recorded commission/checkry) can drift from what Cashbook now
        // shows for that payment, since only the ledger posting is kept in
        // sync here, not the Deal row itself.
        await unpostSource(tx, { cashbookEntryId: id });
        const after = await tx.cashbookEntry.update({ where: { id }, data: entryData });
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

      const created = await tx.cashbookEntry.create({ data: entryData });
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
  revalidatePath("/ledgers/supplier");
  revalidatePath("/balance-sheet");
  revalidatePath("/receivables");
  revalidatePath("/payables");
}

"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { addDays } from "date-fns";
import { db } from "@/lib/db";
import { requireUser } from "@/lib/auth";
import { writeAudit } from "@/lib/audit";
import { nextDealNo, nextParchiNo } from "@/lib/numbering";
import {
  postCashbookToLedger,
  postDispatch,
  postPakkiParchi,
  postSettlement,
  unpostSource,
} from "@/lib/posting";
import { lotAvailableMeters } from "@/lib/production";
import { meterValuePaisa } from "@/lib/money";
import { DEFAULT_CHECKRY_PAISA_PER_METER_X1000 } from "@/lib/rates";
import { NEW_ACCOUNT } from "@/lib/enums";
import {
  FieldErrors,
  date,
  meters,
  money,
  optionalId,
  requiredStr,
  str,
  type ActionState,
} from "@/lib/form";

const LIVE = { deletedAt: null } as const;

/* ---------------------------------------------------------------------- */
/* STAGE 1 — DISPATCH                                                     */
/* ---------------------------------------------------------------------- */

/**
 * Create a dispatch, or edit one that has not yet been settled.
 *
 * Editing re-posts from scratch (reverse out, write again) rather than
 * computing a delta — a delta that is wrong is very hard to spot afterwards.
 */
export async function saveDispatchAction(
  _prev: ActionState,
  form: FormData,
): Promise<ActionState> {
  const user = await requireUser();
  const errors = new FieldErrors();

  const id = str(form, "id");
  const lotId = requiredStr(form, "lotId", errors, "Lot");
  const dispatchDate = date(form, "dispatchDate", errors, "Dispatch date");

  // A party is either picked from the list or typed in right here.
  const partySelection = requiredStr(form, "partyId", errors, "Party");
  const creatingParty = partySelection === NEW_ACCOUNT;
  const newPartyName = creatingParty
    ? requiredStr(form, "newPartyName", errors, "New party name")
    : "";
  const dispatchMeters = meters(form, "dispatchMeters", errors, "Dispatch meters", {
    required: true,
  });
  const ratePaisa = money(form, "rate", errors, "Rate per meter", { required: true });
  const advancePaisa = money(form, "advance", errors, "Amount received now");
  const notes = str(form, "notes");

  if (dispatchMeters <= 0) errors.add("dispatchMeters", "Dispatch meters must be more than zero.");
  if (errors.any) return errors.toState();

  let dealId = id;

  try {
    dealId = await db.$transaction(async (tx) => {
      const settings = await tx.settings.findUniqueOrThrow({ where: { id: "singleton" } });

      const lot = await tx.lot.findUnique({
        where: { id: lotId },
        include: {
          weaving: true,
          deals: { where: LIVE },
        },
      });
      if (!lot || lot.deletedAt) throw new Error("Lot not found.");

      // Available stock excludes this deal's own current figures when editing,
      // otherwise an unchanged edit would appear to overdraw the lot.
      const otherDeals = lot.deals.filter((d) => d.id !== id);
      const available = lotAvailableMeters({
        readyMeters: lot.readyMeters,
        dispatchedMeters: otherDeals.reduce((s, d) => s + d.dispatchMeters, 0),
        rejectedMeters: otherDeals.reduce((s, d) => s + d.rejectionMeters, 0),
      });

      if (dispatchMeters > available) {
        throw new Error(
          `Only ${available} m available in lot ${lot.lotNo}. Reduce the dispatch or add production to the lot.`,
        );
      }

      // Created here, inside the transaction, so it rolls back with everything
      // else if the dispatch turns out to be invalid.
      let partyId = partySelection;
      if (creatingParty) {
        const created = await tx.party.create({
          data: {
            name: newPartyName,
            address: str(form, "newPartyAddress"),
            phone: str(form, "newPartyPhone"),
          },
        });
        partyId = created.id;

        await writeAudit(tx, {
          entityType: "Party",
          entityId: created.id,
          action: "CREATE",
          after: created,
          summary: `Added party "${created.name}" while recording a dispatch`,
          userId: user.id,
        });
      }

      const dueDate = addDays(dispatchDate, settings.settlementCycleDays);
      const core = {
        lotId,
        partyId,
        dispatchDate,
        dispatchMeters,
        ratePaisa,
        dueDate,
        notes,
      };

      let deal;
      if (id) {
        const before = await tx.deal.findUnique({ where: { id } });
        if (!before || before.deletedAt) throw new Error("Deal not found.");
        if (before.status !== "DISPATCHED") {
          throw new Error(
            "This deal has already been settled. Reopen it before changing the dispatch.",
          );
        }

        // Reverse the previous dispatch posting and any advance recorded with it.
        await unpostSource(tx, { dealId: id });
        await tx.cashbookEntry.updateMany({
          where: { dealId: id, deletedAt: null },
          data: { deletedAt: new Date() },
        });

        deal = await tx.deal.update({ where: { id }, data: core });
        await writeAudit(tx, {
          entityType: "Deal",
          entityId: id,
          action: "UPDATE",
          before,
          after: deal,
          summary: `Updated dispatch ${deal.dealNo}`,
          userId: user.id,
        });
      } else {
        const dealNo = await nextDealNo(tx);
        deal = await tx.deal.create({ data: { ...core, dealNo, status: "DISPATCHED" } });
        await writeAudit(tx, {
          entityType: "Deal",
          entityId: deal.id,
          action: "CREATE",
          after: deal,
          summary: `Dispatched ${dispatchMeters} m to party on ${deal.dealNo}`,
          userId: user.id,
        });
      }

      await postDispatch(tx, deal, {
        lotNo: lot.lotNo,
        weavingName: lot.weaving.name,
      });

      // The upfront part-payment, if any was taken at dispatch.
      if (advancePaisa > 0) {
        const cash = await tx.cashbookEntry.create({
          data: {
            date: dispatchDate,
            type: "RECEIPT",
            amountPaisa: advancePaisa,
            narration: `${deal.dealNo} · advance against dispatch`,
            category: "ADVANCE",
            systemGenerated: true,
            partyId,
            dealId: deal.id,
          },
        });
        await postCashbookToLedger(tx, cash);
      }

      return deal.id;
    });
  } catch (error) {
    return {
      error: error instanceof Error ? error.message : "Could not save the dispatch.",
    };
  }

  revalidateDeal(dealId);
  redirect(`/deals/${dealId}`);
}

/* ---------------------------------------------------------------------- */
/* STAGE 2 — SETTLEMENT                                                   */
/* ---------------------------------------------------------------------- */

/**
 * Record rejection figures and the broker's charges, around day 15.
 * Safe to run again: previous settlement postings are reversed first.
 */
export async function settleDealAction(
  _prev: ActionState,
  form: FormData,
): Promise<ActionState> {
  const user = await requireUser();
  const errors = new FieldErrors();

  const id = requiredStr(form, "id", errors, "Deal");
  const settledAt = date(form, "settledAt", errors, "Settlement date");
  const rejectionMeters = meters(form, "rejectionMeters", errors, "Rejection meters");
  const paymentPaisa = money(form, "payment", errors, "Payment received");

  // A broker is optional, picked from the list, or typed in right here.
  const brokerSelection = optionalId(form, "brokerId");
  const creatingBroker = brokerSelection === NEW_ACCOUNT;
  const newBrokerName = creatingBroker
    ? requiredStr(form, "newBrokerName", errors, "New broker name")
    : "";

  if (errors.any) return errors.toState();

  try {
    await db.$transaction(async (tx) => {
      const settings = await tx.settings.findUniqueOrThrow({ where: { id: "singleton" } });
      const deal = await tx.deal.findUnique({ where: { id } });
      if (!deal || deal.deletedAt) throw new Error("Deal not found.");
      if (deal.status === "CLOSED") {
        throw new Error("This deal is closed. Cancel its Pakki Parchi before re-settling.");
      }
      if (rejectionMeters > deal.dispatchMeters) {
        throw new Error(
          `Rejection (${rejectionMeters} m) cannot exceed the ${deal.dispatchMeters} m dispatched.`,
        );
      }

      // Reverse any earlier settlement so re-settling never double-counts.
      await unpostSource(tx, { dealId: id, sourceType: "SETTLEMENT" });

      let brokerId = brokerSelection;
      if (creatingBroker) {
        const created = await tx.broker.create({
          data: { name: newBrokerName, phone: str(form, "newBrokerPhone") },
        });
        brokerId = created.id;

        await writeAudit(tx, {
          entityType: "Broker",
          entityId: created.id,
          action: "CREATE",
          after: created,
          summary: `Added broker "${created.name}" while settling ${deal.dealNo}`,
          userId: user.id,
        });
      }

      const before = { ...deal };
      const updated = await tx.deal.update({
        where: { id },
        data: {
          rejectionMeters,
          brokerId,
          settledAt,
          status: "SETTLED",
          commissionPercentUsed: settings.commissionPercent,
          checkryPaisaPerMeterX1000: DEFAULT_CHECKRY_PAISA_PER_METER_X1000,
        },
      });

      const result = await postSettlement(
        tx,
        updated,
        {
          commissionPercent: settings.commissionPercent,
          checkryPaisaPerMeterX1000: DEFAULT_CHECKRY_PAISA_PER_METER_X1000,
        },
        settledAt,
      );

      await tx.deal.update({
        where: { id },
        data: {
          commissionPaisa: result.commissionPaisa,
          checkryPaisa: result.checkryPaisa,
        },
      });

      // Payment taken at settlement time, if any.
      if (paymentPaisa > 0) {
        const cash = await tx.cashbookEntry.create({
          data: {
            date: settledAt,
            type: "RECEIPT",
            amountPaisa: paymentPaisa,
            narration: `${deal.dealNo} · payment on settlement`,
            category: "DEAL_PAYMENT",
            systemGenerated: true,
            partyId: deal.partyId,
            dealId: deal.id,
          },
        });
        await postCashbookToLedger(tx, cash);
      }

      await writeAudit(tx, {
        entityType: "Deal",
        entityId: id,
        action: "UPDATE",
        before,
        after: { ...updated, ...result },
        summary:
          `Settled ${deal.dealNo}: ${rejectionMeters} m rejected, ` +
          `commission ${result.commissionPaisa / 100}, checkry ${result.checkryPaisa / 100}`,
        userId: user.id,
      });
    });
  } catch (error) {
    return {
      error: error instanceof Error ? error.message : "Could not settle the deal.",
    };
  }

  revalidateDeal(id);
  return { ok: true };
}

/* ---------------------------------------------------------------------- */
/* STAGE 3 — PAKKI PARCHI                                                 */
/* ---------------------------------------------------------------------- */

/**
 * Issue the final bill and close the deal.
 *
 * This is where the weaving's MONEY position moves — its meters moved back at
 * dispatch. Refused while the party still owes anything on the deal, because a
 * Pakki Parchi is by definition the receipt for a completed payment cycle.
 */
export async function issuePakkiParchiAction(
  _prev: ActionState,
  form: FormData,
): Promise<ActionState> {
  const user = await requireUser();
  const errors = new FieldErrors();

  const id = requiredStr(form, "id", errors, "Deal");
  const issueDate = date(form, "issueDate", errors, "Issue date");
  const finalPaymentPaisa = money(form, "finalPayment", errors, "Final payment");

  if (errors.any) return errors.toState();

  try {
    await db.$transaction(async (tx) => {
      const deal = await tx.deal.findUnique({
        where: { id },
        include: {
          party: true,
          lot: { include: { weaving: true } },
          pakkiParchi: true,
        },
      });
      if (!deal || deal.deletedAt) throw new Error("Deal not found.");
      if (deal.status === "DISPATCHED") {
        throw new Error("Record the settlement (rejection and broker) before billing.");
      }
      if (deal.pakkiParchi && !deal.pakkiParchi.deletedAt) {
        throw new Error("A Pakki Parchi has already been issued for this deal.");
      }

      // Record the closing payment first so the outstanding check below sees it.
      let closingPaymentId: string | null = null;
      if (finalPaymentPaisa > 0) {
        const cash = await tx.cashbookEntry.create({
          data: {
            date: issueDate,
            type: "RECEIPT",
            amountPaisa: finalPaymentPaisa,
            // The closing payment is what the bill is raised against, so it is
            // categorised as a Pakki Parchi receipt and linked to the parchi
            // once that has been created below.
            narration: `${deal.dealNo} · final payment`,
            category: "PAKKI_PARCHI",
            systemGenerated: true,
            partyId: deal.partyId,
            dealId: deal.id,
          },
        });
        closingPaymentId = cash.id;
        await postCashbookToLedger(tx, cash);
      }

      // Outstanding on THIS deal only — the party may carry other balances.
      const dealRows = await tx.ledgerEntry.aggregate({
        where: { ...LIVE, accountType: "PARTY", dealId: id },
        _sum: { debitPaisa: true, creditPaisa: true },
      });
      const outstanding =
        (dealRows._sum.debitPaisa ?? 0) - (dealRows._sum.creditPaisa ?? 0);

      if (outstanding > 0) {
        throw new Error(
          `Rs ${(outstanding / 100).toFixed(2)} is still outstanding on this deal. ` +
            `Record the balance payment before issuing the Pakki Parchi.`,
        );
      }

      const { netMeters, weavingDuePaisa } = await postPakkiParchi(
        tx,
        deal,
        deal.lot.weaving,
        issueDate,
      );

      const parchiNo = await nextParchiNo(tx);
      const parchi = await tx.pakkiParchi.create({
        data: {
          parchiNo,
          issueDate,
          dealId: id,
          // Snapshotted: a bill already handed over must never change because a
          // master record was edited afterwards.
          partyNameSnapshot: deal.party.name,
          partyAddressSnapshot: deal.party.address,
          weavingNameSnapshot: deal.lot.weaving.name,
          lotNoSnapshot: deal.lot.lotNo,
          netMeters,
          ratePaisa: deal.ratePaisa,
          amountPaisa: meterValuePaisa(netMeters, deal.ratePaisa),
        },
      });

      // The bill exists only now, so the closing payment is linked to it here.
      if (closingPaymentId) {
        await tx.cashbookEntry.update({
          where: { id: closingPaymentId },
          data: { pakkiParchiId: parchi.id },
        });
      }

      await tx.deal.update({ where: { id }, data: { status: "CLOSED" } });

      await writeAudit(tx, {
        entityType: "PakkiParchi",
        entityId: parchi.id,
        action: "CREATE",
        after: parchi,
        summary:
          `Issued ${parchiNo} for ${deal.dealNo} — ${netMeters} m, ` +
          `weaving credited Rs ${weavingDuePaisa / 100}`,
        userId: user.id,
      });
    });
  } catch (error) {
    return {
      error: error instanceof Error ? error.message : "Could not issue the Pakki Parchi.",
    };
  }

  revalidateDeal(id);
  revalidatePath("/pakki-parchi");
  return { ok: true };
}

/** Cancel an issued bill and reopen the deal for correction. */
export async function cancelPakkiParchiAction(
  _prev: ActionState,
  form: FormData,
): Promise<ActionState> {
  const user = await requireUser();
  const id = str(form, "id");
  if (!id) return { error: "Missing deal." };

  try {
    await db.$transaction(async (tx) => {
      const deal = await tx.deal.findUnique({
        where: { id },
        include: { pakkiParchi: true },
      });
      if (!deal || !deal.pakkiParchi || deal.pakkiParchi.deletedAt) {
        throw new Error("No Pakki Parchi to cancel.");
      }

      // Reverse the weaving credit that issuing the bill created.
      await unpostSource(tx, { dealId: id, sourceType: "PAKKI_PARCHI" });
      await tx.pakkiParchi.update({
        where: { id: deal.pakkiParchi.id },
        data: { deletedAt: new Date() },
      });
      await tx.deal.update({ where: { id }, data: { status: "SETTLED" } });

      await writeAudit(tx, {
        entityType: "PakkiParchi",
        entityId: deal.pakkiParchi.id,
        action: "DELETE",
        before: deal.pakkiParchi,
        summary: `Cancelled ${deal.pakkiParchi.parchiNo}; ${deal.dealNo} reopened`,
        userId: user.id,
      });
    });
  } catch (error) {
    return {
      error: error instanceof Error ? error.message : "Could not cancel the bill.",
    };
  }

  revalidateDeal(id);
  revalidatePath("/pakki-parchi");
  return { ok: true };
}

/* ---------------------------------------------------------------------- */
/* DELETE                                                                 */
/* ---------------------------------------------------------------------- */

/**
 * Soft-delete a deal and everything posted from it: ledger rows, linked
 * cashbook entries, and any bill. Stock returns to the lot automatically,
 * because stock is derived from live deals.
 */
export async function deleteDealAction(
  _prev: ActionState,
  form: FormData,
): Promise<ActionState> {
  const user = await requireUser();
  const id = str(form, "id");
  if (!id) return { error: "Missing deal." };

  try {
    await db.$transaction(async (tx) => {
      const before = await tx.deal.findUnique({
        where: { id },
        include: { pakkiParchi: true },
      });
      if (!before || before.deletedAt) throw new Error("Deal not found.");

      const now = new Date();
      await unpostSource(tx, { dealId: id });
      await tx.cashbookEntry.updateMany({
        where: { dealId: id, deletedAt: null },
        data: { deletedAt: now },
      });
      if (before.pakkiParchi && !before.pakkiParchi.deletedAt) {
        await tx.pakkiParchi.update({
          where: { id: before.pakkiParchi.id },
          data: { deletedAt: now },
        });
      }
      await tx.deal.update({ where: { id }, data: { deletedAt: now } });

      await writeAudit(tx, {
        entityType: "Deal",
        entityId: id,
        action: "DELETE",
        before,
        summary: `Deleted deal ${before.dealNo} and reversed its postings`,
        userId: user.id,
      });
    });
  } catch (error) {
    return {
      error: error instanceof Error ? error.message : "Could not delete the deal.",
    };
  }

  revalidatePath("/deals");
  revalidatePath("/weavings");
  redirect("/deals");
}

function revalidateDeal(id: string) {
  revalidatePath("/");
  revalidatePath("/deals");
  revalidatePath(`/deals/${id}`);
  revalidatePath("/weavings");
  revalidatePath("/cashbook");
  revalidatePath("/ledgers/party");
  revalidatePath("/ledgers/weaving");
  revalidatePath("/ledgers/broker");
}

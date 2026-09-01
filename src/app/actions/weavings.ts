"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { db } from "@/lib/db";
import { requireUser } from "@/lib/auth";
import { writeAudit } from "@/lib/audit";
import { nextLotNo } from "@/lib/numbering";
import { computeReadyMeters, warpMeters, weftMeters } from "@/lib/production";
import {
  FieldErrors,
  date,
  meters,
  money,
  requiredStr,
  str,
  type ActionState,
} from "@/lib/form";

/* ------------------------------------------------------------- weavings */

export async function saveWeavingAction(
  _prev: ActionState,
  form: FormData,
): Promise<ActionState> {
  const user = await requireUser();
  const errors = new FieldErrors();

  const id = str(form, "id");
  const name = requiredStr(form, "name", errors, "Weaving name");
  const ratePerMeterPaisa = money(form, "ratePerMeter", errors, "Rate per meter");
  const openingBalancePaisa = money(form, "openingBalance", errors, "Opening balance", {
    allowNegative: true,
  });
  const openingBalanceDate = date(form, "openingBalanceDate", errors, "Opening balance date");

  if (errors.any) return errors.toState();

  const data = {
    name,
    contact: str(form, "contact"),
    address: str(form, "address"),
    notes: str(form, "notes"),
    ratePerMeterPaisa,
    openingBalancePaisa,
    openingBalanceDate,
  };

  const savedId = await db.$transaction(async (tx) => {
    if (id) {
      const before = await tx.weaving.findUnique({ where: { id } });
      if (!before || before.deletedAt) throw new Error("Weaving not found.");

      const after = await tx.weaving.update({ where: { id }, data });
      await writeAudit(tx, {
        entityType: "Weaving",
        entityId: id,
        action: "UPDATE",
        before,
        after,
        summary: `Updated weaving "${after.name}"`,
        userId: user.id,
      });
      return id;
    }

    const created = await tx.weaving.create({ data });
    await writeAudit(tx, {
      entityType: "Weaving",
      entityId: created.id,
      action: "CREATE",
      after: created,
      summary: `Added weaving "${created.name}"`,
      userId: user.id,
    });
    return created.id;
  });

  revalidatePath("/weavings");
  revalidatePath(`/weavings/${savedId}`);
  redirect(`/weavings/${savedId}`);
}

/**
 * Soft-delete a weaving. Refused while it still holds lots, because deleting it
 * would strand those lots' deals and silently change the books.
 */
export async function deleteWeavingAction(
  _prev: ActionState,
  form: FormData,
): Promise<ActionState> {
  const user = await requireUser();
  const id = str(form, "id");
  if (!id) return { error: "Missing weaving." };

  const lotCount = await db.lot.count({ where: { weavingId: id, deletedAt: null } });
  if (lotCount > 0) {
    return {
      error: `This weaving has ${lotCount} lot(s). Delete or reassign those first.`,
    };
  }

  await db.$transaction(async (tx) => {
    const before = await tx.weaving.findUnique({ where: { id } });
    if (!before || before.deletedAt) throw new Error("Weaving not found.");

    await tx.weaving.update({ where: { id }, data: { deletedAt: new Date() } });
    await writeAudit(tx, {
      entityType: "Weaving",
      entityId: id,
      action: "DELETE",
      before,
      summary: `Deleted weaving "${before.name}"`,
      userId: user.id,
    });
  });

  revalidatePath("/weavings");
  redirect("/weavings");
}

/* ----------------------------------------------------------------- lots */

export async function saveLotAction(
  _prev: ActionState,
  form: FormData,
): Promise<ActionState> {
  const user = await requireUser();
  const errors = new FieldErrors();

  const id = str(form, "id");
  const weavingId = requiredStr(form, "weavingId", errors, "Weaving");
  const lotDate = date(form, "date", errors, "Date");

  const warpBags = meters(form, "warpBags", errors, "Warp bags");
  const warpWeight = meters(form, "warpWeight", errors, "Warp weight");
  const weftBags = meters(form, "weftBags", errors, "Weft bags");
  const weftWeight = meters(form, "weftWeight", errors, "Weft weight");
  const manualReadyMeters = meters(form, "readyMeters", errors, "Ready meters");

  if (errors.any) return errors.toState();

  const warp = warpMeters(warpBags, warpWeight);
  const weft = weftMeters(weftBags, weftWeight);
  const readyMeters = computeReadyMeters({
    warpMeters: warp,
    weftMeters: weft,
    manualReadyMeters,
  });

  const data = {
    weavingId,
    date: lotDate,
    warpBags,
    warpWeight,
    weftBags,
    weftWeight,
    warpMeters: warp,
    weftMeters: weft,
    readyMeters,
    notes: str(form, "notes"),
  };

  try {
    await db.$transaction(async (tx) => {
      if (id) {
        const before = await tx.lot.findUnique({
          where: { id },
          include: { deals: { where: { deletedAt: null } } },
        });
        if (!before || before.deletedAt) throw new Error("Lot not found.");

        // Reducing a lot below what has already gone out would make stock
        // negative and quietly break the weaving's meter position.
        const dispatched = before.deals.reduce(
          (sum, d) => sum + d.dispatchMeters - d.rejectionMeters,
          0,
        );
        if (readyMeters < dispatched) {
          throw new Error(
            `Ready meters cannot be less than the ${dispatched} m already dispatched from this lot.`,
          );
        }

        const after = await tx.lot.update({ where: { id }, data });
        await writeAudit(tx, {
          entityType: "Lot",
          entityId: id,
          action: "UPDATE",
          before,
          after,
          summary: `Updated lot ${after.lotNo}`,
          userId: user.id,
        });
        return;
      }

      const lotNo = await nextLotNo(tx, weavingId);
      const created = await tx.lot.create({ data: { ...data, lotNo } });
      await writeAudit(tx, {
        entityType: "Lot",
        entityId: created.id,
        action: "CREATE",
        after: created,
        summary: `Added lot ${created.lotNo}`,
        userId: user.id,
      });
    });
  } catch (error) {
    return { error: error instanceof Error ? error.message : "Could not save lot." };
  }

  revalidatePath(`/weavings/${weavingId}`);
  return { ok: true };
}

/** Soft-delete a lot. Refused while any deal still draws from it. */
export async function deleteLotAction(
  _prev: ActionState,
  form: FormData,
): Promise<ActionState> {
  const user = await requireUser();
  const id = str(form, "id");
  if (!id) return { error: "Missing lot." };

  const dealCount = await db.deal.count({ where: { lotId: id, deletedAt: null } });
  if (dealCount > 0) {
    return {
      error: `This lot has ${dealCount} deal(s) against it. Delete those first.`,
    };
  }

  const weavingId = await db.$transaction(async (tx) => {
    const before = await tx.lot.findUnique({ where: { id } });
    if (!before || before.deletedAt) throw new Error("Lot not found.");

    await tx.lot.update({ where: { id }, data: { deletedAt: new Date() } });
    await writeAudit(tx, {
      entityType: "Lot",
      entityId: id,
      action: "DELETE",
      before,
      summary: `Deleted lot ${before.lotNo}`,
      userId: user.id,
    });
    return before.weavingId;
  });

  revalidatePath(`/weavings/${weavingId}`);
  return { ok: true };
}

"use server";

import { revalidatePath } from "next/cache";
import { db } from "@/lib/db";
import { requireUser } from "@/lib/auth";
import { writeAudit } from "@/lib/audit";
import { postConversionLot, unpostSource } from "@/lib/posting";
import { computeConversionLot } from "@/lib/conversion";
import {
  FieldErrors,
  date,
  meters,
  money,
  requiredStr,
  str,
  type ActionState,
} from "@/lib/form";

export async function saveConversionLotAction(
  _prev: ActionState,
  form: FormData,
): Promise<ActionState> {
  const user = await requireUser();
  const errors = new FieldErrors();

  const id = str(form, "id");
  const qualityId = requiredStr(form, "qualityId", errors, "Quality");
  const lotDate = date(form, "date", errors, "Date");
  const receiveMeters = meters(form, "receiveMeters", errors, "Receive meters", {
    required: true,
  });
  const rejectionMeters = meters(form, "rejectionMeters", errors, "Rejection meters");
  const lkMeters = meters(form, "lkMeters", errors, "L/K meters");
  const ratePaisaPerMeter = money(form, "ratePaisaPerMeter", errors, "Rate", {
    required: true,
  });

  if (rejectionMeters + lkMeters > receiveMeters) {
    errors.add(
      "rejectionMeters",
      "Rejection + L/K cannot exceed receive meters.",
    );
  }

  if (errors.any) return errors.toState();

  try {
    await db.$transaction(async (tx) => {
      const quality = await tx.weavingQuality.findUnique({ where: { id: qualityId } });
      if (!quality || quality.deletedAt) throw new Error("Quality not found.");

      const computed = computeConversionLot({
        receiveMeters,
        rejectionMeters,
        lkMeters,
        ratePaisaPerMeter,
        commissionPercent: quality.conversionCommissionPercent,
        checkryPaisaPerMeterX1000: quality.checkryPaisaPerMeterX1000,
        overheadPaisaPerMeter: quality.overheadPaisaPerMeter,
      });

      const data = {
        qualityId,
        date: lotDate,
        billNo: str(form, "billNo"),
        receiveMeters,
        rejectionMeters,
        lkMeters,
        netMeters: computed.netMeters,
        ratePaisaPerMeter,
        amountPaisa: computed.amountPaisa,
        commissionPercentUsed: quality.conversionCommissionPercent,
        checkryPaisaPerMeterX1000Used: quality.checkryPaisaPerMeterX1000,
        overheadPaisaPerMeterUsed: quality.overheadPaisaPerMeter,
        commissionPaisa: computed.commissionPaisa,
        checkryPaisa: computed.checkryPaisa,
        finalAmountPaisa: computed.finalAmountPaisa,
        overheadPaisa: computed.overheadPaisa,
        notes: str(form, "notes"),
      };

      if (id) {
        const before = await tx.conversionLot.findUnique({ where: { id } });
        if (!before || before.deletedAt) throw new Error("Lot not found.");

        // Reverse the prior postings first so re-saving never double-counts —
        // mirrors settleDealAction's idempotent re-settle pattern.
        await unpostSource(tx, { conversionLotId: id, sourceType: "CONVERSION_LOT" });
        const after = await tx.conversionLot.update({ where: { id }, data });
        await postConversionLot(tx, after, quality, lotDate);

        await writeAudit(tx, {
          entityType: "ConversionLot",
          entityId: id,
          action: "UPDATE",
          before,
          after,
          summary: `Updated lot ${after.billNo || id}: ${computed.netMeters} m net, final ${
            computed.finalAmountPaisa / 100
          }`,
          userId: user.id,
        });
        return;
      }

      const created = await tx.conversionLot.create({ data });
      await postConversionLot(tx, created, quality, lotDate);

      await writeAudit(tx, {
        entityType: "ConversionLot",
        entityId: created.id,
        action: "CREATE",
        after: created,
        summary: `Settled lot ${created.billNo || created.id}: ${computed.netMeters} m net, final ${
          computed.finalAmountPaisa / 100
        }`,
        userId: user.id,
      });
    });
  } catch (error) {
    return {
      error: error instanceof Error ? error.message : "Could not save the lot.",
    };
  }

  await revalidateConversion(qualityId);
  return { ok: true };
}

export async function deleteConversionLotAction(
  _prev: ActionState,
  form: FormData,
): Promise<ActionState> {
  const user = await requireUser();
  const id = str(form, "id");
  if (!id) return { error: "Missing lot." };

  let qualityId = "";
  await db.$transaction(async (tx) => {
    const before = await tx.conversionLot.findUnique({ where: { id } });
    if (!before || before.deletedAt) throw new Error("Lot not found.");
    qualityId = before.qualityId;

    await unpostSource(tx, { conversionLotId: id, sourceType: "CONVERSION_LOT" });
    await tx.conversionLot.update({ where: { id }, data: { deletedAt: new Date() } });

    await writeAudit(tx, {
      entityType: "ConversionLot",
      entityId: id,
      action: "DELETE",
      before,
      summary: `Deleted lot ${before.billNo || id}`,
      userId: user.id,
    });
  });

  await revalidateConversion(qualityId);
  return { ok: true };
}

async function revalidateConversion(qualityId: string) {
  const quality = await db.weavingQuality.findUnique({ where: { id: qualityId } });
  const weavingId = quality?.weavingId;

  revalidatePath("/");
  if (weavingId) {
    revalidatePath(`/weavings/${weavingId}`);
    revalidatePath(`/weavings/${weavingId}/conversion`);
  }
  revalidatePath("/weavings");
  revalidatePath("/ledgers/weaving");
  revalidatePath("/weaving-dashboard");
  revalidatePath("/balance-sheet");
}

"use server";

import { revalidatePath } from "next/cache";
import { db } from "@/lib/db";
import { requireUser } from "@/lib/auth";
import { writeAudit } from "@/lib/audit";
import { rupeesToPaisaX1000 } from "@/lib/money";
import {
  FieldErrors,
  meters,
  money,
  percent,
  requiredStr,
  str,
  type ActionState,
} from "@/lib/form";

/**
 * A weaving quality's yield and settlement constants (see WeavingQuality in
 * prisma/schema.prisma for why the yield numbers are configured directly
 * rather than derived from a formula). Set up rarely — once per fabric
 * width/quality a weaving produces — so this is plain CRUD, not a
 * transaction-heavy flow like a lot settlement.
 */
export async function saveWeavingQualityAction(
  _prev: ActionState,
  form: FormData,
): Promise<ActionState> {
  const user = await requireUser();
  const errors = new FieldErrors();

  const id = str(form, "id");
  const weavingId = requiredStr(form, "weavingId", errors, "Weaving");
  const name = requiredStr(form, "name", errors, "Quality name");

  const tanaMetersPerBag = meters(form, "tanaMetersPerBag", errors, "Tana meters/bag");
  const banaMetersPerBag = meters(form, "banaMetersPerBag", errors, "Bana meters/bag");
  const doraMetersPerBag = meters(form, "doraMetersPerBag", errors, "Dora meters/bag");
  const conversionCommissionPercent = percent(
    form,
    "conversionCommissionPercent",
    errors,
    "Commission %",
  );
  // Parsed straight to thousandths of a paisa rather than through money()'s
  // whole-paisa rounding, which would silently destroy a rate like Rs 0.015/m.
  const checkryRaw = str(form, "checkryPaisaPerMeter");
  if (checkryRaw && Number(checkryRaw.replace(/,/g, "")) < 0) {
    errors.add("checkryPaisaPerMeter", "Checkry per meter cannot be negative.");
  }
  const checkryPaisaPerMeterX1000 = rupeesToPaisaX1000(checkryRaw);
  const overheadPaisaPerMeter = money(
    form,
    "overheadPaisaPerMeter",
    errors,
    "Overhead per meter",
  );

  if (errors.any) return errors.toState();

  const data = {
    weavingId,
    name,
    tanaMetersPerBag,
    banaMetersPerBag,
    doraMetersPerBag,
    conversionCommissionPercent,
    checkryPaisaPerMeterX1000,
    overheadPaisaPerMeter,
  };

  try {
    await db.$transaction(async (tx) => {
      if (id) {
        const before = await tx.weavingQuality.findUnique({ where: { id } });
        if (!before || before.deletedAt) throw new Error("Quality not found.");

        const after = await tx.weavingQuality.update({ where: { id }, data });
        await writeAudit(tx, {
          entityType: "WeavingQuality",
          entityId: id,
          action: "UPDATE",
          before,
          after,
          summary: `Updated quality "${after.name}"`,
          userId: user.id,
        });
        return;
      }

      const created = await tx.weavingQuality.create({ data });
      await writeAudit(tx, {
        entityType: "WeavingQuality",
        entityId: created.id,
        action: "CREATE",
        after: created,
        summary: `Added quality "${created.name}"`,
        userId: user.id,
      });
    });
  } catch (error) {
    return {
      error: error instanceof Error ? error.message : "Could not save the quality.",
    };
  }

  revalidatePath(`/weavings/${weavingId}`);
  revalidatePath(`/weavings/${weavingId}/conversion`);
  return { ok: true };
}

/** Soft-delete a quality. Refused while it still holds live purchases or lots. */
export async function deleteWeavingQualityAction(
  _prev: ActionState,
  form: FormData,
): Promise<ActionState> {
  const user = await requireUser();
  const id = str(form, "id");
  if (!id) return { error: "Missing quality." };

  const [purchaseCount, lotCount] = await Promise.all([
    db.yarnPurchase.count({ where: { qualityId: id, deletedAt: null } }),
    db.conversionLot.count({ where: { qualityId: id, deletedAt: null } }),
  ]);
  if (purchaseCount > 0 || lotCount > 0) {
    return {
      error: `This quality has ${purchaseCount} purchase(s) and ${lotCount} lot(s) against it. Delete those first.`,
    };
  }

  const weavingId = await db.$transaction(async (tx) => {
    const before = await tx.weavingQuality.findUnique({ where: { id } });
    if (!before || before.deletedAt) throw new Error("Quality not found.");

    await tx.weavingQuality.update({ where: { id }, data: { deletedAt: new Date() } });
    await writeAudit(tx, {
      entityType: "WeavingQuality",
      entityId: id,
      action: "DELETE",
      before,
      summary: `Deleted quality "${before.name}"`,
      userId: user.id,
    });
    return before.weavingId;
  });

  revalidatePath(`/weavings/${weavingId}`);
  revalidatePath(`/weavings/${weavingId}/conversion`);
  return { ok: true };
}

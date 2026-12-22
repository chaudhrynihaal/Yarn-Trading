"use server";

import { revalidatePath } from "next/cache";
import { db } from "@/lib/db";
import { requireUser } from "@/lib/auth";
import { writeAudit } from "@/lib/audit";
import { postYarnPurchase, unpostSource } from "@/lib/posting";
import { computeYarnPurchase } from "@/lib/yarn";
import { isYarnType } from "@/lib/enums";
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

export async function saveYarnPurchaseAction(
  _prev: ActionState,
  form: FormData,
): Promise<ActionState> {
  const user = await requireUser();
  const errors = new FieldErrors();

  const id = str(form, "id");
  const qualityId = requiredStr(form, "qualityId", errors, "Quality");
  const purchaseDate = date(form, "date", errors, "Date");
  const yarnTypeRaw = requiredStr(form, "yarnType", errors, "Yarn type");
  const bags = meters(form, "bags", errors, "Bags", { required: true });
  const ratePaisaPerBag = money(form, "ratePaisaPerBag", errors, "Rate per bag", {
    required: true,
  });
  const supplierId = optionalId(form, "supplierId");

  if (!isYarnType(yarnTypeRaw)) errors.add("yarnType", "Choose a yarn type.");
  if (errors.any) return errors.toState();
  const yarnType = yarnTypeRaw as "TANA" | "BANA" | "DORA";

  let weavingId = "";

  try {
    await db.$transaction(async (tx) => {
      const quality = await tx.weavingQuality.findUnique({ where: { id: qualityId } });
      if (!quality || quality.deletedAt) throw new Error("Quality not found.");
      weavingId = quality.weavingId;

      const metersPerBag =
        yarnType === "TANA"
          ? quality.tanaMetersPerBag
          : yarnType === "BANA"
            ? quality.banaMetersPerBag
            : quality.doraMetersPerBag;

      const computed = computeYarnPurchase({ bags, ratePaisaPerBag, metersPerBag });

      let supplier: { id: string } | null = null;
      if (supplierId) {
        const found = await tx.supplier.findUnique({ where: { id: supplierId } });
        if (!found || found.deletedAt) throw new Error("Supplier not found.");
        supplier = found;
      }

      const data = {
        qualityId,
        date: purchaseDate,
        doNo: str(form, "doNo"),
        yarnType,
        bags,
        ratePaisaPerBag,
        supplierId,
        metersPerBagUsed: metersPerBag,
        amountPaisa: computed.amountPaisa,
        estMeters: computed.estMeters,
        costPaisaPerMeter: computed.costPaisaPerMeter,
        notes: str(form, "notes"),
      };

      if (id) {
        const before = await tx.yarnPurchase.findUnique({ where: { id } });
        if (!before || before.deletedAt) throw new Error("Purchase not found.");

        await unpostSource(tx, { yarnPurchaseId: id, sourceType: "YARN_PURCHASE" });
        const after = await tx.yarnPurchase.update({ where: { id }, data });
        await postYarnPurchase(tx, after, supplier, purchaseDate);

        await writeAudit(tx, {
          entityType: "YarnPurchase",
          entityId: id,
          action: "UPDATE",
          before,
          after,
          summary: `Updated ${yarnType} purchase of ${bags} bags`,
          userId: user.id,
        });
        return;
      }

      const created = await tx.yarnPurchase.create({ data });
      await postYarnPurchase(tx, created, supplier, purchaseDate);

      await writeAudit(tx, {
        entityType: "YarnPurchase",
        entityId: created.id,
        action: "CREATE",
        after: created,
        summary: `Added ${yarnType} purchase of ${bags} bags`,
        userId: user.id,
      });
    });
  } catch (error) {
    return {
      error: error instanceof Error ? error.message : "Could not save the purchase.",
    };
  }

  revalidateConversion(weavingId);
  return { ok: true };
}

export async function deleteYarnPurchaseAction(
  _prev: ActionState,
  form: FormData,
): Promise<ActionState> {
  const user = await requireUser();
  const id = str(form, "id");
  if (!id) return { error: "Missing purchase." };

  let weavingId = "";
  await db.$transaction(async (tx) => {
    const before = await tx.yarnPurchase.findUnique({
      where: { id },
      include: { quality: true },
    });
    if (!before || before.deletedAt) throw new Error("Purchase not found.");
    weavingId = before.quality.weavingId;

    await unpostSource(tx, { yarnPurchaseId: id, sourceType: "YARN_PURCHASE" });
    await tx.yarnPurchase.update({ where: { id }, data: { deletedAt: new Date() } });

    await writeAudit(tx, {
      entityType: "YarnPurchase",
      entityId: id,
      action: "DELETE",
      before,
      summary: `Deleted ${before.yarnType} purchase of ${before.bags} bags`,
      userId: user.id,
    });
  });

  revalidateConversion(weavingId);
  return { ok: true };
}

function revalidateConversion(weavingId: string) {
  revalidatePath(`/weavings/${weavingId}/conversion`);
  revalidatePath(`/weavings/${weavingId}`);
  revalidatePath("/weaving-dashboard");
  revalidatePath("/ledgers/supplier");
  revalidatePath("/balance-sheet");
}

"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { db } from "@/lib/db";
import { requireUser } from "@/lib/auth";
import { writeAudit } from "@/lib/audit";
import {
  FieldErrors,
  date,
  money,
  requiredStr,
  str,
  type ActionState,
} from "@/lib/form";

/* ------------------------------------------------------------- suppliers */

export async function saveSupplierAction(
  _prev: ActionState,
  form: FormData,
): Promise<ActionState> {
  const user = await requireUser();
  const errors = new FieldErrors();

  const id = str(form, "id");
  const name = requiredStr(form, "name", errors, "Supplier name");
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
    openingBalancePaisa,
    openingBalanceDate,
  };

  const savedId = await db.$transaction(async (tx) => {
    if (id) {
      const before = await tx.supplier.findUnique({ where: { id } });
      if (!before || before.deletedAt) throw new Error("Supplier not found.");

      const after = await tx.supplier.update({ where: { id }, data });
      await writeAudit(tx, {
        entityType: "Supplier",
        entityId: id,
        action: "UPDATE",
        before,
        after,
        summary: `Updated supplier "${after.name}"`,
        userId: user.id,
      });
      return id;
    }

    const created = await tx.supplier.create({ data });
    await writeAudit(tx, {
      entityType: "Supplier",
      entityId: created.id,
      action: "CREATE",
      after: created,
      summary: `Added supplier "${created.name}"`,
      userId: user.id,
    });
    return created.id;
  });

  revalidatePath("/suppliers");
  revalidatePath(`/suppliers/${savedId}`);
  redirect(`/suppliers/${savedId}`);
}

/** Soft-delete a supplier. Refused while it still holds live yarn purchases. */
export async function deleteSupplierAction(
  _prev: ActionState,
  form: FormData,
): Promise<ActionState> {
  const user = await requireUser();
  const id = str(form, "id");
  if (!id) return { error: "Missing supplier." };

  const purchaseCount = await db.yarnPurchase.count({
    where: { supplierId: id, deletedAt: null },
  });
  if (purchaseCount > 0) {
    return {
      error: `This supplier has ${purchaseCount} yarn purchase(s) against it. Delete those first.`,
    };
  }

  await db.$transaction(async (tx) => {
    const before = await tx.supplier.findUnique({ where: { id } });
    if (!before || before.deletedAt) throw new Error("Supplier not found.");

    await tx.supplier.update({ where: { id }, data: { deletedAt: new Date() } });
    await writeAudit(tx, {
      entityType: "Supplier",
      entityId: id,
      action: "DELETE",
      before,
      summary: `Deleted supplier "${before.name}"`,
      userId: user.id,
    });
  });

  revalidatePath("/suppliers");
  redirect("/suppliers");
}

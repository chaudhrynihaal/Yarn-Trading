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

/* -------------------------------------------------------------- parties */

export async function savePartyAction(
  _prev: ActionState,
  form: FormData,
): Promise<ActionState> {
  const user = await requireUser();
  const errors = new FieldErrors();

  const id = str(form, "id");
  const name = requiredStr(form, "name", errors, "Party name");
  const openingBalancePaisa = money(form, "openingBalance", errors, "Opening balance", {
    allowNegative: true,
  });
  const openingBalanceDate = date(form, "openingBalanceDate", errors, "Opening balance date");

  if (errors.any) return errors.toState();

  // "auto" leaves the status derived from open deals and balance.
  const overrideRaw = str(form, "activeOverride");
  const activeOverride =
    overrideRaw === "active" ? true : overrideRaw === "inactive" ? false : null;

  const data = {
    name,
    address: str(form, "address"),
    phone: str(form, "phone"),
    notes: str(form, "notes"),
    openingBalancePaisa,
    openingBalanceDate,
    activeOverride,
  };

  const savedId = await db.$transaction(async (tx) => {
    if (id) {
      const before = await tx.party.findUnique({ where: { id } });
      if (!before || before.deletedAt) throw new Error("Party not found.");

      const after = await tx.party.update({ where: { id }, data });
      await writeAudit(tx, {
        entityType: "Party",
        entityId: id,
        action: "UPDATE",
        before,
        after,
        summary: `Updated party "${after.name}"`,
        userId: user.id,
      });
      return id;
    }

    const created = await tx.party.create({ data });
    await writeAudit(tx, {
      entityType: "Party",
      entityId: created.id,
      action: "CREATE",
      after: created,
      summary: `Added party "${created.name}"`,
      userId: user.id,
    });
    return created.id;
  });

  revalidatePath("/parties");
  revalidatePath(`/parties/${savedId}`);
  redirect(`/parties/${savedId}`);
}

export async function deletePartyAction(
  _prev: ActionState,
  form: FormData,
): Promise<ActionState> {
  const user = await requireUser();
  const id = str(form, "id");
  if (!id) return { error: "Missing party." };

  const dealCount = await db.deal.count({ where: { partyId: id, deletedAt: null } });
  if (dealCount > 0) {
    return { error: `This party has ${dealCount} deal(s). Delete those first.` };
  }

  await db.$transaction(async (tx) => {
    const before = await tx.party.findUnique({ where: { id } });
    if (!before || before.deletedAt) throw new Error("Party not found.");

    await tx.party.update({ where: { id }, data: { deletedAt: new Date() } });
    await writeAudit(tx, {
      entityType: "Party",
      entityId: id,
      action: "DELETE",
      before,
      summary: `Deleted party "${before.name}"`,
      userId: user.id,
    });
  });

  revalidatePath("/parties");
  redirect("/parties");
}

/* -------------------------------------------------------------- brokers */

export async function saveBrokerAction(
  _prev: ActionState,
  form: FormData,
): Promise<ActionState> {
  const user = await requireUser();
  const errors = new FieldErrors();

  const id = str(form, "id");
  const name = requiredStr(form, "name", errors, "Broker name");
  const openingBalancePaisa = money(form, "openingBalance", errors, "Opening balance", {
    allowNegative: true,
  });
  const openingBalanceDate = date(form, "openingBalanceDate", errors, "Opening balance date");

  if (errors.any) return errors.toState();

  const data = {
    name,
    phone: str(form, "phone"),
    notes: str(form, "notes"),
    openingBalancePaisa,
    openingBalanceDate,
  };

  const savedId = await db.$transaction(async (tx) => {
    if (id) {
      const before = await tx.broker.findUnique({ where: { id } });
      if (!before || before.deletedAt) throw new Error("Broker not found.");

      const after = await tx.broker.update({ where: { id }, data });
      await writeAudit(tx, {
        entityType: "Broker",
        entityId: id,
        action: "UPDATE",
        before,
        after,
        summary: `Updated broker "${after.name}"`,
        userId: user.id,
      });
      return id;
    }

    const created = await tx.broker.create({ data });
    await writeAudit(tx, {
      entityType: "Broker",
      entityId: created.id,
      action: "CREATE",
      after: created,
      summary: `Added broker "${created.name}"`,
      userId: user.id,
    });
    return created.id;
  });

  revalidatePath("/brokers");
  revalidatePath(`/brokers/${savedId}`);
  redirect(`/brokers/${savedId}`);
}

export async function deleteBrokerAction(
  _prev: ActionState,
  form: FormData,
): Promise<ActionState> {
  const user = await requireUser();
  const id = str(form, "id");
  if (!id) return { error: "Missing broker." };

  const dealCount = await db.deal.count({ where: { brokerId: id, deletedAt: null } });
  if (dealCount > 0) {
    return { error: `This broker is on ${dealCount} deal(s). Reassign those first.` };
  }

  await db.$transaction(async (tx) => {
    const before = await tx.broker.findUnique({ where: { id } });
    if (!before || before.deletedAt) throw new Error("Broker not found.");

    await tx.broker.update({ where: { id }, data: { deletedAt: new Date() } });
    await writeAudit(tx, {
      entityType: "Broker",
      entityId: id,
      action: "DELETE",
      before,
      summary: `Deleted broker "${before.name}"`,
      userId: user.id,
    });
  });

  revalidatePath("/brokers");
  redirect("/brokers");
}

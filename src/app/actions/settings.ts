"use server";

import { revalidatePath } from "next/cache";
import { db } from "@/lib/db";
import { requireUser } from "@/lib/auth";
import { writeAudit } from "@/lib/audit";
import { FieldErrors, percent, str, type ActionState } from "@/lib/form";

/**
 * Business settings: letterhead for the Pakki Parchi, and the default rates and
 * cycle lengths.
 *
 * Changing a rate here affects FUTURE settlements only — each deal snapshots
 * the rates in force when it was settled, so history never moves under you.
 */
export async function saveSettingsAction(
  _prev: ActionState,
  form: FormData,
): Promise<ActionState> {
  const user = await requireUser();
  const errors = new FieldErrors();

  const commissionPercent = percent(form, "commissionPercent", errors, "Commission");

  const cycleRaw = Number(str(form, "settlementCycleDays"));
  const reminderRaw = Number(str(form, "reminderFlagDays"));

  if (!Number.isInteger(cycleRaw) || cycleRaw < 1 || cycleRaw > 365) {
    errors.add("settlementCycleDays", "Payment cycle must be between 1 and 365 days.");
  }
  if (!Number.isInteger(reminderRaw) || reminderRaw < 1 || reminderRaw > 365) {
    errors.add("reminderFlagDays", "Reminder must be between 1 and 365 days.");
  }
  if (reminderRaw >= cycleRaw) {
    errors.add(
      "reminderFlagDays",
      "The reminder has to come before the cycle ends, so it must be fewer days than the cycle.",
    );
  }

  if (errors.any) return errors.toState();

  await db.$transaction(async (tx) => {
    const before = await tx.settings.findUnique({ where: { id: "singleton" } });

    const after = await tx.settings.upsert({
      where: { id: "singleton" },
      update: {
        businessName: str(form, "businessName") || "ALI SAPNA FABRICS",
        businessAddress: str(form, "businessAddress"),
        businessPhone: str(form, "businessPhone"),
        businessEmail: str(form, "businessEmail"),
        commissionPercent,
        settlementCycleDays: cycleRaw,
        reminderFlagDays: reminderRaw,
      },
      create: {
        id: "singleton",
        businessName: str(form, "businessName") || "ALI SAPNA FABRICS",
        businessAddress: str(form, "businessAddress"),
        businessPhone: str(form, "businessPhone"),
        businessEmail: str(form, "businessEmail"),
        commissionPercent,
        settlementCycleDays: cycleRaw,
        reminderFlagDays: reminderRaw,
      },
    });

    await writeAudit(tx, {
      entityType: "Settings",
      entityId: "singleton",
      action: before ? "UPDATE" : "CREATE",
      before,
      after,
      summary: "Updated business settings",
      userId: user.id,
    });
  });

  revalidatePath("/settings");
  revalidatePath("/");
  return { ok: true };
}

"use client";

import { saveSettingsAction } from "@/app/actions/settings";
import { ActionForm } from "@/components/action-form";
import { Field, Input, Textarea } from "@/components/ui";

export type SettingsFormValues = {
  businessName: string;
  businessAddress: string;
  businessPhone: string;
  businessEmail: string;
  commissionPercent: number;
  settlementCycleDays: number;
  reminderFlagDays: number;
};

export function SettingsForm({ value }: { value: SettingsFormValues }) {
  return (
    <ActionForm
      action={saveSettingsAction}
      submitLabel="Save settings"
      onDoneMessage="Settings saved."
    >
      <Field label="Business name" htmlFor="businessName">
        <Input
          id="businessName"
          name="businessName"
          defaultValue={value.businessName}
          required
        />
      </Field>

      <Field
        label="Address"
        htmlFor="businessAddress"
        hint="Appears under the business name on the Pakki Parchi letterhead."
      >
        <Textarea
          id="businessAddress"
          name="businessAddress"
          defaultValue={value.businessAddress}
        />
      </Field>

      <div className="grid gap-3 sm:grid-cols-2">
        <Field label="Phone" htmlFor="businessPhone">
          <Input
            id="businessPhone"
            name="businessPhone"
            defaultValue={value.businessPhone}
          />
        </Field>
        <Field label="Email" htmlFor="businessEmail">
          <Input
            id="businessEmail"
            name="businessEmail"
            defaultValue={value.businessEmail}
          />
        </Field>
      </div>

      <div className="grid gap-3 sm:grid-cols-3">
        <Field
          label="Commission %"
          htmlFor="commissionPercent"
          hint="Of net meter value."
        >
          <Input
            id="commissionPercent"
            name="commissionPercent"
            inputMode="decimal"
            defaultValue={String(value.commissionPercent)}
          />
        </Field>

        <Field
          label="Payment cycle (days)"
          htmlFor="settlementCycleDays"
          hint="Sets each deal's due date."
        >
          <Input
            id="settlementCycleDays"
            name="settlementCycleDays"
            inputMode="numeric"
            defaultValue={String(value.settlementCycleDays)}
          />
        </Field>

        <Field
          label="Reminder (days)"
          htmlFor="reminderFlagDays"
          hint="Early nudge before the cycle ends."
        >
          <Input
            id="reminderFlagDays"
            name="reminderFlagDays"
            inputMode="numeric"
            defaultValue={String(value.reminderFlagDays)}
          />
        </Field>
      </div>

      <p className="text-xs text-ink-faint">
        Changing the commission rate applies to future settlements only. Deals
        already settled keep the rate they were settled at.
      </p>
    </ActionForm>
  );
}

"use client";

import { saveWeavingAction } from "@/app/actions/weavings";
import { ActionForm } from "@/components/action-form";
import { Field, Input, Textarea } from "@/components/ui";
import { paisaToRupees } from "@/lib/money";
import { toDateInput } from "@/lib/form";

export type WeavingFormValues = {
  id?: string;
  name: string;
  contact: string;
  address: string;
  notes: string;
  ratePerMeterPaisa: number;
  openingBalancePaisa: number;
  openingBalanceDate: Date;
};

export function WeavingForm({ value }: { value?: WeavingFormValues }) {
  const isEdit = Boolean(value?.id);

  return (
    <ActionForm
      action={saveWeavingAction}
      submitLabel={isEdit ? "Save changes" : "Add weaving"}
    >
      {value?.id ? <input type="hidden" name="id" value={value.id} /> : null}

      <Field label="Weaving name" htmlFor="name">
        <Input
          id="name"
          name="name"
          defaultValue={value?.name ?? ""}
          required
          autoFocus
          placeholder="e.g. Bismillah Weaving"
        />
      </Field>

      <div className="grid gap-3 sm:grid-cols-2">
        <Field label="Contact" htmlFor="contact">
          <Input id="contact" name="contact" defaultValue={value?.contact ?? ""} />
        </Field>

        <Field
          label="Rate per meter (Rs)"
          htmlFor="ratePerMeter"
          hint="What you pay this weaving for each meter supplied."
        >
          <Input
            id="ratePerMeter"
            name="ratePerMeter"
            inputMode="decimal"
            defaultValue={
              value ? String(paisaToRupees(value.ratePerMeterPaisa)) : ""
            }
            placeholder="0.00"
          />
        </Field>
      </div>

      <Field label="Address" htmlFor="address">
        <Input id="address" name="address" defaultValue={value?.address ?? ""} />
      </Field>

      <div className="grid gap-3 sm:grid-cols-2">
        <Field
          label="Opening balance (Rs)"
          htmlFor="openingBalance"
          hint="Positive if the weaving already owes you. Negative if you owe them."
        >
          <Input
            id="openingBalance"
            name="openingBalance"
            inputMode="decimal"
            defaultValue={
              value ? String(paisaToRupees(value.openingBalancePaisa)) : "0"
            }
          />
        </Field>

        <Field label="Opening balance as at" htmlFor="openingBalanceDate">
          <Input
            id="openingBalanceDate"
            name="openingBalanceDate"
            type="date"
            defaultValue={toDateInput(value?.openingBalanceDate ?? new Date())}
          />
        </Field>
      </div>

      <Field label="Notes" htmlFor="notes">
        <Textarea id="notes" name="notes" defaultValue={value?.notes ?? ""} />
      </Field>
    </ActionForm>
  );
}

"use client";

import { saveSupplierAction } from "@/app/actions/suppliers";
import { ActionForm } from "@/components/action-form";
import { Field, Input, Textarea } from "@/components/ui";
import { paisaToRupees } from "@/lib/money";
import { toDateInput } from "@/lib/form";

export type SupplierFormValues = {
  id?: string;
  name: string;
  contact: string;
  address: string;
  notes: string;
  openingBalancePaisa: number;
  openingBalanceDate: Date;
};

export function SupplierForm({ value }: { value?: SupplierFormValues }) {
  const isEdit = Boolean(value?.id);

  return (
    <ActionForm
      action={saveSupplierAction}
      submitLabel={isEdit ? "Save changes" : "Add supplier"}
    >
      {value?.id ? <input type="hidden" name="id" value={value.id} /> : null}

      <Field label="Supplier name" htmlFor="name">
        <Input
          id="name"
          name="name"
          defaultValue={value?.name ?? ""}
          required
          autoFocus
        />
      </Field>

      <div className="grid gap-3 sm:grid-cols-2">
        <Field label="Contact" htmlFor="contact">
          <Input id="contact" name="contact" defaultValue={value?.contact ?? ""} />
        </Field>

        <Field label="Address" htmlFor="address">
          <Input id="address" name="address" defaultValue={value?.address ?? ""} />
        </Field>
      </div>

      <div className="grid gap-3 sm:grid-cols-2">
        <Field
          label="Opening balance (Rs)"
          htmlFor="openingBalance"
          hint="Negative if you already owe this supplier."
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

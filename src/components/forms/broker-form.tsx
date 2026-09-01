"use client";

import { saveBrokerAction } from "@/app/actions/accounts";
import { ActionForm } from "@/components/action-form";
import { Field, Input, Textarea } from "@/components/ui";
import { paisaToRupees } from "@/lib/money";
import { toDateInput } from "@/lib/form";

export type BrokerFormValues = {
  id?: string;
  name: string;
  phone: string;
  notes: string;
  openingBalancePaisa: number;
  openingBalanceDate: Date;
};

export function BrokerForm({ value }: { value?: BrokerFormValues }) {
  const isEdit = Boolean(value?.id);

  return (
    <ActionForm
      action={saveBrokerAction}
      submitLabel={isEdit ? "Save changes" : "Add broker"}
    >
      {value?.id ? <input type="hidden" name="id" value={value.id} /> : null}

      <Field label="Broker name" htmlFor="name">
        <Input
          id="name"
          name="name"
          defaultValue={value?.name ?? ""}
          required
          autoFocus
        />
      </Field>

      <Field label="Phone" htmlFor="phone">
        <Input id="phone" name="phone" defaultValue={value?.phone ?? ""} />
      </Field>

      <div className="grid gap-3 sm:grid-cols-2">
        <Field
          label="Opening balance (Rs)"
          htmlFor="openingBalance"
          hint="Negative if you already owe the broker."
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

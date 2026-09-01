"use client";

import { savePartyAction } from "@/app/actions/accounts";
import { ActionForm } from "@/components/action-form";
import { Field, Input, Select, Textarea } from "@/components/ui";
import { paisaToRupees } from "@/lib/money";
import { toDateInput } from "@/lib/form";

export type PartyFormValues = {
  id?: string;
  name: string;
  address: string;
  phone: string;
  notes: string;
  openingBalancePaisa: number;
  openingBalanceDate: Date;
  activeOverride: boolean | null;
};

export function PartyForm({ value }: { value?: PartyFormValues }) {
  const isEdit = Boolean(value?.id);
  const override =
    value?.activeOverride === true
      ? "active"
      : value?.activeOverride === false
        ? "inactive"
        : "auto";

  return (
    <ActionForm
      action={savePartyAction}
      submitLabel={isEdit ? "Save changes" : "Add party"}
    >
      {value?.id ? <input type="hidden" name="id" value={value.id} /> : null}

      <Field label="Party name" htmlFor="name">
        <Input
          id="name"
          name="name"
          defaultValue={value?.name ?? ""}
          required
          autoFocus
        />
      </Field>

      <Field
        label="Address"
        htmlFor="address"
        hint="Printed on the Pakki Parchi."
      >
        <Textarea id="address" name="address" defaultValue={value?.address ?? ""} />
      </Field>

      <div className="grid gap-3 sm:grid-cols-2">
        <Field label="Phone" htmlFor="phone">
          <Input id="phone" name="phone" defaultValue={value?.phone ?? ""} />
        </Field>

        <Field
          label="Shown as"
          htmlFor="activeOverride"
          hint="Automatic uses open deals and balance."
        >
          <Select id="activeOverride" name="activeOverride" defaultValue={override}>
            <option value="auto">Automatic</option>
            <option value="active">Always active</option>
            <option value="inactive">Always inactive</option>
          </Select>
        </Field>
      </div>

      <div className="grid gap-3 sm:grid-cols-2">
        <Field
          label="Opening balance (Rs)"
          htmlFor="openingBalance"
          hint="Positive if the party already owes you."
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

"use client";

import { useState } from "react";
import { saveCashbookAction } from "@/app/actions/cashbook";
import { ActionForm } from "@/components/action-form";
import { Field, Input, Select, Textarea } from "@/components/ui";
import { paisaToRupees } from "@/lib/money";
import { toDateInput } from "@/lib/form";
import {
  CASHBOOK_CATEGORY_META,
  categoriesFor,
  type CashbookCategory,
  type CashbookType,
} from "@/lib/enums";

export type CounterpartyOption = {
  /** Encoded as "PARTY:<id>" so one select can cover all three account types. */
  value: string;
  label: string;
  group: string;
};

export type ParchiOption = {
  id: string;
  label: string;
  partyName: string;
  outstandingPaisa: number;
};

export type CashbookFormValues = {
  id?: string;
  date: Date;
  type: string;
  category: string;
  amountPaisa: number;
  narration: string;
  counterparty: string;
  pakkiParchiId: string | null;
};

export function CashbookForm({
  counterparties,
  parchis,
  value,
}: {
  counterparties: CounterpartyOption[];
  parchis: ParchiOption[];
  value?: CashbookFormValues;
}) {
  const [type, setType] = useState<CashbookType>(
    (value?.type as CashbookType) ?? "RECEIPT",
  );
  const [category, setCategory] = useState<CashbookCategory>(
    (value?.category as CashbookCategory) ?? "OTHER_RECEIPT",
  );

  const available = categoriesFor(type);
  // Switching receipt/payment invalidates the current category, so fall back to
  // the first one valid for the new type.
  const activeCategory = available.includes(category) ? category : available[0];
  const againstParchi = activeCategory === "PAKKI_PARCHI";
  const groups = ["Parties", "Weavings", "Brokers"];

  return (
    <ActionForm
      action={saveCashbookAction}
      submitLabel={value?.id ? "Save entry" : "Add entry"}
      onDoneMessage="Entry saved."
    >
      {value?.id ? <input type="hidden" name="id" value={value.id} /> : null}

      <div className="grid gap-3 sm:grid-cols-2">
        <Field label="Date" htmlFor="cb-date">
          <Input
            id="cb-date"
            name="date"
            type="date"
            defaultValue={toDateInput(value?.date ?? new Date())}
          />
        </Field>

        <Field label="Type" htmlFor="cb-type">
          <Select
            id="cb-type"
            name="type"
            value={type}
            onChange={(event) => setType(event.target.value as CashbookType)}
          >
            <option value="RECEIPT">Receipt — money in</option>
            <option value="PAYMENT">Payment — money out</option>
          </Select>
        </Field>
      </div>

      <Field
        label="Category"
        htmlFor="cb-category"
        hint={CASHBOOK_CATEGORY_META[activeCategory].hint}
      >
        <Select
          id="cb-category"
          name="category"
          value={activeCategory}
          onChange={(event) =>
            setCategory(event.target.value as CashbookCategory)
          }
        >
          {available.map((option) => (
            <option key={option} value={option}>
              {CASHBOOK_CATEGORY_META[option].label}
            </option>
          ))}
        </Select>
      </Field>

      {againstParchi ? (
        <Field
          label="Pakki Parchi"
          htmlFor="cb-parchi"
          hint="The bill decides the party, so the receipt always posts to the right ledger."
        >
          <Select
            id="cb-parchi"
            name="pakkiParchiId"
            defaultValue={value?.pakkiParchiId ?? ""}
            required
          >
            <option value="">Select bill…</option>
            {parchis.map((parchi) => (
              <option key={parchi.id} value={parchi.id}>
                {parchi.label} — {parchi.partyName}
              </option>
            ))}
          </Select>
        </Field>
      ) : null}

      <Field label="Amount (Rs)" htmlFor="cb-amount">
        <Input
          id="cb-amount"
          name="amount"
          inputMode="decimal"
          defaultValue={value ? String(paisaToRupees(value.amountPaisa)) : ""}
          required
        />
      </Field>

      {againstParchi ? null : (
        <Field
          label="Account"
          htmlFor="cb-counterparty"
          hint="Selecting an account posts this entry to that ledger automatically. Leave blank for a pure cash movement such as an expense."
        >
          <Select
            id="cb-counterparty"
            name="counterparty"
            defaultValue={value?.counterparty ?? ""}
          >
            <option value="">No account — cash only</option>
            {groups.map((group) => {
              const items = counterparties.filter((c) => c.group === group);
              if (items.length === 0) return null;
              return (
                <optgroup key={group} label={group}>
                  {items.map((item) => (
                    <option key={item.value} value={item.value}>
                      {item.label}
                    </option>
                  ))}
                </optgroup>
              );
            })}
          </Select>
        </Field>
      )}

      <Field label="Narration" htmlFor="cb-narration">
        <Textarea
          id="cb-narration"
          name="narration"
          defaultValue={value?.narration ?? ""}
          placeholder="What was this for?"
        />
      </Field>
    </ActionForm>
  );
}

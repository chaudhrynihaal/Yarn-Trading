"use client";

import { createContext, useActionState, useContext, useState, type ReactNode } from "react";
import { saveYarnPurchaseAction } from "@/app/actions/yarn-purchases";
import { IDLE, type ActionState } from "@/lib/form";
import { formatMoney } from "@/lib/money";
import { YARN_TYPES, YARN_TYPE_LABELS, type YarnType } from "@/lib/enums";
import { Td, Tr } from "@/components/ui";

export type SupplierOption = { id: string; name: string };

/**
 * The always-present entry row at the top of a quality's yarn purchase log.
 *
 * Same table-row-as-form technique as cashbook-row-form.tsx: a <form> cannot
 * legally wrap a <tr>, so the actual <form> is rendered as a sibling of the
 * table by the Provider, and each input points at it via the HTML `form`
 * attribute. Fields are controlled so a validation error leaves what was
 * typed in place instead of React's built-in reset-on-settle clearing it.
 */

const FORM_ID = "yarn-purchase-quick-entry";

type FieldValues = {
  date: string;
  yarnType: YarnType;
  bags: string;
  ratePaisaPerBag: string;
  supplierId: string;
  doNo: string;
};

function emptyFields(): FieldValues {
  return {
    date: toToday(),
    yarnType: "TANA",
    bags: "",
    ratePaisaPerBag: "",
    supplierId: "",
    doNo: "",
  };
}

const RowFormContext = createContext<{
  pending: boolean;
  error?: string;
  fieldErrors: Record<string, string>;
  fields: FieldValues;
  setField: <K extends keyof FieldValues>(key: K, value: FieldValues[K]) => void;
} | null>(null);

export function YarnPurchaseEntryFormProvider({ children }: { children: ReactNode }) {
  const [fields, setFields] = useState<FieldValues>(emptyFields);

  async function actionAndClear(
    prevState: ActionState,
    formData: FormData,
  ): Promise<ActionState> {
    const result = await saveYarnPurchaseAction(prevState, formData);
    if (result.ok) setFields(emptyFields());
    return result;
  }

  const [state, formAction, pending] = useActionState(actionAndClear, IDLE);

  const setField = <K extends keyof FieldValues>(key: K, value: FieldValues[K]) =>
    setFields((prev) => ({ ...prev, [key]: value }));

  return (
    <RowFormContext.Provider
      value={{ pending, error: state.error, fieldErrors: state.fieldErrors ?? {}, fields, setField }}
    >
      <form id={FORM_ID} action={formAction} />
      {children}
    </RowFormContext.Provider>
  );
}

const FIELD =
  "w-full min-w-0 border-0 bg-transparent p-0 text-sm text-ink " +
  "placeholder:text-ink-faint focus:outline-none focus:ring-0";

/** The row itself. Must be rendered inside a table body, inside the provider above. */
export function YarnPurchaseRowForm({
  qualityId,
  suppliers,
  columnCount,
}: {
  qualityId: string;
  suppliers: SupplierOption[];
  columnCount: number;
}) {
  const ctx = useContext(RowFormContext);
  if (!ctx) {
    throw new Error("YarnPurchaseRowForm must be rendered inside YarnPurchaseEntryFormProvider.");
  }
  const { pending, error, fieldErrors, fields, setField } = ctx;

  const bags = toNumber(fields.bags);
  const ratePaisaPerBag = Math.round(toNumber(fields.ratePaisaPerBag) * 100);

  return (
    <>
      <Tr className="bg-accent-soft/40">
        <Td>
          <input type="hidden" form={FORM_ID} name="qualityId" value={qualityId} />
          <input
            form={FORM_ID}
            name="date"
            type="date"
            value={fields.date}
            onChange={(e) => setField("date", e.target.value)}
            required
            className={FIELD + " tnum font-mono"}
          />
        </Td>

        <Td>
          <select
            form={FORM_ID}
            name="yarnType"
            value={fields.yarnType}
            onChange={(e) => setField("yarnType", e.target.value as YarnType)}
            className={FIELD}
          >
            {YARN_TYPES.map((t) => (
              <option key={t} value={t}>
                {YARN_TYPE_LABELS[t]}
              </option>
            ))}
          </select>
        </Td>

        <Td numeric>
          <input
            form={FORM_ID}
            name="bags"
            inputMode="decimal"
            placeholder="Bags"
            value={fields.bags}
            onChange={(e) => setField("bags", e.target.value)}
            className={FIELD + " text-right tnum font-mono placeholder:text-left"}
          />
        </Td>

        <Td numeric>
          <input
            form={FORM_ID}
            name="ratePaisaPerBag"
            inputMode="decimal"
            placeholder="Rate/bag"
            value={fields.ratePaisaPerBag}
            onChange={(e) => setField("ratePaisaPerBag", e.target.value)}
            className={FIELD + " text-right tnum font-mono placeholder:text-left"}
          />
        </Td>

        <Td>
          <select
            form={FORM_ID}
            name="supplierId"
            value={fields.supplierId}
            onChange={(e) => setField("supplierId", e.target.value)}
            className={FIELD}
          >
            <option value="">Cash (no supplier)</option>
            {suppliers.map((s) => (
              <option key={s.id} value={s.id}>
                {s.name}
              </option>
            ))}
          </select>
        </Td>

        <Td>
          <input
            form={FORM_ID}
            name="doNo"
            placeholder="Do#"
            value={fields.doNo}
            onChange={(e) => setField("doNo", e.target.value)}
            className={FIELD}
          />
        </Td>

        <Td numeric className="text-ink-faint">
          {bags > 0 && ratePaisaPerBag > 0 ? formatMoney(bags * ratePaisaPerBag) : "—"}
        </Td>

        <Td className="no-print">
          <button
            form={FORM_ID}
            type="submit"
            disabled={pending}
            className="rounded-md bg-accent px-2.5 py-1 text-xs font-medium
                       text-accent-ink hover:bg-accent-hover disabled:opacity-50"
          >
            {pending ? "Adding…" : "Add"}
          </button>
        </Td>
      </Tr>

      {error ? (
        <tr>
          <td colSpan={columnCount} className="border-b border-edge px-3 py-1.5">
            <p role="alert" className="text-xs text-negative">
              {Object.values(fieldErrors)[0] ?? error}
            </p>
          </td>
        </tr>
      ) : null}
    </>
  );
}

function toToday(): string {
  const now = new Date();
  const year = now.getFullYear();
  const month = String(now.getMonth() + 1).padStart(2, "0");
  const day = String(now.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

function toNumber(value: string): number {
  const n = Number(value.replace(/,/g, ""));
  return Number.isFinite(n) ? n : 0;
}

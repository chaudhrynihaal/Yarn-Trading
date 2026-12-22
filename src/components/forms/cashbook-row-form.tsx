"use client";

import { createContext, useActionState, useContext, useState, type ReactNode } from "react";
import { saveCashbookAction } from "@/app/actions/cashbook";
import { IDLE, type ActionState } from "@/lib/form";
import { CASHBOOK_STATUSES, CASHBOOK_STATUS_LABELS, type CashbookStatus } from "@/lib/enums";
import { paisaToRupees } from "@/lib/money";
import { Td, Tr } from "@/components/ui";
import { AccountCombobox } from "./account-combobox";

export type AccountOption = {
  /** "PARTY:<id>" | "WEAVING:<id>" | "SUPPLIER:<id>" | "PARCHI:<id>" — one selector for all. */
  value: string;
  label: string;
  group: string;
};

/** A previously-saved row, as handed to `startEdit` to load it back into the form. */
export type EditableEntry = {
  id: string;
  date: Date;
  account: string;
  accountLabel: string;
  type: "RECEIPT" | "PAYMENT";
  amountPaisa: number;
  narration: string;
  dueDate: Date | null;
  status: string | null;
};

/**
 * The always-present entry row at the top of the cashbook table.
 *
 * Deliberately laid out as the row itself — Date, Name, In, Out, Notes,
 * then a blank Balance cell — rather than a separate form alongside the table,
 * so adding an entry means filling in a row the way the printed rows read.
 * The same row is reused to EDIT an existing entry: clicking "Edit" on a row
 * elsewhere in the table calls `startEdit`, which loads that row's values in
 * here and switches the submit button to "Save changes".
 *
 * A <form> element cannot legally contain a <tr> — a browser parsing that HTML
 * moves ("foster-parents") the form out from under the table, which would
 * desync from what React rendered and trip a hydration mismatch. The row's
 * inputs instead point at a <form> rendered as a plain sibling of the table
 * (by `<CashbookEntryFormProvider>`, below) via the HTML `form` attribute,
 * which associates a control with a form anywhere in the document regardless
 * of where it sits in the tree.
 *
 * The fields are CONTROLLED (value + onChange), not defaultValue/uncontrolled.
 * That is not just a style choice: React's own `<form action={fn}>` resets
 * every associated field once the action settles — success OR failure — which
 * is exactly wrong here, since a validation error should leave what the user
 * typed in place so they can fix it rather than retype the whole row. A
 * controlled input's DOM value is re-asserted from React state on every
 * render, which is what actually overrides that built-in reset; an
 * uncontrolled field has nothing to re-assert it with; `resetKey` remounts,
 * `form.reset()`, and similar have all been tried here and lose that race, no
 * more reliably than the browser's page-reload analogue they are meant to
 * survive. The state that shared context needs, therefore, is done here.
 */

const FORM_ID = "cashbook-quick-entry";

type FieldValues = {
  id: string;
  date: string;
  /** The value that will be submitted for "account" — see AccountCombobox. */
  account: string;
  /** What the account box displays/has typed — kept separate from `account`
      since a label ("Karachi Textile Traders") and the value that must be
      submitted ("PARTY:cmxyz") are never the same string. */
  accountQuery: string;
  amountIn: string;
  amountOut: string;
  narration: string;
  dueDate: string;
  status: string;
};

function emptyFields(): FieldValues {
  return {
    id: "",
    date: toToday(),
    account: "",
    accountQuery: "",
    amountIn: "",
    amountOut: "",
    narration: "",
    dueDate: "",
    status: "",
  };
}

const RowFormContext = createContext<{
  pending: boolean;
  error?: string;
  fieldErrors: Record<string, string>;
  fields: FieldValues;
  setField: <K extends keyof FieldValues>(key: K, value: FieldValues[K]) => void;
  isEditing: boolean;
  startEdit: (entry: EditableEntry) => void;
  cancelEdit: () => void;
} | null>(null);

/**
 * Wrap the card that holds the entries table in this. Renders the actual
 * <form> tag as a sibling of whatever is passed as `children` — never nested
 * inside the table — and owns the row's field values.
 */
export function CashbookEntryFormProvider({ children }: { children: ReactNode }) {
  const [fields, setFields] = useState<FieldValues>(emptyFields);

  // Clearing the fields here, in the action itself, only on a genuine
  // success — not in an effect watching the returned state (an extra
  // render-and-commit pass for no benefit) and not during render (which the
  // lint rules here correctly refuse for a ref/state read like this one).
  async function actionAndClear(
    prevState: ActionState,
    formData: FormData,
  ): Promise<ActionState> {
    const result = await saveCashbookAction(prevState, formData);
    if (result.ok) setFields(emptyFields());
    return result;
  }

  const [state, formAction, pending] = useActionState(actionAndClear, IDLE);

  const setField = <K extends keyof FieldValues>(key: K, value: FieldValues[K]) =>
    setFields((prev) => ({ ...prev, [key]: value }));

  const startEdit = (entry: EditableEntry) => {
    setFields({
      id: entry.id,
      date: toDateInputValue(entry.date),
      account: entry.account,
      accountQuery: entry.accountLabel,
      amountIn: entry.type === "RECEIPT" ? String(paisaToRupees(entry.amountPaisa)) : "",
      amountOut: entry.type === "PAYMENT" ? String(paisaToRupees(entry.amountPaisa)) : "",
      narration: entry.narration,
      dueDate: entry.dueDate ? toDateInputValue(entry.dueDate) : "",
      status: entry.status ?? "",
    });
    document.getElementById(FORM_ID)?.scrollIntoView({ behavior: "smooth", block: "center" });
  };

  const cancelEdit = () => setFields(emptyFields());

  return (
    <RowFormContext.Provider
      value={{
        pending,
        error: state.error,
        fieldErrors: state.fieldErrors ?? {},
        fields,
        setField,
        isEditing: fields.id !== "",
        startEdit,
        cancelEdit,
      }}
    >
      <form id={FORM_ID} action={formAction} />
      {children}
    </RowFormContext.Provider>
  );
}

/** Button rendered on an existing row, loading it back into the entry row above. */
export function EditEntryButton({ entry }: { entry: EditableEntry }) {
  const ctx = useContext(RowFormContext);
  if (!ctx) {
    throw new Error("EditEntryButton must be rendered inside CashbookEntryFormProvider.");
  }
  return (
    <button
      type="button"
      onClick={() => ctx.startEdit(entry)}
      className="text-xs font-medium text-accent hover:underline"
    >
      Edit
    </button>
  );
}

const FIELD =
  "w-full min-w-0 border-0 bg-transparent p-0 text-sm text-ink " +
  "placeholder:text-ink-faint focus:outline-none focus:ring-0";

/** The row itself. Must be rendered inside a table body, inside the provider above. */
export function CashbookRowForm({
  accounts,
  columnCount,
  showBalanceColumn,
}: {
  accounts: AccountOption[];
  columnCount: number;
  showBalanceColumn: boolean;
}) {
  const ctx = useContext(RowFormContext);
  if (!ctx) {
    throw new Error("CashbookRowForm must be rendered inside CashbookEntryFormProvider.");
  }
  const { pending, error, fieldErrors, fields, setField, isEditing, cancelEdit } = ctx;

  return (
    <>
      <Tr className={isEditing ? "bg-accent-soft" : "bg-accent-soft/40"}>
        <Td>
          <input type="hidden" form={FORM_ID} name="id" value={fields.id} />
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
          <AccountCombobox
            formId={FORM_ID}
            options={accounts}
            selection={fields.account}
            query={fields.accountQuery}
            onChange={({ selection, query }) => {
              setField("account", selection);
              setField("accountQuery", query);
            }}
          />
        </Td>

        <Td numeric>
          <input
            form={FORM_ID}
            name="amountIn"
            inputMode="decimal"
            placeholder="In"
            value={fields.amountIn}
            onChange={(e) => setField("amountIn", e.target.value)}
            className={FIELD + " text-right tnum font-mono placeholder:text-left"}
          />
        </Td>

        <Td numeric>
          <input
            form={FORM_ID}
            name="amountOut"
            inputMode="decimal"
            placeholder="Out"
            value={fields.amountOut}
            onChange={(e) => setField("amountOut", e.target.value)}
            className={FIELD + " text-right tnum font-mono placeholder:text-left"}
          />
        </Td>

        <Td>
          <input
            form={FORM_ID}
            name="narration"
            placeholder="Notes"
            value={fields.narration}
            onChange={(e) => setField("narration", e.target.value)}
            className={FIELD}
          />
        </Td>

        <Td>
          <input
            form={FORM_ID}
            name="dueDate"
            type="date"
            value={fields.dueDate}
            onChange={(e) => setField("dueDate", e.target.value)}
            className={FIELD + " tnum font-mono"}
          />
        </Td>

        <Td>
          <select
            form={FORM_ID}
            name="status"
            value={fields.status}
            onChange={(e) => setField("status", e.target.value)}
            className={FIELD}
          >
            <option value="">—</option>
            {CASHBOOK_STATUSES.map((s) => (
              <option key={s} value={s}>
                {CASHBOOK_STATUS_LABELS[s as CashbookStatus]}
              </option>
            ))}
          </select>
        </Td>

        {showBalanceColumn ? (
          <Td numeric className="text-ink-faint">
            —
          </Td>
        ) : null}

        <Td className="no-print">
          <div className="flex items-center gap-2">
            <button
              form={FORM_ID}
              type="submit"
              disabled={pending}
              className="rounded-md bg-accent px-2.5 py-1 text-xs font-medium
                         text-accent-ink hover:bg-accent-hover disabled:opacity-50"
            >
              {pending ? "Saving…" : isEditing ? "Save changes" : "Add"}
            </button>
            {isEditing ? (
              <button
                type="button"
                onClick={cancelEdit}
                className="text-xs text-ink-muted hover:text-ink"
              >
                Cancel
              </button>
            ) : null}
          </div>
        </Td>
      </Tr>

      {error ? (
        <tr>
          <td colSpan={columnCount} className="border-b border-edge px-3 py-1.5">
            {/* The specific reason, not just the summary — a one-line row form
                has no per-cell highlighting to point at, so the message has to
                carry the whole explanation on its own. */}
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
  return toDateInputValue(new Date());
}

function toDateInputValue(value: Date): string {
  const year = value.getFullYear();
  const month = String(value.getMonth() + 1).padStart(2, "0");
  const day = String(value.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

"use client";

import { issuePakkiParchiAction } from "@/app/actions/deals";
import { ActionForm } from "@/components/action-form";
import { Field, Input } from "@/components/ui";
import { formatMoney, paisaToRupees } from "@/lib/money";
import { toDateInput } from "@/lib/form";

/**
 * Stage 3: the party has paid in full, so the final bill is issued and the deal
 * closes. The outstanding figure is prefilled as the closing payment, since
 * that is the normal case — the last instalment arrives and the bill is cut the
 * same day.
 */
export function PakkiParchiForm({
  dealId,
  outstandingPaisa,
  weavingName,
  weavingDuePaisa,
}: {
  dealId: string;
  outstandingPaisa: number;
  weavingName: string;
  weavingDuePaisa: number;
}) {
  return (
    <ActionForm
      action={issuePakkiParchiAction}
      submitLabel="Issue Pakki Parchi"
      onDoneMessage="Pakki Parchi issued."
    >
      <input type="hidden" name="id" value={dealId} />

      <div className="grid gap-3 sm:grid-cols-2">
        <Field label="Issue date" htmlFor="issueDate">
          <Input
            id="issueDate"
            name="issueDate"
            type="date"
            defaultValue={toDateInput(new Date())}
          />
        </Field>

        <Field
          label="Final payment received (Rs)"
          htmlFor="finalPayment"
          hint={
            outstandingPaisa > 0
              ? `${formatMoney(outstandingPaisa)} still outstanding on this deal.`
              : "Nothing outstanding — leave blank."
          }
        >
          <Input
            id="finalPayment"
            name="finalPayment"
            inputMode="decimal"
            defaultValue={
              outstandingPaisa > 0 ? String(paisaToRupees(outstandingPaisa)) : ""
            }
          />
        </Field>
      </div>

      <p className="rounded-md border border-edge bg-panel-raised px-3 py-2 text-xs text-ink-muted">
        Issuing the bill credits{" "}
        <span className="font-medium text-ink">{weavingName}</span> with{" "}
        <span className="tnum font-mono font-medium text-ink">
          {formatMoney(weavingDuePaisa)}
        </span>{" "}
        for the fabric supplied, and closes the deal.
      </p>
    </ActionForm>
  );
}

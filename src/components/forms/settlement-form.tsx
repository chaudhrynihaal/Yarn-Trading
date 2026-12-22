"use client";

import { useState } from "react";
import { settleDealAction } from "@/app/actions/deals";
import { ActionForm } from "@/components/action-form";
import { Field, Input } from "@/components/ui";
import { formatMoney } from "@/lib/money";
import { toDateInput } from "@/lib/form";
import { computeSettlement } from "@/lib/rates";

/**
 * Stage 2 of a deal, around day 15: rejection figures come in, and
 * commission/checkry are computed as plain expense figures for the record.
 *
 * The figures are computed live here using the same `computeSettlement` the
 * server uses, so what the user sees before saving is exactly what gets saved.
 */
export function SettlementForm({
  dealId,
  dispatchMeters,
  ratePaisa,
  outstandingPaisa,
  commissionPercent,
  checkryPaisaPerMeterX1000,
  value,
}: {
  dealId: string;
  dispatchMeters: number;
  ratePaisa: number;
  outstandingPaisa: number;
  commissionPercent: number;
  checkryPaisaPerMeterX1000: number;
  value?: {
    rejectionMeters: number;
    settledAt: Date | null;
  };
}) {
  const [rejection, setRejection] = useState(
    value?.rejectionMeters ? String(value.rejectionMeters) : "",
  );

  const rejectionMeters = toNumber(rejection);
  const tooMuch = rejectionMeters > dispatchMeters;

  const result = computeSettlement({
    dispatchMeters,
    rejectionMeters: Math.min(rejectionMeters, dispatchMeters),
    ratePaisaPerMeter: ratePaisa,
    commissionPercent,
    checkryPaisaPerMeterX1000,
  });

  return (
    <ActionForm
      action={settleDealAction}
      submitLabel={value?.settledAt ? "Update settlement" : "Record settlement"}
      onDoneMessage="Settlement recorded."
    >
      <input type="hidden" name="id" value={dealId} />

      <div className="grid gap-3 sm:grid-cols-2">
        <Field label="Settlement date" htmlFor="settledAt">
          <Input
            id="settledAt"
            name="settledAt"
            type="date"
            defaultValue={toDateInput(value?.settledAt ?? new Date())}
          />
        </Field>

        <Field
          label="Rejection meters"
          htmlFor="rejectionMeters"
          error={
            tooMuch
              ? `Cannot exceed the ${dispatchMeters} m dispatched.`
              : undefined
          }
          hint="Returned to the weaving's stock."
        >
          <Input
            id="rejectionMeters"
            name="rejectionMeters"
            inputMode="decimal"
            value={rejection}
            onChange={(e) => setRejection(e.target.value)}
            placeholder="0"
          />
        </Field>
      </div>

      <dl className="rounded-md border border-edge bg-panel-raised px-3 py-2 text-xs">
        <Row label="Net meters" value={`${result.netMeters} m`} />
        <Row label="Net value" value={formatMoney(result.netValuePaisa)} />
        {result.rejectionValuePaisa > 0 ? (
          <Row
            label="Credited back for rejection"
            value={formatMoney(result.rejectionValuePaisa)}
          />
        ) : null}
        <Row
          label={`Commission (${commissionPercent}% of net value)`}
          value={formatMoney(result.commissionPaisa)}
        />
        <Row
          label={`Checkry (Rs ${checkryPaisaPerMeterX1000 / 100000}/m on ${dispatchMeters} m)`}
          value={formatMoney(result.checkryPaisa)}
        />
        <div className="mt-1 flex justify-between border-t border-edge pt-1 font-medium">
          <dt className="text-ink">Total charges (for the record)</dt>
          <dd className="tnum font-mono text-ink">
            {formatMoney(result.totalChargesPaisa)}
          </dd>
        </div>
      </dl>

      <Field
        label="Payment received now (Rs)"
        htmlFor="payment"
        hint={`Outstanding on this deal before rejection credit: ${formatMoney(outstandingPaisa)}`}
      >
        <Input id="payment" name="payment" inputMode="decimal" placeholder="0" />
      </Field>
    </ActionForm>
  );
}

function Row({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex justify-between gap-3 py-0.5">
      <dt className="text-ink-muted">{label}</dt>
      <dd className="tnum font-mono text-ink">{value}</dd>
    </div>
  );
}

function toNumber(value: string): number {
  const n = Number(value.replace(/,/g, ""));
  return Number.isFinite(n) ? n : 0;
}

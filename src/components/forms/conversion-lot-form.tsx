"use client";

import { useState } from "react";
import { saveConversionLotAction } from "@/app/actions/conversion-lots";
import { ActionForm } from "@/components/action-form";
import { Field, Input } from "@/components/ui";
import { formatMoney } from "@/lib/money";
import { toDateInput } from "@/lib/form";
import { computeConversionLot } from "@/lib/conversion";

/**
 * One conversion lot settlement — a dispatch-to-weaver/receive-back cycle.
 *
 * Figures are computed live here using the same `computeConversionLot` the
 * server uses, so what's shown before saving is exactly what gets saved.
 * Rate is what the WEAVER is paid (an expense), not a party sale price — see
 * src/lib/conversion.ts.
 */
export function ConversionLotForm({
  qualityId,
  commissionPercent,
  checkryPaisaPerMeterX1000,
  overheadPaisaPerMeter,
  value,
}: {
  qualityId: string;
  commissionPercent: number;
  checkryPaisaPerMeterX1000: number;
  overheadPaisaPerMeter: number;
  value?: {
    id: string;
    billNo: string;
    date: Date;
    receiveMeters: number;
    rejectionMeters: number;
    lkMeters: number;
    ratePaisaPerMeter: number;
    notes: string;
  };
}) {
  const isEdit = Boolean(value?.id);
  const [receive, setReceive] = useState(value ? String(value.receiveMeters) : "");
  const [rejection, setRejection] = useState(value ? String(value.rejectionMeters) : "");
  const [lk, setLk] = useState(value ? String(value.lkMeters) : "");
  const [rate, setRate] = useState(value ? String(value.ratePaisaPerMeter / 100) : "");

  const receiveMeters = toNumber(receive);
  const rejectionMeters = toNumber(rejection);
  const lkMeters = toNumber(lk);
  const ratePaisaPerMeter = Math.round(toNumber(rate) * 100);
  const tooMuch = rejectionMeters + lkMeters > receiveMeters;

  const result = computeConversionLot({
    receiveMeters,
    rejectionMeters: tooMuch ? 0 : rejectionMeters,
    lkMeters: tooMuch ? 0 : lkMeters,
    ratePaisaPerMeter,
    commissionPercent,
    checkryPaisaPerMeterX1000,
    overheadPaisaPerMeter,
  });

  return (
    <ActionForm
      action={saveConversionLotAction}
      submitLabel={isEdit ? "Save changes" : "Add lot"}
      onDoneMessage={isEdit ? "Lot updated." : "Lot added."}
    >
      {value?.id ? <input type="hidden" name="id" value={value.id} /> : null}
      <input type="hidden" name="qualityId" value={qualityId} />

      <div className="grid gap-3 sm:grid-cols-2">
        <Field label="Date" htmlFor="date">
          <Input
            id="date"
            name="date"
            type="date"
            defaultValue={toDateInput(value?.date ?? new Date())}
          />
        </Field>
        <Field label="Bill # (B/#)" htmlFor="billNo">
          <Input id="billNo" name="billNo" defaultValue={value?.billNo ?? ""} />
        </Field>
      </div>

      <div className="grid gap-3 sm:grid-cols-3">
        <Field label="Receive meters" htmlFor="receiveMeters">
          <Input
            id="receiveMeters"
            name="receiveMeters"
            inputMode="decimal"
            value={receive}
            onChange={(e) => setReceive(e.target.value)}
            placeholder="0"
          />
        </Field>
        <Field label="Rejection meters" htmlFor="rejectionMeters">
          <Input
            id="rejectionMeters"
            name="rejectionMeters"
            inputMode="decimal"
            value={rejection}
            onChange={(e) => setRejection(e.target.value)}
            placeholder="0"
          />
        </Field>
        <Field
          label="L/K meters"
          htmlFor="lkMeters"
          hint="Label kept as given — meaning not otherwise specified."
        >
          <Input
            id="lkMeters"
            name="lkMeters"
            inputMode="decimal"
            value={lk}
            onChange={(e) => setLk(e.target.value)}
            placeholder="0"
          />
        </Field>
      </div>

      {tooMuch ? (
        <p role="alert" className="text-xs text-negative">
          Rejection + L/K cannot exceed receive meters.
        </p>
      ) : null}

      <Field
        label="Rate paid to weaver (Rs/m)"
        htmlFor="ratePaisaPerMeter"
        hint="Job-work expense — not a sale price to a party."
      >
        <Input
          id="ratePaisaPerMeter"
          name="ratePaisaPerMeter"
          inputMode="decimal"
          value={rate}
          onChange={(e) => setRate(e.target.value)}
          placeholder="0"
        />
      </Field>

      <dl className="rounded-md border border-edge bg-panel-raised px-3 py-2 text-xs">
        <Row label="Net meters" value={`${result.netMeters} m`} />
        <Row label="Amount (rate × net)" value={formatMoney(result.amountPaisa)} />
        <Row
          label={`Commission (${commissionPercent}%)`}
          value={`- ${formatMoney(result.commissionPaisa)}`}
        />
        <Row
          label={`Checkry (Rs ${checkryPaisaPerMeterX1000 / 100000}/m on ${receiveMeters} m)`}
          value={`- ${formatMoney(result.checkryPaisa)}`}
        />
        <div className="mt-1 flex justify-between border-t border-edge pt-1 font-medium">
          <dt className="text-ink">Final amount owed to weaver</dt>
          <dd className="tnum font-mono text-ink">{formatMoney(result.finalAmountPaisa)}</dd>
        </div>
        {result.overheadPaisa > 0 ? (
          <Row
            label="+ Overhead reimbursement"
            value={formatMoney(result.overheadPaisa)}
          />
        ) : null}
      </dl>

      <Field label="Notes" htmlFor="notes">
        <Input id="notes" name="notes" defaultValue={value?.notes ?? ""} />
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

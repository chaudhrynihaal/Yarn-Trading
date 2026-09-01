"use client";

import { useState } from "react";
import { saveLotAction } from "@/app/actions/weavings";
import { ActionForm } from "@/components/action-form";
import { Field, Input, Textarea } from "@/components/ui";
import { toDateInput } from "@/lib/form";
import { READY_METERS_IS_AUTOMATIC } from "@/lib/production";

export type LotFormValues = {
  id?: string;
  date: Date;
  warpBags: number;
  warpWeight: number;
  weftBags: number;
  weftWeight: number;
  readyMeters: number;
  notes: string;
};

/**
 * Production entry for one lot.
 *
 * Warp and weft are each bags x weight. The two figures are shown live as they
 * are typed so a slip in the numbers is obvious before saving.
 *
 * Ready Meters is entered by hand for now — the rule that combines warp and
 * weft into finished fabric length has not been supplied yet. When it is, set
 * READY_METERS_IS_AUTOMATIC in src/lib/production.ts and this field switches
 * itself to a read-only computed value.
 */
export function LotForm({
  weavingId,
  value,
}: {
  weavingId: string;
  value?: LotFormValues;
}) {
  const [warpBags, setWarpBags] = useState(num(value?.warpBags));
  const [warpWeight, setWarpWeight] = useState(num(value?.warpWeight));
  const [weftBags, setWeftBags] = useState(num(value?.weftBags));
  const [weftWeight, setWeftWeight] = useState(num(value?.weftWeight));

  const warpMeters = round3(toNumber(warpBags) * toNumber(warpWeight));
  const weftMeters = round3(toNumber(weftBags) * toNumber(weftWeight));

  return (
    <ActionForm
      action={saveLotAction}
      submitLabel={value?.id ? "Save lot" : "Add lot"}
      onDoneMessage="Lot saved."
    >
      <input type="hidden" name="weavingId" value={weavingId} />
      {value?.id ? <input type="hidden" name="id" value={value.id} /> : null}

      <Field label="Date" htmlFor="lot-date" className="max-w-48">
        <Input
          id="lot-date"
          name="date"
          type="date"
          defaultValue={toDateInput(value?.date ?? new Date())}
        />
      </Field>

      <div className="grid gap-3 sm:grid-cols-2">
        <fieldset className="rounded-md border border-edge p-3">
          <legend className="px-1 text-xs font-semibold uppercase tracking-wide text-ink-muted">
            Warp
          </legend>
          <div className="grid grid-cols-2 gap-2">
            <Field label="Bags" htmlFor="warpBags">
              <Input
                id="warpBags"
                name="warpBags"
                inputMode="decimal"
                value={warpBags}
                onChange={(e) => setWarpBags(e.target.value)}
              />
            </Field>
            <Field label="Weight" htmlFor="warpWeight">
              <Input
                id="warpWeight"
                name="warpWeight"
                inputMode="decimal"
                value={warpWeight}
                onChange={(e) => setWarpWeight(e.target.value)}
              />
            </Field>
          </div>
          <p className="mt-2 text-xs text-ink-muted">
            Warp meters:{" "}
            <span className="tnum font-mono text-ink">{warpMeters}</span>
          </p>
        </fieldset>

        <fieldset className="rounded-md border border-edge p-3">
          <legend className="px-1 text-xs font-semibold uppercase tracking-wide text-ink-muted">
            Weft
          </legend>
          <div className="grid grid-cols-2 gap-2">
            <Field label="Bags" htmlFor="weftBags">
              <Input
                id="weftBags"
                name="weftBags"
                inputMode="decimal"
                value={weftBags}
                onChange={(e) => setWeftBags(e.target.value)}
              />
            </Field>
            <Field label="Weight" htmlFor="weftWeight">
              <Input
                id="weftWeight"
                name="weftWeight"
                inputMode="decimal"
                value={weftWeight}
                onChange={(e) => setWeftWeight(e.target.value)}
              />
            </Field>
          </div>
          <p className="mt-2 text-xs text-ink-muted">
            Weft meters:{" "}
            <span className="tnum font-mono text-ink">{weftMeters}</span>
          </p>
        </fieldset>
      </div>

      <Field
        label="Ready meters"
        htmlFor="readyMeters"
        className="max-w-48"
        hint={
          READY_METERS_IS_AUTOMATIC
            ? "Calculated from warp and weft."
            : "Finished fabric length. Entered by hand until the warp/weft formula is confirmed."
        }
      >
        <Input
          id="readyMeters"
          name="readyMeters"
          inputMode="decimal"
          defaultValue={value ? String(value.readyMeters) : ""}
          readOnly={READY_METERS_IS_AUTOMATIC}
          placeholder="0"
        />
      </Field>

      <Field label="Notes" htmlFor="lot-notes">
        <Textarea id="lot-notes" name="notes" defaultValue={value?.notes ?? ""} />
      </Field>
    </ActionForm>
  );
}

function num(value: number | undefined): string {
  return value === undefined || value === 0 ? "" : String(value);
}

function toNumber(value: string): number {
  const n = Number(value.replace(/,/g, ""));
  return Number.isFinite(n) ? n : 0;
}

function round3(n: number): number {
  return Math.round(n * 1000) / 1000;
}

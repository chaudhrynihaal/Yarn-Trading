"use client";

import { useMemo, useState } from "react";
import { saveDispatchAction } from "@/app/actions/deals";
import { NEW_ACCOUNT } from "@/lib/enums";
import { ActionForm } from "@/components/action-form";
import { Field, Input, Select, Textarea } from "@/components/ui";
import { formatMoney, paisaToRupees, rupeesToPaisa } from "@/lib/money";
import { toDateInput } from "@/lib/form";

export type LotOption = {
  id: string;
  lotNo: string;
  weavingId: string;
  weavingName: string;
  availableMeters: number;
};

export type PartyOption = { id: string; name: string };

export type DispatchFormValues = {
  id?: string;
  lotId: string;
  partyId: string;
  dispatchDate: Date;
  dispatchMeters: number;
  ratePaisa: number;
  notes: string;
};

/**
 * Stage 1 of a deal: goods leave a lot for a party.
 *
 * Lots are filtered by the selected weaving, and each option shows how many
 * meters remain, so an over-dispatch is obvious before submitting rather than
 * only being caught by the server check.
 */
export function DispatchForm({
  lots,
  parties,
  value,
  defaultWeavingId,
  defaultPartyId,
}: {
  lots: LotOption[];
  parties: PartyOption[];
  value?: DispatchFormValues;
  defaultWeavingId?: string;
  defaultPartyId?: string;
}) {
  const weavings = useMemo(() => {
    const seen = new Map<string, string>();
    for (const lot of lots) seen.set(lot.weavingId, lot.weavingName);
    return [...seen].map(([id, name]) => ({ id, name }));
  }, [lots]);

  const initialWeaving =
    lots.find((l) => l.id === value?.lotId)?.weavingId ??
    defaultWeavingId ??
    weavings[0]?.id ??
    "";

  const [weavingId, setWeavingId] = useState(initialWeaving);
  const [lotId, setLotId] = useState(value?.lotId ?? "");
  const [partyId, setPartyId] = useState(
    value?.partyId ?? defaultPartyId ?? "",
  );
  const [metersValue, setMetersValue] = useState(
    value ? String(value.dispatchMeters) : "",
  );
  const [rate, setRate] = useState(
    value ? String(paisaToRupees(value.ratePaisa)) : "",
  );

  const lotsForWeaving = lots.filter((l) => l.weavingId === weavingId);
  const selectedLot = lots.find((l) => l.id === lotId);
  const creatingParty = partyId === NEW_ACCOUNT;

  const meters = toNumber(metersValue);
  const valuePaisa = Math.round(meters * rupeesToPaisa(rate || "0"));
  const overDispatch =
    selectedLot !== undefined && meters > selectedLot.availableMeters;

  return (
    <ActionForm
      action={saveDispatchAction}
      submitLabel={value?.id ? "Save dispatch" : "Record dispatch"}
    >
      {value?.id ? <input type="hidden" name="id" value={value.id} /> : null}

      <div className="grid gap-3 sm:grid-cols-2">
        <Field label="Weaving" htmlFor="weavingId">
          <Select
            id="weavingId"
            value={weavingId}
            onChange={(e) => {
              setWeavingId(e.target.value);
              setLotId("");
            }}
          >
            <option value="">Select weaving…</option>
            {weavings.map((w) => (
              <option key={w.id} value={w.id}>
                {w.name}
              </option>
            ))}
          </Select>
        </Field>

        <Field
          label="Lot"
          htmlFor="lotId"
          hint={
            selectedLot
              ? `${selectedLot.availableMeters} m available in this lot.`
              : "Only lots with meters remaining are listed."
          }
        >
          <Select
            id="lotId"
            name="lotId"
            value={lotId}
            onChange={(e) => setLotId(e.target.value)}
            required
          >
            <option value="">Select lot…</option>
            {lotsForWeaving.map((lot) => (
              <option key={lot.id} value={lot.id}>
                {lot.lotNo} — {lot.availableMeters} m available
              </option>
            ))}
          </Select>
        </Field>
      </div>

      <div className="grid gap-3 sm:grid-cols-2">
        <Field label="Party" htmlFor="partyId">
          <Select
            id="partyId"
            name="partyId"
            value={partyId}
            onChange={(event) => setPartyId(event.target.value)}
            required
          >
            <option value="">Select party…</option>
            {parties.map((p) => (
              <option key={p.id} value={p.id}>
                {p.name}
              </option>
            ))}
            <option value={NEW_ACCOUNT}>+ Add a new party…</option>
          </Select>
        </Field>

        <Field label="Dispatch date" htmlFor="dispatchDate">
          <Input
            id="dispatchDate"
            name="dispatchDate"
            type="date"
            defaultValue={toDateInput(value?.dispatchDate ?? new Date())}
          />
        </Field>
      </div>

      {/* The new party is created together with the dispatch, in one
          transaction — nothing is saved if the dispatch fails validation. */}
      {creatingParty ? (
        <fieldset className="rounded-md border border-accent/50 bg-accent-soft/30 p-3">
          <legend className="px-1 text-xs font-semibold uppercase tracking-wide text-accent">
            New party
          </legend>

          <Field label="Party name" htmlFor="newPartyName">
            <Input
              id="newPartyName"
              name="newPartyName"
              required
              autoFocus
              placeholder="e.g. Karachi Textile Traders"
            />
          </Field>

          <Field
            label="Address"
            htmlFor="newPartyAddress"
            className="mt-3"
            hint="Printed on the Pakki Parchi. Can be filled in later."
          >
            <Input id="newPartyAddress" name="newPartyAddress" />
          </Field>

          <Field label="Phone" htmlFor="newPartyPhone" className="mt-3">
            <Input id="newPartyPhone" name="newPartyPhone" />
          </Field>
        </fieldset>
      ) : null}

      <div className="grid gap-3 sm:grid-cols-2">
        <Field
          label="Dispatch meters"
          htmlFor="dispatchMeters"
          error={
            overDispatch
              ? `Only ${selectedLot?.availableMeters} m available in this lot.`
              : undefined
          }
        >
          <Input
            id="dispatchMeters"
            name="dispatchMeters"
            inputMode="decimal"
            value={metersValue}
            onChange={(e) => setMetersValue(e.target.value)}
            required
          />
        </Field>

        <Field label="Rate per meter (Rs)" htmlFor="rate">
          <Input
            id="rate"
            name="rate"
            inputMode="decimal"
            value={rate}
            onChange={(e) => setRate(e.target.value)}
            required
          />
        </Field>
      </div>

      <div className="rounded-md border border-edge bg-panel-raised px-3 py-2">
        <p className="text-xs text-ink-muted">
          Dispatch value:{" "}
          <span className="tnum font-mono font-medium text-ink">
            {formatMoney(valuePaisa)}
          </span>
        </p>
        <p className="mt-0.5 text-[11px] text-ink-faint">
          The party is debited this full amount now. Rejections are credited back
          at settlement.
        </p>
      </div>

      <Field
        label="Amount received now (Rs)"
        htmlFor="advance"
        hint="The upfront part-payment, if any was taken at dispatch. Leave blank for none."
      >
        <Input id="advance" name="advance" inputMode="decimal" placeholder="0" />
      </Field>

      <Field label="Notes" htmlFor="notes">
        <Textarea id="notes" name="notes" defaultValue={value?.notes ?? ""} />
      </Field>
    </ActionForm>
  );
}

function toNumber(value: string): number {
  const n = Number(value.replace(/,/g, ""));
  return Number.isFinite(n) ? n : 0;
}

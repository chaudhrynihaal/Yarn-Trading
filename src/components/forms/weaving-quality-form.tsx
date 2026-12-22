"use client";

import { saveWeavingQualityAction } from "@/app/actions/weaving-qualities";
import { ActionForm } from "@/components/action-form";
import { Field, Input } from "@/components/ui";
import { paisaToRupees } from "@/lib/money";

/** checkryPaisaPerMeterX1000 -> rupees, for a form's defaultValue. */
function checkryX1000ToRupees(x1000: number): number {
  return x1000 / 100_000;
}

export type WeavingQualityFormValues = {
  id?: string;
  weavingId: string;
  name: string;
  tanaMetersPerBag: number;
  banaMetersPerBag: number;
  doraMetersPerBag: number;
  conversionCommissionPercent: number;
  checkryPaisaPerMeterX1000: number;
  overheadPaisaPerMeter: number;
};

/**
 * A fabric width/quality's yield and settlement constants — set up once,
 * rarely revisited. Yield is a directly-configured "meters per bag" number
 * rather than a derived formula — see src/lib/yarn.ts for why.
 */
export function WeavingQualityForm({ value }: { value?: WeavingQualityFormValues }) {
  const isEdit = Boolean(value?.id);

  return (
    <ActionForm
      action={saveWeavingQualityAction}
      submitLabel={isEdit ? "Save changes" : "Add quality"}
      onDoneMessage={isEdit ? "Quality updated." : "Quality added."}
    >
      {value?.id ? <input type="hidden" name="id" value={value.id} /> : null}
      <input type="hidden" name="weavingId" value={value?.weavingId ?? ""} />

      <Field label="Quality name" htmlFor="name" hint='e.g. "63 inch"'>
        <Input id="name" name="name" defaultValue={value?.name ?? ""} required autoFocus />
      </Field>

      <div className="grid gap-3 sm:grid-cols-3">
        <Field label="Tana m/bag" htmlFor="tanaMetersPerBag">
          <Input
            id="tanaMetersPerBag"
            name="tanaMetersPerBag"
            inputMode="decimal"
            defaultValue={value ? String(value.tanaMetersPerBag) : ""}
            placeholder="0"
          />
        </Field>
        <Field label="Bana m/bag" htmlFor="banaMetersPerBag">
          <Input
            id="banaMetersPerBag"
            name="banaMetersPerBag"
            inputMode="decimal"
            defaultValue={value ? String(value.banaMetersPerBag) : ""}
            placeholder="0"
          />
        </Field>
        <Field label="Dora m/bag" htmlFor="doraMetersPerBag">
          <Input
            id="doraMetersPerBag"
            name="doraMetersPerBag"
            inputMode="decimal"
            defaultValue={value ? String(value.doraMetersPerBag) : ""}
            placeholder="0"
          />
        </Field>
      </div>

      <div className="grid gap-3 sm:grid-cols-3">
        <Field label="Commission %" htmlFor="conversionCommissionPercent">
          <Input
            id="conversionCommissionPercent"
            name="conversionCommissionPercent"
            inputMode="decimal"
            defaultValue={value ? String(value.conversionCommissionPercent) : "1"}
          />
        </Field>
        <Field label="Checkry (Rs/m)" htmlFor="checkryPaisaPerMeter">
          <Input
            id="checkryPaisaPerMeter"
            name="checkryPaisaPerMeter"
            inputMode="decimal"
            defaultValue={
              value ? String(checkryX1000ToRupees(value.checkryPaisaPerMeterX1000)) : "0"
            }
          />
        </Field>
        <Field label="Overhead (Rs/m)" htmlFor="overheadPaisaPerMeter">
          <Input
            id="overheadPaisaPerMeter"
            name="overheadPaisaPerMeter"
            inputMode="decimal"
            defaultValue={value ? String(paisaToRupees(value.overheadPaisaPerMeter)) : "0"}
          />
        </Field>
      </div>
    </ActionForm>
  );
}

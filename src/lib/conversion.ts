import { meterValuePaisa } from "./money";

/**
 * Conversion lot settlement maths — what a weaving unit is owed for one
 * dispatch-to-weaver / receive-back job-work cycle.
 *
 * ─────────────────────────────────────────────────────────────────────────────
 * RATE HERE IS A WEAVER EXPENSE, NOT A SALE PRICE
 * Confirmed with the client: `ratePaisaPerMeter` in a conversion lot is what
 * the business pays the weaving unit for converting yarn into fabric — an
 * outgoing cost. It is unrelated to Deal.ratePaisa, which is what a PARTY is
 * charged when fabric is later sold. Do not confuse the two despite the
 * similar shape (rate x meters).
 * ─────────────────────────────────────────────────────────────────────────────
 */

/** Meters actually settled: received back, less rejection and L/K. */
export function conversionNetMeters(
  receiveMeters: number,
  rejectionMeters: number,
  lkMeters: number,
): number {
  return Math.max(0, receiveMeters - rejectionMeters - lkMeters);
}

/**
 * Commission deducted from what's owed to the weaver: a percentage of the
 * job-work amount (rate x net meters). Mirrors src/lib/rates.ts's
 * commissionPaisa() in shape, but this is a different rate on a different
 * side of the business — see WeavingQuality.conversionCommissionPercent.
 */
export function conversionCommissionPaisa(
  amountPaisa: number,
  commissionPercent: number,
): number {
  return Math.round((amountPaisa * commissionPercent) / 100);
}

/**
 * Checkry deducted from what's owed to the weaver: charged on RECEIVE meters
 * (gross), not net — mirrors how Deal checkry is charged on dispatch meters,
 * not net meters, because the checking work covers everything received.
 */
export function conversionCheckryPaisa(
  receiveMeters: number,
  paisaPerMeterX1000: number,
): number {
  return Math.round((receiveMeters * paisaPerMeterX1000) / 1000);
}

/** Overhead reimbursed to the weaver, on net meters. */
export function conversionOverheadPaisa(
  netMeters: number,
  overheadPaisaPerMeter: number,
): number {
  return Math.round(netMeters * overheadPaisaPerMeter);
}

/** Convenience: everything a conversion lot settlement needs, in one place. */
export function computeConversionLot(input: {
  receiveMeters: number;
  rejectionMeters: number;
  lkMeters: number;
  ratePaisaPerMeter: number;
  commissionPercent: number;
  checkryPaisaPerMeterX1000: number;
  overheadPaisaPerMeter: number;
}) {
  const net = conversionNetMeters(
    input.receiveMeters,
    input.rejectionMeters,
    input.lkMeters,
  );
  const amount = meterValuePaisa(net, input.ratePaisaPerMeter);
  const commission = conversionCommissionPaisa(amount, input.commissionPercent);
  const checkry = conversionCheckryPaisa(
    input.receiveMeters,
    input.checkryPaisaPerMeterX1000,
  );
  const overhead = conversionOverheadPaisa(net, input.overheadPaisaPerMeter);

  return {
    netMeters: net,
    amountPaisa: amount,
    commissionPaisa: commission,
    checkryPaisa: checkry,
    /** What's owed to the weaver for the job-work itself. */
    finalAmountPaisa: amount - commission - checkry,
    /** Separate overhead reimbursement, posted as its own ledger line. */
    overheadPaisa: overhead,
  };
}

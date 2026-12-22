import { meterValuePaisa } from "./money";

/**
 * Deal charge calculations — commission and checkry.
 *
 * Both are recorded at settlement time (around day 15) as plain business
 * expense figures against the deal. They are not paid to any tracked
 * counterparty and are not posted to any ledger — purely descriptive. The
 * rates in force are snapshotted onto the deal row, so changing the defaults
 * later never rewrites a deal that has already been settled.
 */

/** Default: 1% of the net meter value. */
export const DEFAULT_COMMISSION_PERCENT = 1.0;

/**
 * Checkry is Rs 0.015 per meter = 1.5 paisa per meter, which is not a whole
 * number of paisa. The rate is therefore carried in THOUSANDTHS of a paisa so
 * it stays an exact integer, and only the final total is rounded.
 *
 *   Rs 0.015/m  =  1.5 paisa/m  =  1500 thousandths of a paisa/m
 */
export const DEFAULT_CHECKRY_PAISA_PER_METER_X1000 = 1500;

/** Meters actually sold: what was dispatched, less what the party rejected. */
export function netMeters(dispatchMeters: number, rejectionMeters: number): number {
  return Math.max(0, dispatchMeters - rejectionMeters);
}

/**
 * Commission expense for the deal.
 *
 * ─────────────────────────────────────────────────────────────────────────────
 * ASSUMPTION TO CONFIRM WITH THE CLIENT
 * The rule was given as "1% of net meters". Taken literally that yields a
 * quantity of meters, not money, so it is implemented here as 1% of the VALUE
 * of the net meters (net meters x rate charged to the party). If the intended
 * rule is different — for example 1% of meters valued at a fixed commission
 * rate rather than the deal rate — this function is the only place to change.
 * ─────────────────────────────────────────────────────────────────────────────
 */
export function commissionPaisa(
  netMetersValue: number,
  ratePaisaPerMeter: number,
  commissionPercent: number,
): number {
  const grossValue = meterValuePaisa(netMetersValue, ratePaisaPerMeter);
  return Math.round((grossValue * commissionPercent) / 100);
}

/**
 * Checkry expense for the deal: charged on DISPATCH meters (not net meters),
 * because the checking work is done on everything that was sent.
 */
export function checkryPaisa(
  dispatchMeters: number,
  paisaPerMeterX1000: number,
): number {
  return Math.round((dispatchMeters * paisaPerMeterX1000) / 1000);
}

/** Convenience: everything a settlement needs, computed in one place. */
export function computeSettlement(input: {
  dispatchMeters: number;
  rejectionMeters: number;
  ratePaisaPerMeter: number;
  commissionPercent: number;
  checkryPaisaPerMeterX1000: number;
}) {
  const net = netMeters(input.dispatchMeters, input.rejectionMeters);
  const commission = commissionPaisa(
    net,
    input.ratePaisaPerMeter,
    input.commissionPercent,
  );
  const checkry = checkryPaisa(
    input.dispatchMeters,
    input.checkryPaisaPerMeterX1000,
  );

  return {
    netMeters: net,
    /** Value of the goods the party is billed for. */
    netValuePaisa: meterValuePaisa(net, input.ratePaisaPerMeter),
    /** Credit back to the party for goods they rejected. */
    rejectionValuePaisa: meterValuePaisa(
      input.rejectionMeters,
      input.ratePaisaPerMeter,
    ),
    commissionPaisa: commission,
    checkryPaisa: checkry,
    /** Total commission + checkry expense recorded against this deal. */
    totalChargesPaisa: commission + checkry,
  };
}

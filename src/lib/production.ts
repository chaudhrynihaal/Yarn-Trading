/**
 * Production maths for a Lot.
 *
 * Each lot records two independent sides of the loom setup:
 *   warp meters = warp bags x warp weight
 *   weft meters = weft bags x weft weight
 *
 * These two figures are different by nature and combine to make finished
 * fabric. The exact combining rule has NOT been supplied by the client yet.
 */

export function warpMeters(warpBags: number, warpWeight: number): number {
  return round3(warpBags * warpWeight);
}

export function weftMeters(weftBags: number, weftWeight: number): number {
  return round3(weftBags * weftWeight);
}

/**
 * ─────────────────────────────────────────────────────────────────────────────
 * FORMULA PENDING — THE ONE PLACE TO ADD IT
 *
 * Finished fabric length from the warp and weft figures. The client has not
 * given this rule yet, so until they do `readyMeters` is entered by hand on the
 * lot form and this function simply returns that manual value.
 *
 * When the rule arrives, implement it here and set `isAutomatic` to true. The
 * lot form will switch the Ready Meters field to read-only automatically and
 * every downstream calculation (stock, dispatch, P&L) picks it up with no other
 * change, because they all read Lot.readyMeters.
 * ─────────────────────────────────────────────────────────────────────────────
 */
export const READY_METERS_IS_AUTOMATIC = false;

export function computeReadyMeters(input: {
  warpMeters: number;
  weftMeters: number;
  manualReadyMeters: number;
}): number {
  if (!READY_METERS_IS_AUTOMATIC) {
    return round3(input.manualReadyMeters);
  }

  // TODO(client): replace with the real warp/weft -> fabric length rule.
  return round3(Math.min(input.warpMeters, input.weftMeters));
}

/**
 * Meters a weaving currently holds.
 *
 *   produced   — sum of readyMeters across the weaving's lots
 *   dispatched — deducted the moment goods leave for a party
 *   rejected   — comes back into stock when the party rejects it at settlement
 */
export function weavingMeterStock(input: {
  producedMeters: number;
  dispatchedMeters: number;
  rejectedMeters: number;
}): number {
  return round3(
    input.producedMeters - input.dispatchedMeters + input.rejectedMeters,
  );
}

/** Meters of a lot still available to dispatch. */
export function lotAvailableMeters(input: {
  readyMeters: number;
  dispatchedMeters: number;
  rejectedMeters: number;
}): number {
  return round3(
    input.readyMeters - input.dispatchedMeters + input.rejectedMeters,
  );
}

/** Fabric lengths are measured to the millimetre at most. */
function round3(n: number): number {
  if (!Number.isFinite(n)) return 0;
  return Math.round(n * 1000) / 1000;
}

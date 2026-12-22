/**
 * Yarn purchase maths for a weaving quality's TANA/BANA/DORA purchase log.
 *
 * ─────────────────────────────────────────────────────────────────────────────
 * WHY THIS DOES NOT REPLICATE THE CLIENT'S SHEET FORMULA
 * The client's own reference sheet derives a yield factor for each yarn type
 * via `totalWeight / 20 / count * 1.0936` and then estimates meters as
 * `4000 / factor * bags`. The constants 20, 4000 and 1.0936 have no explained
 * meaning — the client themselves does not know why they are there. Rather
 * than bake an unexplained formula into the ledger, WeavingQuality stores the
 * end result directly as a configured "meters per bag" number per yarn type,
 * set once when a quality is set up. This produces the same kind of number
 * (estimated meters from bags purchased) without pretending to understand
 * arithmetic nobody can explain. If the real derivation is ever supplied,
 * this is the one place to add it.
 * ─────────────────────────────────────────────────────────────────────────────
 */

/** Amount paid for a yarn purchase. */
export function yarnPurchaseAmountPaisa(bags: number, ratePaisaPerBag: number): number {
  return Math.round(bags * ratePaisaPerBag);
}

/** Estimated meters of fabric this purchase can yield. */
export function yarnEstMeters(bags: number, metersPerBag: number): number {
  return bags * metersPerBag;
}

/** Cost per meter contributed by this purchase. Zero-guarded. */
export function yarnCostPaisaPerMeter(amountPaisa: number, estMeters: number): number {
  if (estMeters <= 0) return 0;
  return Math.round(amountPaisa / estMeters);
}

/** Convenience: everything a yarn purchase row needs, computed in one place. */
export function computeYarnPurchase(input: {
  bags: number;
  ratePaisaPerBag: number;
  metersPerBag: number;
}) {
  const amountPaisa = yarnPurchaseAmountPaisa(input.bags, input.ratePaisaPerBag);
  const estMeters = yarnEstMeters(input.bags, input.metersPerBag);
  return {
    amountPaisa,
    estMeters,
    costPaisaPerMeter: yarnCostPaisaPerMeter(amountPaisa, estMeters),
  };
}

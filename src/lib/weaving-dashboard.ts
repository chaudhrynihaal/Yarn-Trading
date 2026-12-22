import "server-only";

import { db } from "./db";

/**
 * Weaving conversion dashboard — a budget-variance rollup per weaving
 * quality, replicating the client's own reference sheet's "STAPLE DASHBOARD"
 * tab.
 *
 * ─────────────────────────────────────────────────────────────────────────────
 * ASSUMPTION TO CONFIRM WITH CLIENT
 * "Profit Calc" on the reference sheet is NOT a sale-side profit figure — Rate
 * on a conversion lot is money paid OUT to the weaver, not money received from
 * a party, so there is no revenue in this calculation at all. What it actually
 * computes is a BUDGET-VARIANCE CHECK: the conversion rate actually paid,
 * compared against a reference cost built from yarn + overhead. A positive
 * variance means the weaver was paid more per meter than the yarn+overhead
 * reference; a negative variance means less. True profit on this fabric is
 * only realized later, elsewhere, when a Deal sells it to a Party.
 *
 * "Remaining fabric" is based on TANA (warp) purchases specifically, not a
 * sum across all three yarn types — this mirrors the reference sheet's own
 * "TOTAL TANA" figure. TANA is the yarn that determines a loom's producible
 * capacity (the warp beam length); BANA and DORA are consumed alongside the
 * same meters of fabric, not additively.
 *
 * Nothing here is pre-aggregated or cached — every figure is computed fresh
 * from live rows, same doctrine as src/lib/reports.ts.
 * ─────────────────────────────────────────────────────────────────────────────
 */

const LIVE = { deletedAt: null } as const;

export type WeavingConversionSummary = {
  qualityId: string;
  qualityName: string;
  weavingId: string;
  weavingName: string;
  /** TANA yarn's estimated meters bought minus meters received back so far. */
  remainingFabricMeters: number;
  /** Net meters actually settled across this quality's conversion lots. */
  soldSettledMeters: number;
  /** Yarn (all three types) + overhead cost per meter. */
  avgCostPaisaPerMeter: number;
  /** Weighted average conversion rate actually paid, across settled lots. */
  achievedRatePaisaPerMeter: number;
  /** achievedRate - avgCost. See banner comment above. */
  varianceCostPaisaPerMeter: number;
  /** soldSettledMeters * varianceCostPaisaPerMeter. */
  totalVariancePaisa: number;
};

export async function weavingConversionDashboard(range?: {
  from?: Date;
  to?: Date;
}): Promise<{ rows: WeavingConversionSummary[]; totals: Omit<WeavingConversionSummary, "qualityId" | "qualityName" | "weavingId" | "weavingName"> }> {
  const dateWhere =
    range?.from || range?.to
      ? { date: { ...(range.from && { gte: range.from }), ...(range.to && { lte: range.to }) } }
      : {};

  const qualities = await db.weavingQuality.findMany({
    where: LIVE,
    include: {
      weaving: { select: { id: true, name: true } },
      yarnPurchases: { where: { ...LIVE, ...dateWhere } },
      conversionLots: { where: { ...LIVE, ...dateWhere } },
    },
    orderBy: [{ weaving: { name: "asc" } }, { name: "asc" }],
  });

  const rows: WeavingConversionSummary[] = qualities.map((quality) => {
    const tana = quality.yarnPurchases.filter((p) => p.yarnType === "TANA");
    const bana = quality.yarnPurchases.filter((p) => p.yarnType === "BANA");
    const dora = quality.yarnPurchases.filter((p) => p.yarnType === "DORA");

    const tanaEstMeters = sum(tana, (p) => p.estMeters);
    const tanaReceived = sum(quality.conversionLots, (l) => l.receiveMeters);
    const remainingFabricMeters = tanaEstMeters - tanaReceived;

    const costPerMeter = (rows: typeof tana) => {
      const amount = sum(rows, (p) => p.amountPaisa);
      const est = sum(rows, (p) => p.estMeters);
      return est > 0 ? Math.round(amount / est) : 0;
    };
    const avgCostPaisaPerMeter =
      costPerMeter(tana) + costPerMeter(bana) + costPerMeter(dora) + quality.overheadPaisaPerMeter;

    const soldSettledMeters = sum(quality.conversionLots, (l) => l.netMeters);
    const totalAmount = sum(quality.conversionLots, (l) => l.amountPaisa);
    const achievedRatePaisaPerMeter =
      soldSettledMeters > 0 ? Math.round(totalAmount / soldSettledMeters) : 0;

    const varianceCostPaisaPerMeter = achievedRatePaisaPerMeter - avgCostPaisaPerMeter;
    const totalVariancePaisa = Math.round(soldSettledMeters * varianceCostPaisaPerMeter);

    return {
      qualityId: quality.id,
      qualityName: quality.name,
      weavingId: quality.weaving.id,
      weavingName: quality.weaving.name,
      remainingFabricMeters,
      soldSettledMeters,
      avgCostPaisaPerMeter,
      achievedRatePaisaPerMeter,
      varianceCostPaisaPerMeter,
      totalVariancePaisa,
    };
  });

  const totalRemaining = sum(rows, (r) => r.remainingFabricMeters);
  const totalSold = sum(rows, (r) => r.soldSettledMeters);
  const totalVariancePaisa = sum(rows, (r) => r.totalVariancePaisa);

  return {
    rows,
    totals: {
      remainingFabricMeters: totalRemaining,
      soldSettledMeters: totalSold,
      // Portfolio-wide averages recomputed from totals, not averaged per-row,
      // to avoid weighting small quantities the same as large ones — same
      // reasoning as weavingProfitLoss() in src/lib/reports.ts.
      avgCostPaisaPerMeter: 0,
      achievedRatePaisaPerMeter: 0,
      varianceCostPaisaPerMeter: totalSold > 0 ? Math.round(totalVariancePaisa / totalSold) : 0,
      totalVariancePaisa,
    },
  };
}

function sum<T>(rows: T[], pick: (row: T) => number): number {
  return rows.reduce((s, r) => s + pick(r), 0);
}

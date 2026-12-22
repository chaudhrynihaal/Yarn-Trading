import "server-only";

import { db } from "./db";
import { meterValuePaisa } from "./money";
import { cashPositionPaisa } from "./queries";
import type { AccountType } from "./enums";

/**
 * Reporting.
 *
 * Both reports are computed from the same ledger and deal rows the rest of the
 * app uses — nothing is pre-aggregated or cached, so a report can never
 * disagree with the ledger it came from.
 */

const LIVE = { deletedAt: null } as const;

/* ------------------------------------------------------------------ P & L */

export type WeavingProfitLoss = {
  weavingId: string;
  weavingName: string;
  dealCount: number;
  /** Distinct lots that the billed deals in this period drew from. */
  lotCount: number;
  netMeters: number;
  /** Full Pakki Parchi value — what the party was billed. */
  revenuePaisa: number;
  /** Net meters x the weaving's own rate — what the loom is paid. */
  weavingCostPaisa: number;
  /**
   * Weighted average selling rate: revenue / net meters. Weighted rather than a
   * plain mean of the deal rates, so a large deal counts for more than a small
   * one — a plain mean would flatter a weaving whose only high-rate deal was tiny.
   */
  avgRatePaisa: number;
  profitPaisa: number;
  marginPercent: number;
};

/**
 * Profit and loss per weaving.
 *
 * Revenue is the issued Pakki Parchi value and cost is what the weaving is
 * paid, per the client's definition. Commission and checkry are deliberately
 * excluded: they are deal-level business expenses, not a cost of any
 * particular weaving.
 *
 * Only CLOSED deals appear. An unbilled deal has no final value yet, so
 * including it would report profit that has not been earned.
 */
export async function weavingProfitLoss(range?: {
  from?: Date;
  to?: Date;
}): Promise<{ rows: WeavingProfitLoss[]; totals: Omit<WeavingProfitLoss, "weavingId" | "weavingName"> }> {
  const parchis = await db.pakkiParchi.findMany({
    where: {
      ...LIVE,
      ...(range?.from || range?.to
        ? {
            issueDate: {
              ...(range.from && { gte: range.from }),
              ...(range.to && { lte: range.to }),
            },
          }
        : {}),
      deal: LIVE,
    },
    include: {
      deal: {
        include: { lot: { include: { weaving: true } } },
      },
    },
  });

  const byWeaving = new Map<string, WeavingProfitLoss>();
  // Lots are counted as a set per weaving: a lot split across several deals
  // must not be counted once per deal.
  const lotsSeen = new Map<string, Set<string>>();

  for (const parchi of parchis) {
    const weaving = parchi.deal.lot.weaving;
    const row =
      byWeaving.get(weaving.id) ??
      ({
        weavingId: weaving.id,
        weavingName: weaving.name,
        dealCount: 0,
        lotCount: 0,
        netMeters: 0,
        revenuePaisa: 0,
        weavingCostPaisa: 0,
        avgRatePaisa: 0,
        profitPaisa: 0,
        marginPercent: 0,
      } satisfies WeavingProfitLoss);

    row.dealCount += 1;
    row.netMeters += parchi.netMeters;
    row.revenuePaisa += parchi.amountPaisa;
    // The weaving's CURRENT rate is used. If a rate changes, historic profit
    // moves with it — see the note in the P&L page.
    row.weavingCostPaisa += meterValuePaisa(
      parchi.netMeters,
      weaving.ratePerMeterPaisa,
    );

    const lots = lotsSeen.get(weaving.id) ?? new Set<string>();
    lots.add(parchi.deal.lotId);
    lotsSeen.set(weaving.id, lots);

    byWeaving.set(weaving.id, row);
  }

  const rows = [...byWeaving.values()]
    .map((row) => {
      row.lotCount = lotsSeen.get(row.weavingId)?.size ?? 0;
      row.profitPaisa = row.revenuePaisa - row.weavingCostPaisa;
      row.avgRatePaisa =
        row.netMeters === 0 ? 0 : Math.round(row.revenuePaisa / row.netMeters);
      row.marginPercent =
        row.revenuePaisa === 0
          ? 0
          : Math.round((row.profitPaisa / row.revenuePaisa) * 1000) / 10;
      return row;
    })
    .sort((a, b) => b.profitPaisa - a.profitPaisa);

  const totals = rows.reduce(
    (acc, row) => ({
      dealCount: acc.dealCount + row.dealCount,
      lotCount: acc.lotCount + row.lotCount,
      netMeters: acc.netMeters + row.netMeters,
      revenuePaisa: acc.revenuePaisa + row.revenuePaisa,
      weavingCostPaisa: acc.weavingCostPaisa + row.weavingCostPaisa,
      avgRatePaisa: 0,
      profitPaisa: acc.profitPaisa + row.profitPaisa,
      marginPercent: 0,
    }),
    {
      dealCount: 0,
      lotCount: 0,
      netMeters: 0,
      revenuePaisa: 0,
      weavingCostPaisa: 0,
      avgRatePaisa: 0,
      profitPaisa: 0,
      marginPercent: 0,
    },
  );

  // Recomputed from the totals, not averaged across rows — averaging averages
  // would weight a small weaving the same as a large one.
  totals.avgRatePaisa =
    totals.netMeters === 0
      ? 0
      : Math.round(totals.revenuePaisa / totals.netMeters);

  totals.marginPercent =
    totals.revenuePaisa === 0
      ? 0
      : Math.round((totals.profitPaisa / totals.revenuePaisa) * 1000) / 10;

  return { rows, totals };
}

/* ---------------------------------------------------------- balance sheet */

export type BalanceSheetAccount = {
  id: string;
  name: string;
  accountType: AccountType;
  balancePaisa: number;
};

export type BalanceSheet = {
  asOf: Date;
  cashPaisa: number;
  debtors: BalanceSheetAccount[];
  creditors: BalanceSheetAccount[];
  totalDebtorsPaisa: number;
  totalCreditorsPaisa: number;
  totalAssetsPaisa: number;
  totalLiabilitiesPaisa: number;
  /** Assets less liabilities — the owner's stake in the business. */
  capitalPaisa: number;
};

/**
 * Balance sheet as at a date.
 *
 * Assets      = cash in hand + everything owed to the business
 * Liabilities = everything the business owes
 * Capital     = the difference
 *
 * Cash is included (rather than debtors and creditors alone) so the statement
 * actually balances.
 */
export async function balanceSheet(asOf?: Date): Promise<BalanceSheet> {
  const to = asOf ?? new Date();

  const [cashPaisa, parties, weavings, suppliers, movement] = await Promise.all([
    cashPositionPaisa({ to }),
    db.party.findMany({ where: LIVE, orderBy: { name: "asc" } }),
    db.weaving.findMany({ where: LIVE, orderBy: { name: "asc" } }),
    db.supplier.findMany({ where: LIVE, orderBy: { name: "asc" } }),
    db.ledgerEntry.findMany({
      where: { ...LIVE, date: { lte: to } },
      select: {
        accountType: true,
        partyId: true,
        weavingId: true,
        supplierId: true,
        debitPaisa: true,
        creditPaisa: true,
      },
    }),
  ]);

  const moved = new Map<string, number>();
  for (const row of movement) {
    const id = row.partyId ?? row.weavingId ?? row.supplierId;
    if (!id) continue;
    moved.set(id, (moved.get(id) ?? 0) + row.debitPaisa - row.creditPaisa);
  }

  const accounts: BalanceSheetAccount[] = [
    ...parties.map((p) => build(p, "PARTY" as const)),
    ...weavings.map((w) => build(w, "WEAVING" as const)),
    ...suppliers.map((s) => build(s, "SUPPLIER" as const)),
  ];

  function build(
    record: { id: string; name: string; openingBalancePaisa: number },
    accountType: AccountType,
  ): BalanceSheetAccount {
    return {
      id: record.id,
      name: record.name,
      accountType,
      balancePaisa: record.openingBalancePaisa + (moved.get(record.id) ?? 0),
    };
  }

  const debtors = accounts
    .filter((a) => a.balancePaisa > 0)
    .sort((a, b) => b.balancePaisa - a.balancePaisa);
  const creditors = accounts
    .filter((a) => a.balancePaisa < 0)
    .sort((a, b) => a.balancePaisa - b.balancePaisa);

  const totalDebtorsPaisa = debtors.reduce((s, a) => s + a.balancePaisa, 0);
  const totalCreditorsPaisa = creditors.reduce(
    (s, a) => s + Math.abs(a.balancePaisa),
    0,
  );

  const totalAssetsPaisa = cashPaisa + totalDebtorsPaisa;
  const totalLiabilitiesPaisa = totalCreditorsPaisa;

  return {
    asOf: to,
    cashPaisa,
    debtors,
    creditors,
    totalDebtorsPaisa,
    totalCreditorsPaisa,
    totalAssetsPaisa,
    totalLiabilitiesPaisa,
    capitalPaisa: totalAssetsPaisa - totalLiabilitiesPaisa,
  };
}

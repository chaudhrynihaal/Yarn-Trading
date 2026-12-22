import "server-only";

import { db } from "./db";
import { weavingMeterStock } from "./production";
import type { AccountType } from "./enums";

/**
 * Read-side aggregation.
 *
 * Balances are DERIVED, never stored. A stored balance column drifts the first
 * time an edit or a soft delete is missed; recomputing from the ledger means
 * the number on screen is always the sum of the rows the user can see.
 *
 * The opening balance lives on the master record (Party/Weaving) and is
 * NOT duplicated as a ledger row — ledger views render it as a synthetic first
 * line instead. This keeps one source of truth for the opening figure.
 *
 *   balance = openingBalancePaisa + SUM(debitPaisa) - SUM(creditPaisa)
 *   > 0 they owe us   |   < 0 we owe them
 */

const LIVE = { deletedAt: null } as const;

/* ---------------------------------------------------------------- settings */

export async function getSettings() {
  const existing = await db.settings.findUnique({ where: { id: "singleton" } });
  if (existing) return existing;
  // First run, or a database restored without the seed having been applied.
  return db.settings.create({ data: { id: "singleton" } });
}

/* ---------------------------------------------------------------- balances */

type BalanceMap = Map<string, number>;

/**
 * Net movement (debit - credit) per account of one type, from live ledger rows.
 * `asOf` bounds the result for date-filtered reports.
 */
async function ledgerMovement(
  accountType: AccountType,
  asOf?: { from?: Date; to?: Date },
): Promise<BalanceMap> {
  const key =
    accountType === "PARTY"
      ? "partyId"
      : accountType === "WEAVING"
        ? "weavingId"
        : "supplierId";

  const rows = await db.ledgerEntry.groupBy({
    by: [key],
    where: {
      ...LIVE,
      accountType,
      ...(asOf?.from || asOf?.to
        ? { date: { ...(asOf.from && { gte: asOf.from }), ...(asOf.to && { lte: asOf.to }) } }
        : {}),
    },
    _sum: { debitPaisa: true, creditPaisa: true },
  });

  const map: BalanceMap = new Map();
  for (const row of rows) {
    const id = (row as Record<string, unknown>)[key] as string | null;
    if (!id) continue;
    map.set(id, (row._sum.debitPaisa ?? 0) - (row._sum.creditPaisa ?? 0));
  }
  return map;
}

export type AccountWithBalance = {
  id: string;
  name: string;
  balancePaisa: number;
};

export async function partiesWithBalances(): Promise<
  (AccountWithBalance & { address: string; phone: string; activeOverride: boolean | null })[]
> {
  const [parties, movement] = await Promise.all([
    db.party.findMany({ where: LIVE, orderBy: { name: "asc" } }),
    ledgerMovement("PARTY"),
  ]);

  return parties.map((p) => ({
    id: p.id,
    name: p.name,
    address: p.address,
    phone: p.phone,
    activeOverride: p.activeOverride,
    balancePaisa: p.openingBalancePaisa + (movement.get(p.id) ?? 0),
  }));
}

export async function suppliersWithBalances(): Promise<
  (AccountWithBalance & { contact: string; address: string })[]
> {
  const [suppliers, movement] = await Promise.all([
    db.supplier.findMany({ where: LIVE, orderBy: { name: "asc" } }),
    ledgerMovement("SUPPLIER"),
  ]);

  return suppliers.map((s) => ({
    id: s.id,
    name: s.name,
    contact: s.contact,
    address: s.address,
    balancePaisa: s.openingBalancePaisa + (movement.get(s.id) ?? 0),
  }));
}

function accountWhereClause(accountType: AccountType, id: string) {
  return accountType === "PARTY"
    ? { partyId: id }
    : accountType === "WEAVING"
      ? { weavingId: id }
      : { supplierId: id };
}

/** Balance for a single account, including its opening figure. */
export async function accountBalance(
  accountType: AccountType,
  id: string,
): Promise<number> {
  const opening =
    accountType === "PARTY"
      ? (await db.party.findUnique({ where: { id } }))?.openingBalancePaisa
      : accountType === "WEAVING"
        ? (await db.weaving.findUnique({ where: { id } }))?.openingBalancePaisa
        : (await db.supplier.findUnique({ where: { id } }))?.openingBalancePaisa;

  const agg = await db.ledgerEntry.aggregate({
    where: {
      ...LIVE,
      accountType,
      ...accountWhereClause(accountType, id),
    },
    _sum: { debitPaisa: true, creditPaisa: true },
  });

  return (
    (opening ?? 0) +
    (agg._sum.debitPaisa ?? 0) -
    (agg._sum.creditPaisa ?? 0)
  );
}

/* ------------------------------------------------------- weavings + stock */

export type WeavingSummary = {
  id: string;
  name: string;
  contact: string;
  ratePerMeterPaisa: number;
  balancePaisa: number;
  /** Finished meters currently held by this weaving. */
  meterStock: number;
  lotCount: number;
  openDealCount: number;
};

export async function weavingsWithSummary(): Promise<WeavingSummary[]> {
  const [weavings, movement, lots, deals] = await Promise.all([
    db.weaving.findMany({ where: LIVE, orderBy: { name: "asc" } }),
    ledgerMovement("WEAVING"),
    // Produced meters, grouped by weaving.
    db.lot.groupBy({
      by: ["weavingId"],
      where: LIVE,
      _sum: { readyMeters: true },
      _count: { _all: true },
    }),
    // Dispatched and rejected meters have to come through the lot, since a deal
    // belongs to a lot rather than directly to a weaving.
    db.deal.findMany({
      where: { ...LIVE, lot: LIVE },
      select: {
        status: true,
        dispatchMeters: true,
        rejectionMeters: true,
        lot: { select: { weavingId: true } },
      },
    }),
  ]);

  const produced = new Map<string, { meters: number; lots: number }>();
  for (const row of lots) {
    produced.set(row.weavingId, {
      meters: row._sum.readyMeters ?? 0,
      lots: row._count._all,
    });
  }

  const moved = new Map<
    string,
    { dispatched: number; rejected: number; open: number }
  >();
  for (const deal of deals) {
    const id = deal.lot.weavingId;
    const acc = moved.get(id) ?? { dispatched: 0, rejected: 0, open: 0 };
    acc.dispatched += deal.dispatchMeters;
    acc.rejected += deal.rejectionMeters;
    if (deal.status !== "CLOSED") acc.open += 1;
    moved.set(id, acc);
  }

  return weavings.map((w) => {
    const p = produced.get(w.id) ?? { meters: 0, lots: 0 };
    const m = moved.get(w.id) ?? { dispatched: 0, rejected: 0, open: 0 };

    return {
      id: w.id,
      name: w.name,
      contact: w.contact,
      ratePerMeterPaisa: w.ratePerMeterPaisa,
      balancePaisa: w.openingBalancePaisa + (movement.get(w.id) ?? 0),
      meterStock: weavingMeterStock({
        producedMeters: p.meters,
        dispatchedMeters: m.dispatched,
        rejectedMeters: m.rejected,
      }),
      lotCount: p.lots,
      openDealCount: m.open,
    };
  });
}

/* -------------------------------------------------------------- cash position */

/** Receipts minus payments across all live cashbook rows, optionally to a date. */
export async function cashPositionPaisa(range?: {
  from?: Date;
  to?: Date;
}): Promise<number> {
  const where = {
    ...LIVE,
    ...(range?.from || range?.to
      ? {
          date: {
            ...(range.from && { gte: range.from }),
            ...(range.to && { lte: range.to }),
          },
        }
      : {}),
  };

  const [receipts, payments] = await Promise.all([
    db.cashbookEntry.aggregate({
      where: { ...where, type: "RECEIPT" },
      _sum: { amountPaisa: true },
    }),
    db.cashbookEntry.aggregate({
      where: { ...where, type: "PAYMENT" },
      _sum: { amountPaisa: true },
    }),
  ]);

  return (receipts._sum.amountPaisa ?? 0) - (payments._sum.amountPaisa ?? 0);
}

/* ------------------------------------------------------------ active parties */

/**
 * A party counts as active when it has an unsettled deal or a non-zero balance.
 * `activeOverride` on the party record wins when it is set, so the owner can
 * pin someone active or hide a dormant account.
 */
export async function activePartyIds(): Promise<Set<string>> {
  const [openDeals, parties, movement] = await Promise.all([
    db.deal.findMany({
      where: { ...LIVE, status: { not: "CLOSED" } },
      select: { partyId: true },
      distinct: ["partyId"],
    }),
    db.party.findMany({ where: LIVE, select: { id: true, openingBalancePaisa: true, activeOverride: true } }),
    ledgerMovement("PARTY"),
  ]);

  const withOpenDeal = new Set(openDeals.map((d) => d.partyId));
  const active = new Set<string>();

  for (const party of parties) {
    if (party.activeOverride !== null) {
      if (party.activeOverride) active.add(party.id);
      continue;
    }
    const balance = party.openingBalancePaisa + (movement.get(party.id) ?? 0);
    if (withOpenDeal.has(party.id) || balance !== 0) active.add(party.id);
  }

  return active;
}

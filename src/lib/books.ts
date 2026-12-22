import "server-only";

import { db } from "./db";

/**
 * The "Books" module — Cashbook, Party Ledger, Balance Sheet, Receivables,
 * Payables — computed PURELY from live CashbookEntry rows for parties, with
 * no dependency on LedgerEntry/Deal at all.
 *
 * ─────────────────────────────────────────────────────────────────────────────
 * WHY THIS IS SEPARATE FROM src/lib/queries.ts / src/lib/reports.ts
 * Those compute a party's balance on an ACCRUAL basis: dispatching fabric
 * debits the party the full value immediately, before any cash moves, and
 * settlement/Pakki-Parchi adjust it further. That's still how Deals/Weaving/
 * conversion tracking work internally, and nothing here changes that.
 *
 * The Books module was explicitly asked to be CASH-BASIS instead: a party's
 * Total Balance is Cash In minus Cash Out, full stop — no receivable exists
 * until cash actually changes hands. So this file re-derives everything from
 * CashbookEntry directly, matching the client's own reference sheet exactly,
 * rather than reusing the accrual ledger.
 *
 * Sign convention (same polarity as the rest of the app, so the same green/red
 * Balance component works unmodified):
 *   RECEIPT (cash in)  -> reduces balance  (they owe us less / we owe them more)
 *   PAYMENT (cash out) -> increases balance (they owe us more / we owe them less)
 *   balance = openingBalancePaisa + SUM(payments) - SUM(receipts)
 *   balance > 0  => party owes the business (Receivable)
 *   balance < 0  => business owes the party (Payable)
 * ─────────────────────────────────────────────────────────────────────────────
 */

const LIVE = { deletedAt: null } as const;

export type CashBasisRow = {
  id: string;
  date: Date;
  narration: string;
  category: string;
  dueDate: Date | null;
  status: string | null;
  cashInPaisa: number;
  cashOutPaisa: number;
  runningBalancePaisa: number;
  systemGenerated: boolean;
};

export type CashBasisStatement = {
  partyId: string;
  partyName: string;
  openingPaisa: number;
  openingLabel: string;
  rows: CashBasisRow[];
  totalInPaisa: number;
  totalOutPaisa: number;
  closingPaisa: number;
};

function dateWhere(range?: { from?: Date; to?: Date }) {
  if (!range?.from && !range?.to) return {};
  return {
    date: {
      ...(range?.from && { gte: range.from }),
      ...(range?.to && { lte: range.to }),
    },
  };
}

/** One party's cash-basis statement, optionally windowed to a date range. */
export async function cashBasisPartyStatement(
  partyId: string,
  range?: { from?: Date; to?: Date },
): Promise<CashBasisStatement | null> {
  const party = await db.party.findFirst({ where: { id: partyId, deletedAt: null } });
  if (!party) return null;

  let broughtForward = party.openingBalancePaisa;
  if (range?.from) {
    // Folding prior movement into the opening figure requires the in/out
    // split, not just a net sum, so aggregate each side separately.
    const [priorIn, priorOut] = await Promise.all([
      db.cashbookEntry.aggregate({
        where: { ...LIVE, partyId, type: "RECEIPT", date: { lt: range.from } },
        _sum: { amountPaisa: true },
      }),
      db.cashbookEntry.aggregate({
        where: { ...LIVE, partyId, type: "PAYMENT", date: { lt: range.from } },
        _sum: { amountPaisa: true },
      }),
    ]);
    broughtForward += (priorOut._sum.amountPaisa ?? 0) - (priorIn._sum.amountPaisa ?? 0);
  }

  const entries = await db.cashbookEntry.findMany({
    where: { ...LIVE, partyId, ...dateWhere(range) },
    orderBy: [{ date: "asc" }, { createdAt: "asc" }],
  });

  let running = broughtForward;
  let totalIn = 0;
  let totalOut = 0;

  const rows: CashBasisRow[] = entries.map((entry) => {
    const isReceipt = entry.type === "RECEIPT";
    running += isReceipt ? -entry.amountPaisa : entry.amountPaisa;
    if (isReceipt) totalIn += entry.amountPaisa;
    else totalOut += entry.amountPaisa;

    return {
      id: entry.id,
      date: entry.date,
      narration: entry.narration,
      category: entry.category,
      dueDate: entry.dueDate,
      status: entry.status,
      cashInPaisa: isReceipt ? entry.amountPaisa : 0,
      cashOutPaisa: isReceipt ? 0 : entry.amountPaisa,
      runningBalancePaisa: running,
      systemGenerated: entry.systemGenerated,
    };
  });

  return {
    partyId,
    partyName: party.name,
    openingPaisa: broughtForward,
    openingLabel: range?.from
      ? "Balance brought forward"
      : `Opening balance as at ${party.openingBalanceDate.toLocaleDateString("en-GB")}`,
    rows,
    totalInPaisa: totalIn,
    totalOutPaisa: totalOut,
    closingPaisa: running,
  };
}

export type CashBasisPartyBalance = {
  id: string;
  name: string;
  phone: string;
  address: string;
  cashInPaisa: number;
  cashOutPaisa: number;
  balancePaisa: number;
  txnCount: number;
};

/** One row per party with cash-basis totals, for the Balance Sheet and party picker. */
export async function cashBasisPartiesWithBalances(range?: {
  from?: Date;
  to?: Date;
}): Promise<CashBasisPartyBalance[]> {
  const [parties, grouped] = await Promise.all([
    db.party.findMany({ where: LIVE, orderBy: { name: "asc" } }),
    db.cashbookEntry.groupBy({
      by: ["partyId", "type"],
      where: { ...LIVE, partyId: { not: null }, ...dateWhere(range) },
      _sum: { amountPaisa: true },
      _count: { _all: true },
    }),
  ]);

  const totals = new Map<string, { cashInPaisa: number; cashOutPaisa: number; txnCount: number }>();
  for (const row of grouped) {
    const id = row.partyId;
    if (!id) continue;
    const acc = totals.get(id) ?? { cashInPaisa: 0, cashOutPaisa: 0, txnCount: 0 };
    if (row.type === "RECEIPT") acc.cashInPaisa += row._sum.amountPaisa ?? 0;
    else acc.cashOutPaisa += row._sum.amountPaisa ?? 0;
    acc.txnCount += row._count._all;
    totals.set(id, acc);
  }

  // A range excludes prior movement from the running balance's OPENING figure
  // for a single party's own statement, but the summary list here always
  // reflects the account's true balance, so opening is applied unconditionally.
  return parties.map((p) => {
    const t = totals.get(p.id) ?? { cashInPaisa: 0, cashOutPaisa: 0, txnCount: 0 };
    return {
      id: p.id,
      name: p.name,
      phone: p.phone,
      address: p.address,
      cashInPaisa: t.cashInPaisa,
      cashOutPaisa: t.cashOutPaisa,
      balancePaisa: p.openingBalancePaisa + t.cashOutPaisa - t.cashInPaisa,
      txnCount: t.txnCount,
    };
  });
}

export type ReceivablesPayables = {
  receivables: (CashBasisPartyBalance & { rows: CashBasisRow[] })[];
  payables: (CashBasisPartyBalance & { rows: CashBasisRow[] })[];
  totalReceivablesPaisa: number;
  totalPayablesPaisa: number;
};

/**
 * Parties split by cash-basis balance sign, each carrying the specific
 * transactions that make it up — a receivable/payable list AND a drill-down
 * in one call, since both were asked for.
 */
export async function receivablesAndPayables(range?: {
  from?: Date;
  to?: Date;
}): Promise<ReceivablesPayables> {
  const balances = await cashBasisPartiesWithBalances(range);
  const withBalance = balances.filter((b) => b.balancePaisa !== 0);

  const statements = await Promise.all(
    withBalance.map((b) => cashBasisPartyStatement(b.id, range)),
  );
  const rowsById = new Map(statements.map((s, i) => [withBalance[i].id, s?.rows ?? []]));

  const receivables = withBalance
    .filter((b) => b.balancePaisa > 0)
    .sort((a, b) => b.balancePaisa - a.balancePaisa)
    .map((b) => ({ ...b, rows: rowsById.get(b.id) ?? [] }));

  const payables = withBalance
    .filter((b) => b.balancePaisa < 0)
    .sort((a, b) => a.balancePaisa - b.balancePaisa)
    .map((b) => ({ ...b, rows: rowsById.get(b.id) ?? [] }));

  return {
    receivables,
    payables,
    totalReceivablesPaisa: receivables.reduce((s, r) => s + r.balancePaisa, 0),
    totalPayablesPaisa: payables.reduce((s, r) => s + Math.abs(r.balancePaisa), 0),
  };
}

import "server-only";

import { db } from "./db";
import type { AccountType } from "./enums";

/**
 * Ledger statement for one account.
 *
 * The opening balance is rendered as a synthetic first line rather than stored
 * as a ledger row, so there is exactly one source of truth for it (the master
 * record) and no chance of it being counted twice.
 *
 * When a date range is applied, anything before `from` is folded into the
 * opening figure — a statement for a period must still start from the right
 * carried-forward balance.
 */

export type LedgerRow = {
  id: string;
  date: Date;
  narration: string;
  sourceType: string;
  debitPaisa: number;
  creditPaisa: number;
  runningBalancePaisa: number;
  dealId: string | null;
  dealNo: string | null;
  cashbookEntryId: string | null;
  isEditable: boolean;
};

export type LedgerStatement = {
  openingPaisa: number;
  openingLabel: string;
  rows: LedgerRow[];
  totalDebitPaisa: number;
  totalCreditPaisa: number;
  closingPaisa: number;
};

function accountWhere(accountType: AccountType, id: string) {
  return accountType === "PARTY"
    ? { partyId: id }
    : accountType === "WEAVING"
      ? { weavingId: id }
      : { supplierId: id };
}

async function openingBalanceOf(
  accountType: AccountType,
  id: string,
): Promise<{ paisa: number; date: Date } | null> {
  const record =
    accountType === "PARTY"
      ? await db.party.findUnique({ where: { id } })
      : accountType === "WEAVING"
        ? await db.weaving.findUnique({ where: { id } })
        : await db.supplier.findUnique({ where: { id } });

  if (!record) return null;
  return { paisa: record.openingBalancePaisa, date: record.openingBalanceDate };
}

export async function getLedgerStatement(
  accountType: AccountType,
  id: string,
  range?: { from?: Date; to?: Date },
): Promise<LedgerStatement | null> {
  const opening = await openingBalanceOf(accountType, id);
  if (!opening) return null;

  const where = { deletedAt: null, accountType, ...accountWhere(accountType, id) };

  // Movement before the window start is carried forward into the opening line.
  let broughtForward = opening.paisa;
  if (range?.from) {
    const prior = await db.ledgerEntry.aggregate({
      where: { ...where, date: { lt: range.from } },
      _sum: { debitPaisa: true, creditPaisa: true },
    });
    broughtForward +=
      (prior._sum.debitPaisa ?? 0) - (prior._sum.creditPaisa ?? 0);
  }

  const entries = await db.ledgerEntry.findMany({
    where: {
      ...where,
      ...(range?.from || range?.to
        ? {
            date: {
              ...(range.from && { gte: range.from }),
              ...(range.to && { lte: range.to }),
            },
          }
        : {}),
    },
    include: { deal: { select: { dealNo: true } } },
    // createdAt breaks ties so same-day rows keep the order they were entered.
    orderBy: [{ date: "asc" }, { createdAt: "asc" }],
  });

  let running = broughtForward;
  let totalDebit = 0;
  let totalCredit = 0;

  const rows: LedgerRow[] = entries.map((entry) => {
    running += entry.debitPaisa - entry.creditPaisa;
    totalDebit += entry.debitPaisa;
    totalCredit += entry.creditPaisa;

    return {
      id: entry.id,
      date: entry.date,
      narration: entry.narration,
      sourceType: entry.sourceType,
      debitPaisa: entry.debitPaisa,
      creditPaisa: entry.creditPaisa,
      runningBalancePaisa: running,
      dealId: entry.dealId,
      dealNo: entry.deal?.dealNo ?? null,
      cashbookEntryId: entry.cashbookEntryId,
      // System-generated rows are corrected by editing their source document,
      // never the ledger line itself — that is what keeps the books tied out.
      isEditable: entry.sourceType === "MANUAL",
    };
  });

  return {
    openingPaisa: broughtForward,
    openingLabel: range?.from
      ? "Balance brought forward"
      : `Opening balance as at ${opening.date.toLocaleDateString("en-GB")}`,
    rows,
    totalDebitPaisa: totalDebit,
    totalCreditPaisa: totalCredit,
    closingPaisa: running,
  };
}

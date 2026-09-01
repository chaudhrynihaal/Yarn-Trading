import "server-only";

import type { Prisma } from "@/generated/prisma/client";

/**
 * Auto-generated document numbers.
 *
 * Numbers are allocated inside the same transaction as the record they belong
 * to, and are derived from the highest existing number rather than a count —
 * counting would reuse a number after a soft delete and produce two documents
 * with the same reference.
 *
 * Deleted rows are deliberately INCLUDED when finding the maximum: a Pakki
 * Parchi that was cancelled must not have its number handed to a later bill.
 */

const PAD = 4;

function nextFrom(existing: string[], prefix: string): string {
  let max = 0;
  for (const value of existing) {
    const match = value.match(/(\d+)\s*$/);
    if (!match) continue;
    max = Math.max(max, Number(match[1]));
  }
  return `${prefix}${String(max + 1).padStart(PAD, "0")}`;
}

/** Lot numbers restart per weaving: L-0001, L-0002, ... */
export async function nextLotNo(
  tx: Prisma.TransactionClient,
  weavingId: string,
): Promise<string> {
  const rows = await tx.lot.findMany({
    where: { weavingId },
    select: { lotNo: true },
  });
  return nextFrom(rows.map((r) => r.lotNo), "L-");
}

/** Deal numbers are global: D-0001, D-0002, ... */
export async function nextDealNo(tx: Prisma.TransactionClient): Promise<string> {
  const rows = await tx.deal.findMany({ select: { dealNo: true } });
  return nextFrom(rows.map((r) => r.dealNo), "D-");
}

/** Pakki Parchi numbers are global: PP-0001, PP-0002, ... */
export async function nextParchiNo(
  tx: Prisma.TransactionClient,
): Promise<string> {
  const rows = await tx.pakkiParchi.findMany({ select: { parchiNo: true } });
  return nextFrom(rows.map((r) => r.parchiNo), "PP-");
}

import { NextResponse } from "next/server";
import { db } from "@/lib/db";
import { getSessionUser } from "@/lib/auth";

/**
 * Full-database export.
 *
 * Soft-deleted rows are INCLUDED deliberately: the point of a backup is to be
 * able to reconstruct the books exactly, and the audit trail is only meaningful
 * alongside the records it refers to.
 *
 * Money stays in integer paisa, as stored — converting to rupees here would
 * make the file lossy on round-trip.
 */
export async function GET() {
  // A backup is the entire business. Never serve it to an unauthenticated request.
  const user = await getSessionUser();
  if (!user) {
    return NextResponse.json({ error: "Not authorised." }, { status: 401 });
  }

  const [
    settings,
    weavings,
    parties,
    brokers,
    lots,
    deals,
    pakkiParchis,
    cashbookEntries,
    ledgerEntries,
    auditLogs,
  ] = await Promise.all([
    db.settings.findUnique({ where: { id: "singleton" } }),
    db.weaving.findMany(),
    db.party.findMany(),
    db.broker.findMany(),
    db.lot.findMany(),
    db.deal.findMany(),
    db.pakkiParchi.findMany(),
    db.cashbookEntry.findMany(),
    db.ledgerEntry.findMany(),
    db.auditLog.findMany(),
  ]);

  const payload = {
    meta: {
      exportedAt: new Date().toISOString(),
      exportedBy: user.username,
      schemaVersion: 1,
      moneyUnit: "paisa (integer, 100 = Rs 1)",
      note: "Includes soft-deleted records so the books can be reconstructed exactly.",
    },
    settings,
    weavings,
    parties,
    brokers,
    lots,
    deals,
    pakkiParchis,
    cashbookEntries,
    ledgerEntries,
    auditLogs,
  };

  const stamp = new Date().toISOString().slice(0, 10);

  return new NextResponse(JSON.stringify(payload, null, 2), {
    headers: {
      "Content-Type": "application/json",
      "Content-Disposition": `attachment; filename="ali-sapna-backup-${stamp}.json"`,
      "Cache-Control": "no-store",
    },
  });
}

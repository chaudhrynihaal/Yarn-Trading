/**
 * End-to-end check of the deal lifecycle maths.
 *
 * Runs the real posting functions against a throwaway database and asserts the
 * resulting balances, so a change to commission, rounding or the sign
 * convention fails loudly here rather than quietly in the books.
 *
 * Run with:  npm run verify:flow
 */

import { PrismaBetterSqlite3 } from "@prisma/adapter-better-sqlite3";
import { PrismaClient } from "../src/generated/prisma/client";
import {
  postCashbookToLedger,
  postDispatch,
  postPakkiParchi,
  postSettlement,
} from "../src/lib/posting";
import { meterValuePaisa } from "../src/lib/money";
import { weavingMeterStock } from "../src/lib/production";
import { DEFAULT_CHECKRY_PAISA_PER_METER_X1000 } from "../src/lib/rates";

const url = process.env.DATABASE_URL;
if (!url) throw new Error("DATABASE_URL is required.");

const db = new PrismaClient({ adapter: new PrismaBetterSqlite3({ url }) });

let failures = 0;

function check(label: string, actual: number | string, expected: number | string) {
  const ok = actual === expected;
  if (!ok) failures += 1;
  console.log(`${ok ? "PASS" : "FAIL"}  ${label}\n        expected ${expected}, got ${actual}`);
}

async function balanceOf(accountType: string, id: string, opening: number) {
  const agg = await db.ledgerEntry.aggregate({
    where: {
      deletedAt: null,
      accountType,
      ...(accountType === "PARTY"
        ? { partyId: id }
        : accountType === "WEAVING"
          ? { weavingId: id }
          : { brokerId: id }),
    },
    _sum: { debitPaisa: true, creditPaisa: true },
  });
  return opening + (agg._sum.debitPaisa ?? 0) - (agg._sum.creditPaisa ?? 0);
}

async function main() {
  await db.settings.upsert({
    where: { id: "singleton" },
    update: {},
    create: { id: "singleton" },
  });

  // ---- Masters -----------------------------------------------------------
  const weaving = await db.weaving.create({
    data: { name: "Test Weaving", ratePerMeterPaisa: 5000 }, // Rs 50.00 / m
  });
  const party = await db.party.create({ data: { name: "Test Party" } });
  const broker = await db.broker.create({ data: { name: "Test Broker" } });

  // ---- Lot: 1000 ready meters -------------------------------------------
  const lot = await db.lot.create({
    data: {
      weavingId: weaving.id,
      lotNo: "L-0001",
      warpBags: 10,
      warpWeight: 50,
      warpMeters: 500,
      weftBags: 10,
      weftWeight: 60,
      weftMeters: 600,
      readyMeters: 1000,
    },
  });

  // ---- Stage 1: dispatch 600 m @ Rs 100/m, Rs 20,000 advance ------------
  const deal = await db.deal.create({
    data: {
      dealNo: "D-0001",
      lotId: lot.id,
      partyId: party.id,
      dispatchDate: new Date("2026-01-01"),
      dispatchMeters: 600,
      ratePaisa: 10000, // Rs 100.00 / m
      dueDate: new Date("2026-01-16"),
    },
  });

  await db.$transaction(async (tx) => {
    await postDispatch(tx, deal, { lotNo: lot.lotNo, weavingName: weaving.name });

    const advance = await tx.cashbookEntry.create({
      data: {
        date: deal.dispatchDate,
        type: "RECEIPT",
        amountPaisa: 2_000_000, // Rs 20,000
        narration: "advance",
        partyId: party.id,
        dealId: deal.id,
      },
    });
    await postCashbookToLedger(tx, advance);
  });

  console.log("\n--- after dispatch ---");
  check(
    "party owes dispatch value less advance",
    await balanceOf("PARTY", party.id, 0),
    6_000_000 - 2_000_000, // Rs 60,000 - Rs 20,000 = Rs 40,000
  );

  // ---- Stage 2: settle with 50 m rejection ------------------------------
  const settled = await db.deal.update({
    where: { id: deal.id },
    data: { rejectionMeters: 50, brokerId: broker.id, status: "SETTLED" },
  });

  const settlement = await db.$transaction(async (tx) => {
    const result = await postSettlement(
      tx,
      settled,
      {
        commissionPercent: 1.0,
        checkryPaisaPerMeterX1000: DEFAULT_CHECKRY_PAISA_PER_METER_X1000,
      },
      new Date("2026-01-16"),
    );

    const payment = await tx.cashbookEntry.create({
      data: {
        date: new Date("2026-01-16"),
        type: "RECEIPT",
        amountPaisa: 3_500_000, // Rs 35,000 clears the balance
        narration: "settlement payment",
        partyId: party.id,
        dealId: deal.id,
      },
    });
    await postCashbookToLedger(tx, payment);

    return result;
  });

  console.log("\n--- after settlement ---");
  check("net meters", settlement.netMeters, 550);
  // 1% of (550 m x Rs 100) = 1% of Rs 55,000 = Rs 550
  check("commission (paisa)", settlement.commissionPaisa, 55_000);
  // 600 m x 1.5 paisa = 900 paisa = Rs 9
  check("checkry (paisa)", settlement.checkryPaisa, 900);
  check("broker payable (paisa)", settlement.brokerPayablePaisa, 55_900);
  check("party fully paid", await balanceOf("PARTY", party.id, 0), 0);
  check(
    "broker is owed commission + checkry",
    await balanceOf("BROKER", broker.id, 0),
    -55_900,
  );

  // ---- Stage 3: Pakki Parchi --------------------------------------------
  const parchi = await db.$transaction(async (tx) =>
    postPakkiParchi(tx, settled, weaving, new Date("2026-01-16")),
  );

  console.log("\n--- after Pakki Parchi ---");
  // 550 m x Rs 50 = Rs 27,500
  check("weaving credited for fabric", parchi.weavingDuePaisa, 2_750_000);
  check(
    "weaving balance shows what we owe",
    await balanceOf("WEAVING", weaving.id, 0),
    -2_750_000,
  );

  // ---- Derived positions -------------------------------------------------
  const stock = weavingMeterStock({
    producedMeters: 1000,
    dispatchedMeters: 600,
    rejectedMeters: 50,
  });
  check("weaving stock: rejection returns to the loom", stock, 450);

  const receipts = await db.cashbookEntry.aggregate({
    where: { deletedAt: null, type: "RECEIPT" },
    _sum: { amountPaisa: true },
  });
  check("cash received", receipts._sum.amountPaisa ?? 0, 5_500_000); // Rs 55,000

  const revenue = meterValuePaisa(550, 10000);
  check("P&L revenue (Pakki Parchi value)", revenue, 5_500_000);
  check("P&L profit on this weaving", revenue - parchi.weavingDuePaisa, 2_750_000);

  console.log(
    failures === 0
      ? "\nAll checks passed.\n"
      : `\n${failures} check(s) FAILED.\n`,
  );
  process.exitCode = failures === 0 ? 0 : 1;
}

main()
  .catch((error) => {
    console.error(error);
    process.exitCode = 1;
  })
  .finally(async () => {
    await db.$disconnect();
  });

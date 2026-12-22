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
  postConversionLot,
  postDispatch,
  postPakkiParchi,
  postSettlement,
  postYarnPurchase,
  unpostSource,
} from "../src/lib/posting";
import { meterValuePaisa } from "../src/lib/money";
import { weavingMeterStock } from "../src/lib/production";
import { DEFAULT_CHECKRY_PAISA_PER_METER_X1000 } from "../src/lib/rates";
import { computeConversionLot } from "../src/lib/conversion";
import { computeYarnPurchase } from "../src/lib/yarn";
import { cashBasisPartyStatement, cashBasisPartiesWithBalances, receivablesAndPayables } from "../src/lib/books";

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
          : { supplierId: id }),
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
    data: { rejectionMeters: 50, status: "SETTLED" },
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
  check("total charges (paisa) — recorded on the deal, not posted anywhere", settlement.totalChargesPaisa, 55_900);
  check("party fully paid", await balanceOf("PARTY", party.id, 0), 0);

  // Commission/checkry have no counterparty and no ledger — the only trace of
  // them is the two numbers on the deal itself. Confirm nothing was posted.
  const unexpectedAccountTypeRows = await db.ledgerEntry.count({
    where: { deletedAt: null, accountType: { notIn: ["PARTY", "WEAVING", "SUPPLIER"] } },
  });
  check(
    "no ledger rows exist outside PARTY/WEAVING/SUPPLIER (broker removed)",
    unexpectedAccountTypeRows,
    0,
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

  // ---- Books module: cash-basis party balance -----------------------------
  // Deliberately different from the accrual balance above (which is 0 — the
  // party is fully settled). The Books module was asked to compute Total
  // Balance as pure Cash In minus Cash Out, with no receivable recognised at
  // dispatch time — so a party who has genuinely paid in full for real goods
  // can still show a non-zero cash-basis figure. That is not a bug in this
  // formula; it is the documented, requested consequence of going cash-basis
  // for a party who also goes through the accrual dispatch/settle/bill flow.
  console.log("\n--- Books module: cash-basis party balance ---");

  const cashStatement = await cashBasisPartyStatement(party.id);
  check("cash-basis total in (2 receipts)", cashStatement?.totalInPaisa ?? NaN, 5_500_000);
  check("cash-basis total out", cashStatement?.totalOutPaisa ?? NaN, 0);
  check(
    "cash-basis balance = opening + payments - receipts",
    cashStatement?.closingPaisa ?? NaN,
    -5_500_000,
  );

  const partyBalances = await cashBasisPartiesWithBalances();
  const thisPartyBalance = partyBalances.find((p) => p.id === party.id)?.balancePaisa ?? NaN;
  check("cashBasisPartiesWithBalances agrees with the statement", thisPartyBalance, -5_500_000);

  const { payables, receivables } = await receivablesAndPayables();
  check(
    "a negative cash-basis balance lists the party under Payables, not Receivables",
    payables.some((p) => p.id === party.id) && !receivables.some((p) => p.id === party.id) ? 1 : 0,
    1,
  );

  // ---- Conversion: yarn purchase on credit + a settled lot ---------------
  console.log("\n--- conversion (job-work) ---");

  const supplier = await db.supplier.create({ data: { name: "Test Yarn Supplier" } });
  const quality = await db.weavingQuality.create({
    data: {
      weavingId: weaving.id,
      name: "63 inch",
      tanaMetersPerBag: 500,
      banaMetersPerBag: 0,
      doraMetersPerBag: 0,
      conversionCommissionPercent: 1.0,
      checkryPaisaPerMeterX1000: 150_000, // Rs 1.5/m
      overheadPaisaPerMeter: 500, // Rs 5/m
    },
  });

  // 20 bags @ Rs 40,000/bag, 500 m/bag -> 10,000 est. meters, on credit.
  const purchaseComputed = computeYarnPurchase({
    bags: 20,
    ratePaisaPerBag: 4_000_000,
    metersPerBag: 500,
  });
  check("yarn purchase amount", purchaseComputed.amountPaisa, 80_000_000); // Rs 800,000
  check("yarn purchase est. meters", purchaseComputed.estMeters, 10_000);
  check("yarn purchase cost/m", purchaseComputed.costPaisaPerMeter, 8_000); // Rs 80/m

  const purchase = await db.$transaction(async (tx) => {
    const created = await tx.yarnPurchase.create({
      data: {
        qualityId: quality.id,
        date: new Date("2026-02-01"),
        doNo: "DO-1",
        yarnType: "TANA",
        bags: 20,
        ratePaisaPerBag: 4_000_000,
        supplierId: supplier.id,
        metersPerBagUsed: 500,
        amountPaisa: purchaseComputed.amountPaisa,
        estMeters: purchaseComputed.estMeters,
        costPaisaPerMeter: purchaseComputed.costPaisaPerMeter,
      },
    });
    await postYarnPurchase(tx, created, supplier, created.date);
    return created;
  });

  check("stored purchase amount matches computed", purchase.amountPaisa, purchaseComputed.amountPaisa);
  check(
    "supplier credited for the purchase",
    await balanceOf("SUPPLIER", supplier.id, 0),
    -80_000_000, // we owe the supplier
  );

  // Receive 9,000 m back, 200 m rejected, 100 m L/K -> 8,700 m net,
  // settled at Rs 90/m paid to the weaver.
  const lotComputed = computeConversionLot({
    receiveMeters: 9_000,
    rejectionMeters: 200,
    lkMeters: 100,
    ratePaisaPerMeter: 9_000,
    commissionPercent: quality.conversionCommissionPercent,
    checkryPaisaPerMeterX1000: quality.checkryPaisaPerMeterX1000,
    overheadPaisaPerMeter: quality.overheadPaisaPerMeter,
  });
  check("conversion net meters", lotComputed.netMeters, 8_700);
  check("conversion amount (rate x net)", lotComputed.amountPaisa, 78_300_000); // Rs 783,000
  // 1% of Rs 783,000 = Rs 7,830
  check("conversion commission", lotComputed.commissionPaisa, 783_000);
  // Rs 1.5/m x 9,000 m (gross, on RECEIVE not net) = Rs 13,500
  check("conversion checkry (on receive meters, not net)", lotComputed.checkryPaisa, 1_350_000);
  check(
    "conversion final amount owed to weaver",
    lotComputed.finalAmountPaisa,
    78_300_000 - 783_000 - 1_350_000,
  );
  // Rs 5/m x 8,700 m = Rs 43,500
  check("conversion overhead", lotComputed.overheadPaisa, 4_350_000);

  const conversionLot = await db.$transaction(async (tx) => {
    const created = await tx.conversionLot.create({
      data: {
        qualityId: quality.id,
        date: new Date("2026-02-20"),
        billNo: "B-1",
        receiveMeters: 9_000,
        rejectionMeters: 200,
        lkMeters: 100,
        netMeters: lotComputed.netMeters,
        ratePaisaPerMeter: 9_000,
        amountPaisa: lotComputed.amountPaisa,
        commissionPercentUsed: quality.conversionCommissionPercent,
        checkryPaisaPerMeterX1000Used: quality.checkryPaisaPerMeterX1000,
        overheadPaisaPerMeterUsed: quality.overheadPaisaPerMeter,
        commissionPaisa: lotComputed.commissionPaisa,
        checkryPaisa: lotComputed.checkryPaisa,
        finalAmountPaisa: lotComputed.finalAmountPaisa,
        overheadPaisa: lotComputed.overheadPaisa,
      },
    });
    await postConversionLot(tx, created, quality, created.date);
    return created;
  });

  const expectedWeavingCredit = lotComputed.finalAmountPaisa + lotComputed.overheadPaisa;
  check(
    "weaving credited for job-work + overhead",
    await balanceOf("WEAVING", weaving.id, 0),
    -2_750_000 - expectedWeavingCredit, // stacks on the Pakki Parchi credit above
  );

  // Re-saving must reverse the old postings before writing new ones, so the
  // balance never drifts — the same idempotent re-settle pattern deals use.
  await db.$transaction(async (tx) => {
    await unpostSource(tx, { conversionLotId: conversionLot.id, sourceType: "CONVERSION_LOT" });
    await postConversionLot(tx, conversionLot, quality, conversionLot.date);
  });
  check(
    "re-posting the same lot does not double the balance",
    await balanceOf("WEAVING", weaving.id, 0),
    -2_750_000 - expectedWeavingCredit,
  );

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

/**
 * Optional sample data, so the app can be clicked through before real records
 * exist. Creates one weaving, party and broker, a lot, and three deals at the
 * three different lifecycle stages.
 *
 *   npm run db:demo     load it
 *   npm run db:reset    wipe everything and start clean
 *
 * Safe to run more than once: it clears its own previous data first.
 */

import { addDays, subDays } from "date-fns";
import { PrismaBetterSqlite3 } from "@prisma/adapter-better-sqlite3";
import { PrismaClient } from "../src/generated/prisma/client";
import {
  postCashbookToLedger,
  postDispatch,
  postPakkiParchi,
  postSettlement,
} from "../src/lib/posting";
import { meterValuePaisa } from "../src/lib/money";
import { DEFAULT_CHECKRY_PAISA_PER_METER_X1000 } from "../src/lib/rates";

process.loadEnvFile();
const url = process.env.DATABASE_URL;
if (!url) throw new Error("DATABASE_URL is required.");

const db = new PrismaClient({ adapter: new PrismaBetterSqlite3({ url }) });
const today = new Date();

async function main() {
  // Start from a clean slate so re-running doesn't stack duplicate balances.
  await db.ledgerEntry.deleteMany();
  await db.cashbookEntry.deleteMany();
  await db.pakkiParchi.deleteMany();
  await db.deal.deleteMany();
  await db.lot.deleteMany();
  await db.weaving.deleteMany();
  await db.party.deleteMany();
  await db.broker.deleteMany();
  await db.auditLog.deleteMany();

  const settings = await db.settings.upsert({
    where: { id: "singleton" },
    update: {},
    create: { id: "singleton" },
  });

  const weaving = await db.weaving.create({
    data: {
      name: "Bismillah Weaving",
      contact: "0300-1234567",
      ratePerMeterPaisa: 5500, // Rs 55.00 / m paid to the loom
    },
  });
  const weaving2 = await db.weaving.create({
    data: { name: "Al-Noor Looms", contact: "0321-7654321", ratePerMeterPaisa: 5200 },
  });

  const party = await db.party.create({
    data: {
      name: "Karachi Textile Traders",
      address: "Shop 14, Cloth Market, M.A. Jinnah Road, Karachi",
      phone: "021-32412345",
    },
  });
  const party2 = await db.party.create({
    data: {
      name: "Faisalabad Fabric House",
      address: "Plot 8, Sargodha Road, Faisalabad",
      phone: "041-2556677",
    },
  });

  const broker = await db.broker.create({
    data: { name: "Rashid Brothers", phone: "0333-4455667" },
  });

  const lot1 = await makeLot(weaving.id, "L-0001", 12, 60, 10, 72, 1200, 30);
  const lot2 = await makeLot(weaving.id, "L-0002", 8, 55, 8, 58, 800, 10);
  const lot3 = await makeLot(weaving2.id, "L-0001", 15, 50, 12, 64, 1500, 20);

  // 1. A deal still inside its cycle, part-paid.
  await dispatch({
    dealNo: "D-0001",
    lot: lot1,
    weavingName: weaving.name,
    partyId: party.id,
    daysAgo: 5,
    meters: 500,
    ratePaisa: 11000, // Rs 110 / m
    advancePaisa: 2_000_000, // Rs 20,000
    cycleDays: settings.settlementCycleDays,
  });

  // 2. A deal past its 15-day window and settled but not yet billed.
  const d2 = await dispatch({
    dealNo: "D-0002",
    lot: lot2,
    weavingName: weaving.name,
    partyId: party2.id,
    daysAgo: 18,
    meters: 600,
    ratePaisa: 10500,
    advancePaisa: 3_000_000,
    cycleDays: settings.settlementCycleDays,
  });
  await settle(d2.id, 25, broker.id, subDays(today, 3), settings.commissionPercent);

  // 3. A fully closed deal, with its Pakki Parchi issued.
  const d3 = await dispatch({
    dealNo: "D-0003",
    lot: lot3,
    weavingName: weaving2.name,
    partyId: party.id,
    daysAgo: 40,
    meters: 900,
    ratePaisa: 9800,
    advancePaisa: 4_000_000,
    cycleDays: settings.settlementCycleDays,
  });
  await settle(d3.id, 40, broker.id, subDays(today, 25), settings.commissionPercent);
  await close(d3.id, subDays(today, 24));

  console.log("Demo data loaded: 2 weavings, 2 parties, 1 broker, 3 lots, 3 deals.");
}

async function makeLot(
  weavingId: string,
  lotNo: string,
  warpBags: number,
  warpWeight: number,
  weftBags: number,
  weftWeight: number,
  readyMeters: number,
  daysAgo: number,
) {
  return db.lot.create({
    data: {
      weavingId,
      lotNo,
      date: subDays(today, daysAgo),
      warpBags,
      warpWeight,
      warpMeters: warpBags * warpWeight,
      weftBags,
      weftWeight,
      weftMeters: weftBags * weftWeight,
      readyMeters,
    },
  });
}

async function dispatch(input: {
  dealNo: string;
  lot: { id: string; lotNo: string };
  weavingName: string;
  partyId: string;
  daysAgo: number;
  meters: number;
  ratePaisa: number;
  advancePaisa: number;
  cycleDays: number;
}) {
  const dispatchDate = subDays(today, input.daysAgo);

  return db.$transaction(async (tx) => {
    const deal = await tx.deal.create({
      data: {
        dealNo: input.dealNo,
        lotId: input.lot.id,
        partyId: input.partyId,
        dispatchDate,
        dispatchMeters: input.meters,
        ratePaisa: input.ratePaisa,
        dueDate: addDays(dispatchDate, input.cycleDays),
      },
    });

    await postDispatch(tx, deal, {
      lotNo: input.lot.lotNo,
      weavingName: input.weavingName,
    });

    if (input.advancePaisa > 0) {
      const cash = await tx.cashbookEntry.create({
        data: {
          date: dispatchDate,
          type: "RECEIPT",
          amountPaisa: input.advancePaisa,
          narration: `${deal.dealNo} · advance against dispatch`,
          category: "ADVANCE",
          systemGenerated: true,
          partyId: input.partyId,
          dealId: deal.id,
        },
      });
      await postCashbookToLedger(tx, cash);
    }

    return deal;
  });
}

async function settle(
  dealId: string,
  rejectionMeters: number,
  brokerId: string,
  settledAt: Date,
  commissionPercent: number,
) {
  await db.$transaction(async (tx) => {
    const deal = await tx.deal.update({
      where: { id: dealId },
      data: {
        rejectionMeters,
        brokerId,
        settledAt,
        status: "SETTLED",
        commissionPercentUsed: commissionPercent,
        checkryPaisaPerMeterX1000: DEFAULT_CHECKRY_PAISA_PER_METER_X1000,
      },
    });

    const result = await postSettlement(
      tx,
      deal,
      {
        commissionPercent,
        checkryPaisaPerMeterX1000: DEFAULT_CHECKRY_PAISA_PER_METER_X1000,
      },
      settledAt,
    );

    await tx.deal.update({
      where: { id: dealId },
      data: {
        commissionPaisa: result.commissionPaisa,
        checkryPaisa: result.checkryPaisa,
      },
    });
  });
}

/** Pays off the balance, issues the bill and closes the deal. */
async function close(dealId: string, issueDate: Date) {
  await db.$transaction(async (tx) => {
    const deal = await tx.deal.findUniqueOrThrow({
      where: { id: dealId },
      include: { party: true, lot: { include: { weaving: true } } },
    });

    const rows = await tx.ledgerEntry.aggregate({
      where: { deletedAt: null, accountType: "PARTY", dealId },
      _sum: { debitPaisa: true, creditPaisa: true },
    });
    const outstanding =
      (rows._sum.debitPaisa ?? 0) - (rows._sum.creditPaisa ?? 0);

    let closingPaymentId: string | null = null;
    if (outstanding > 0) {
      const cash = await tx.cashbookEntry.create({
        data: {
          date: issueDate,
          type: "RECEIPT",
          amountPaisa: outstanding,
          narration: `${deal.dealNo} · final payment`,
          category: "PAKKI_PARCHI",
          systemGenerated: true,
          partyId: deal.partyId,
          dealId,
        },
      });
      closingPaymentId = cash.id;
      await postCashbookToLedger(tx, cash);
    }

    const { netMeters } = await postPakkiParchi(
      tx,
      deal,
      deal.lot.weaving,
      issueDate,
    );

    const parchi = await tx.pakkiParchi.create({
      data: {
        parchiNo: "PP-0001",
        issueDate,
        dealId,
        partyNameSnapshot: deal.party.name,
        partyAddressSnapshot: deal.party.address,
        weavingNameSnapshot: deal.lot.weaving.name,
        lotNoSnapshot: deal.lot.lotNo,
        netMeters,
        ratePaisa: deal.ratePaisa,
        amountPaisa: meterValuePaisa(netMeters, deal.ratePaisa),
      },
    });

    // The bill exists only now, so the closing payment is linked to it here.
    if (closingPaymentId) {
      await tx.cashbookEntry.update({
        where: { id: closingPaymentId },
        data: { pakkiParchiId: parchi.id },
      });
    }

    await tx.deal.update({ where: { id: dealId }, data: { status: "CLOSED" } });
  });
}

main()
  .catch((error) => {
    console.error(error);
    process.exitCode = 1;
  })
  .finally(async () => {
    await db.$disconnect();
  });

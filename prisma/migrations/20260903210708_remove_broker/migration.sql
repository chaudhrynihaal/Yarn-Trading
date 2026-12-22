-- Remove the Broker entity entirely.
--
-- Commission and checkry stay on Deal as plain descriptive figures (no longer
-- paid to any tracked counterparty), so those columns are untouched.
--
-- Ledger rows with accountType = 'BROKER' have no home in the new schema —
-- they are deleted explicitly here, before the column drop, so nothing is
-- left orphaned with a dangling accountType and no party/weaving to belong to.
DELETE FROM "LedgerEntry" WHERE "accountType" = 'BROKER';

-- DropIndex
DROP INDEX "Broker_deletedAt_idx";

-- DropTable
PRAGMA foreign_keys=off;
DROP TABLE "Broker";
PRAGMA foreign_keys=on;

-- RedefineTables
PRAGMA defer_foreign_keys=ON;
PRAGMA foreign_keys=OFF;
CREATE TABLE "new_CashbookEntry" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "date" DATETIME NOT NULL,
    "type" TEXT NOT NULL,
    "category" TEXT NOT NULL DEFAULT 'OTHER_RECEIPT',
    "amountPaisa" INTEGER NOT NULL,
    "narration" TEXT NOT NULL DEFAULT '',
    "partyId" TEXT,
    "weavingId" TEXT,
    "dealId" TEXT,
    "pakkiParchiId" TEXT,
    "systemGenerated" BOOLEAN NOT NULL DEFAULT false,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" DATETIME NOT NULL,
    "deletedAt" DATETIME,
    CONSTRAINT "CashbookEntry_partyId_fkey" FOREIGN KEY ("partyId") REFERENCES "Party" ("id") ON DELETE SET NULL ON UPDATE CASCADE,
    CONSTRAINT "CashbookEntry_weavingId_fkey" FOREIGN KEY ("weavingId") REFERENCES "Weaving" ("id") ON DELETE SET NULL ON UPDATE CASCADE,
    CONSTRAINT "CashbookEntry_dealId_fkey" FOREIGN KEY ("dealId") REFERENCES "Deal" ("id") ON DELETE SET NULL ON UPDATE CASCADE,
    CONSTRAINT "CashbookEntry_pakkiParchiId_fkey" FOREIGN KEY ("pakkiParchiId") REFERENCES "PakkiParchi" ("id") ON DELETE SET NULL ON UPDATE CASCADE
);
INSERT INTO "new_CashbookEntry" ("amountPaisa", "category", "createdAt", "date", "dealId", "deletedAt", "id", "narration", "pakkiParchiId", "partyId", "systemGenerated", "type", "updatedAt", "weavingId") SELECT "amountPaisa", "category", "createdAt", "date", "dealId", "deletedAt", "id", "narration", "pakkiParchiId", "partyId", "systemGenerated", "type", "updatedAt", "weavingId" FROM "CashbookEntry";
DROP TABLE "CashbookEntry";
ALTER TABLE "new_CashbookEntry" RENAME TO "CashbookEntry";
CREATE INDEX "CashbookEntry_date_deletedAt_idx" ON "CashbookEntry"("date", "deletedAt");
CREATE INDEX "CashbookEntry_category_deletedAt_idx" ON "CashbookEntry"("category", "deletedAt");
CREATE INDEX "CashbookEntry_deletedAt_idx" ON "CashbookEntry"("deletedAt");
CREATE TABLE "new_Deal" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "dealNo" TEXT NOT NULL,
    "lotId" TEXT NOT NULL,
    "partyId" TEXT NOT NULL,
    "dispatchDate" DATETIME NOT NULL,
    "dispatchMeters" REAL NOT NULL,
    "ratePaisa" INTEGER NOT NULL,
    "dueDate" DATETIME NOT NULL,
    "rejectionMeters" REAL NOT NULL DEFAULT 0,
    "settledAt" DATETIME,
    "commissionPercentUsed" REAL,
    "checkryPaisaPerMeterX1000" INTEGER,
    "commissionPaisa" INTEGER NOT NULL DEFAULT 0,
    "checkryPaisa" INTEGER NOT NULL DEFAULT 0,
    "status" TEXT NOT NULL DEFAULT 'DISPATCHED',
    "notes" TEXT NOT NULL DEFAULT '',
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" DATETIME NOT NULL,
    "deletedAt" DATETIME,
    CONSTRAINT "Deal_lotId_fkey" FOREIGN KEY ("lotId") REFERENCES "Lot" ("id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "Deal_partyId_fkey" FOREIGN KEY ("partyId") REFERENCES "Party" ("id") ON DELETE RESTRICT ON UPDATE CASCADE
);
INSERT INTO "new_Deal" ("checkryPaisa", "checkryPaisaPerMeterX1000", "commissionPaisa", "commissionPercentUsed", "createdAt", "dealNo", "deletedAt", "dispatchDate", "dispatchMeters", "dueDate", "id", "lotId", "notes", "partyId", "ratePaisa", "rejectionMeters", "settledAt", "status", "updatedAt") SELECT "checkryPaisa", "checkryPaisaPerMeterX1000", "commissionPaisa", "commissionPercentUsed", "createdAt", "dealNo", "deletedAt", "dispatchDate", "dispatchMeters", "dueDate", "id", "lotId", "notes", "partyId", "ratePaisa", "rejectionMeters", "settledAt", "status", "updatedAt" FROM "Deal";
DROP TABLE "Deal";
ALTER TABLE "new_Deal" RENAME TO "Deal";
CREATE UNIQUE INDEX "Deal_dealNo_key" ON "Deal"("dealNo");
CREATE INDEX "Deal_partyId_deletedAt_idx" ON "Deal"("partyId", "deletedAt");
CREATE INDEX "Deal_status_dueDate_idx" ON "Deal"("status", "dueDate");
CREATE INDEX "Deal_deletedAt_idx" ON "Deal"("deletedAt");
CREATE TABLE "new_LedgerEntry" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "date" DATETIME NOT NULL,
    "accountType" TEXT NOT NULL,
    "partyId" TEXT,
    "weavingId" TEXT,
    "debitPaisa" INTEGER NOT NULL DEFAULT 0,
    "creditPaisa" INTEGER NOT NULL DEFAULT 0,
    "narration" TEXT NOT NULL DEFAULT '',
    "sourceType" TEXT NOT NULL,
    "cashbookEntryId" TEXT,
    "dealId" TEXT,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" DATETIME NOT NULL,
    "deletedAt" DATETIME,
    CONSTRAINT "LedgerEntry_partyId_fkey" FOREIGN KEY ("partyId") REFERENCES "Party" ("id") ON DELETE SET NULL ON UPDATE CASCADE,
    CONSTRAINT "LedgerEntry_weavingId_fkey" FOREIGN KEY ("weavingId") REFERENCES "Weaving" ("id") ON DELETE SET NULL ON UPDATE CASCADE,
    CONSTRAINT "LedgerEntry_cashbookEntryId_fkey" FOREIGN KEY ("cashbookEntryId") REFERENCES "CashbookEntry" ("id") ON DELETE SET NULL ON UPDATE CASCADE,
    CONSTRAINT "LedgerEntry_dealId_fkey" FOREIGN KEY ("dealId") REFERENCES "Deal" ("id") ON DELETE SET NULL ON UPDATE CASCADE
);
INSERT INTO "new_LedgerEntry" ("accountType", "cashbookEntryId", "createdAt", "creditPaisa", "date", "dealId", "debitPaisa", "deletedAt", "id", "narration", "partyId", "sourceType", "updatedAt", "weavingId") SELECT "accountType", "cashbookEntryId", "createdAt", "creditPaisa", "date", "dealId", "debitPaisa", "deletedAt", "id", "narration", "partyId", "sourceType", "updatedAt", "weavingId" FROM "LedgerEntry";
DROP TABLE "LedgerEntry";
ALTER TABLE "new_LedgerEntry" RENAME TO "LedgerEntry";
CREATE INDEX "LedgerEntry_accountType_date_idx" ON "LedgerEntry"("accountType", "date");
CREATE INDEX "LedgerEntry_partyId_deletedAt_idx" ON "LedgerEntry"("partyId", "deletedAt");
CREATE INDEX "LedgerEntry_weavingId_deletedAt_idx" ON "LedgerEntry"("weavingId", "deletedAt");
PRAGMA foreign_keys=ON;
PRAGMA defer_foreign_keys=OFF;

-- CreateTable
CREATE TABLE "Supplier" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "name" TEXT NOT NULL,
    "contact" TEXT NOT NULL DEFAULT '',
    "address" TEXT NOT NULL DEFAULT '',
    "notes" TEXT NOT NULL DEFAULT '',
    "openingBalancePaisa" INTEGER NOT NULL DEFAULT 0,
    "openingBalanceDate" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "isArchived" BOOLEAN NOT NULL DEFAULT false,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" DATETIME NOT NULL,
    "deletedAt" DATETIME
);

-- CreateTable
CREATE TABLE "WeavingQuality" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "weavingId" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "tanaMetersPerBag" REAL NOT NULL DEFAULT 0,
    "banaMetersPerBag" REAL NOT NULL DEFAULT 0,
    "doraMetersPerBag" REAL NOT NULL DEFAULT 0,
    "conversionCommissionPercent" REAL NOT NULL DEFAULT 1.0,
    "checkryPaisaPerMeterX1000" INTEGER NOT NULL DEFAULT 0,
    "overheadPaisaPerMeter" INTEGER NOT NULL DEFAULT 0,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" DATETIME NOT NULL,
    "deletedAt" DATETIME,
    CONSTRAINT "WeavingQuality_weavingId_fkey" FOREIGN KEY ("weavingId") REFERENCES "Weaving" ("id") ON DELETE RESTRICT ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "YarnPurchase" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "qualityId" TEXT NOT NULL,
    "date" DATETIME NOT NULL,
    "doNo" TEXT NOT NULL DEFAULT '',
    "yarnType" TEXT NOT NULL,
    "bags" REAL NOT NULL,
    "ratePaisaPerBag" INTEGER NOT NULL,
    "supplierId" TEXT,
    "metersPerBagUsed" REAL NOT NULL,
    "amountPaisa" INTEGER NOT NULL,
    "estMeters" REAL NOT NULL,
    "costPaisaPerMeter" INTEGER NOT NULL,
    "notes" TEXT NOT NULL DEFAULT '',
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" DATETIME NOT NULL,
    "deletedAt" DATETIME,
    CONSTRAINT "YarnPurchase_qualityId_fkey" FOREIGN KEY ("qualityId") REFERENCES "WeavingQuality" ("id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "YarnPurchase_supplierId_fkey" FOREIGN KEY ("supplierId") REFERENCES "Supplier" ("id") ON DELETE SET NULL ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "ConversionLot" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "qualityId" TEXT NOT NULL,
    "date" DATETIME NOT NULL,
    "billNo" TEXT NOT NULL DEFAULT '',
    "receiveMeters" REAL NOT NULL,
    "rejectionMeters" REAL NOT NULL DEFAULT 0,
    "lkMeters" REAL NOT NULL DEFAULT 0,
    "netMeters" REAL NOT NULL,
    "ratePaisaPerMeter" INTEGER NOT NULL,
    "amountPaisa" INTEGER NOT NULL,
    "commissionPercentUsed" REAL NOT NULL,
    "checkryPaisaPerMeterX1000Used" INTEGER NOT NULL,
    "overheadPaisaPerMeterUsed" INTEGER NOT NULL,
    "commissionPaisa" INTEGER NOT NULL,
    "checkryPaisa" INTEGER NOT NULL,
    "finalAmountPaisa" INTEGER NOT NULL,
    "overheadPaisa" INTEGER NOT NULL,
    "notes" TEXT NOT NULL DEFAULT '',
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" DATETIME NOT NULL,
    "deletedAt" DATETIME,
    CONSTRAINT "ConversionLot_qualityId_fkey" FOREIGN KEY ("qualityId") REFERENCES "WeavingQuality" ("id") ON DELETE RESTRICT ON UPDATE CASCADE
);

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
    "supplierId" TEXT,
    "dealId" TEXT,
    "pakkiParchiId" TEXT,
    "systemGenerated" BOOLEAN NOT NULL DEFAULT false,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" DATETIME NOT NULL,
    "deletedAt" DATETIME,
    CONSTRAINT "CashbookEntry_partyId_fkey" FOREIGN KEY ("partyId") REFERENCES "Party" ("id") ON DELETE SET NULL ON UPDATE CASCADE,
    CONSTRAINT "CashbookEntry_weavingId_fkey" FOREIGN KEY ("weavingId") REFERENCES "Weaving" ("id") ON DELETE SET NULL ON UPDATE CASCADE,
    CONSTRAINT "CashbookEntry_supplierId_fkey" FOREIGN KEY ("supplierId") REFERENCES "Supplier" ("id") ON DELETE SET NULL ON UPDATE CASCADE,
    CONSTRAINT "CashbookEntry_dealId_fkey" FOREIGN KEY ("dealId") REFERENCES "Deal" ("id") ON DELETE SET NULL ON UPDATE CASCADE,
    CONSTRAINT "CashbookEntry_pakkiParchiId_fkey" FOREIGN KEY ("pakkiParchiId") REFERENCES "PakkiParchi" ("id") ON DELETE SET NULL ON UPDATE CASCADE
);
INSERT INTO "new_CashbookEntry" ("amountPaisa", "category", "createdAt", "date", "dealId", "deletedAt", "id", "narration", "pakkiParchiId", "partyId", "systemGenerated", "type", "updatedAt", "weavingId") SELECT "amountPaisa", "category", "createdAt", "date", "dealId", "deletedAt", "id", "narration", "pakkiParchiId", "partyId", "systemGenerated", "type", "updatedAt", "weavingId" FROM "CashbookEntry";
DROP TABLE "CashbookEntry";
ALTER TABLE "new_CashbookEntry" RENAME TO "CashbookEntry";
CREATE INDEX "CashbookEntry_date_deletedAt_idx" ON "CashbookEntry"("date", "deletedAt");
CREATE INDEX "CashbookEntry_category_deletedAt_idx" ON "CashbookEntry"("category", "deletedAt");
CREATE INDEX "CashbookEntry_deletedAt_idx" ON "CashbookEntry"("deletedAt");
CREATE TABLE "new_LedgerEntry" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "date" DATETIME NOT NULL,
    "accountType" TEXT NOT NULL,
    "partyId" TEXT,
    "weavingId" TEXT,
    "supplierId" TEXT,
    "debitPaisa" INTEGER NOT NULL DEFAULT 0,
    "creditPaisa" INTEGER NOT NULL DEFAULT 0,
    "narration" TEXT NOT NULL DEFAULT '',
    "sourceType" TEXT NOT NULL,
    "cashbookEntryId" TEXT,
    "dealId" TEXT,
    "conversionLotId" TEXT,
    "yarnPurchaseId" TEXT,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" DATETIME NOT NULL,
    "deletedAt" DATETIME,
    CONSTRAINT "LedgerEntry_partyId_fkey" FOREIGN KEY ("partyId") REFERENCES "Party" ("id") ON DELETE SET NULL ON UPDATE CASCADE,
    CONSTRAINT "LedgerEntry_weavingId_fkey" FOREIGN KEY ("weavingId") REFERENCES "Weaving" ("id") ON DELETE SET NULL ON UPDATE CASCADE,
    CONSTRAINT "LedgerEntry_supplierId_fkey" FOREIGN KEY ("supplierId") REFERENCES "Supplier" ("id") ON DELETE SET NULL ON UPDATE CASCADE,
    CONSTRAINT "LedgerEntry_cashbookEntryId_fkey" FOREIGN KEY ("cashbookEntryId") REFERENCES "CashbookEntry" ("id") ON DELETE SET NULL ON UPDATE CASCADE,
    CONSTRAINT "LedgerEntry_dealId_fkey" FOREIGN KEY ("dealId") REFERENCES "Deal" ("id") ON DELETE SET NULL ON UPDATE CASCADE,
    CONSTRAINT "LedgerEntry_conversionLotId_fkey" FOREIGN KEY ("conversionLotId") REFERENCES "ConversionLot" ("id") ON DELETE SET NULL ON UPDATE CASCADE,
    CONSTRAINT "LedgerEntry_yarnPurchaseId_fkey" FOREIGN KEY ("yarnPurchaseId") REFERENCES "YarnPurchase" ("id") ON DELETE SET NULL ON UPDATE CASCADE
);
INSERT INTO "new_LedgerEntry" ("accountType", "cashbookEntryId", "createdAt", "creditPaisa", "date", "dealId", "debitPaisa", "deletedAt", "id", "narration", "partyId", "sourceType", "updatedAt", "weavingId") SELECT "accountType", "cashbookEntryId", "createdAt", "creditPaisa", "date", "dealId", "debitPaisa", "deletedAt", "id", "narration", "partyId", "sourceType", "updatedAt", "weavingId" FROM "LedgerEntry";
DROP TABLE "LedgerEntry";
ALTER TABLE "new_LedgerEntry" RENAME TO "LedgerEntry";
CREATE INDEX "LedgerEntry_accountType_date_idx" ON "LedgerEntry"("accountType", "date");
CREATE INDEX "LedgerEntry_partyId_deletedAt_idx" ON "LedgerEntry"("partyId", "deletedAt");
CREATE INDEX "LedgerEntry_weavingId_deletedAt_idx" ON "LedgerEntry"("weavingId", "deletedAt");
CREATE INDEX "LedgerEntry_supplierId_deletedAt_idx" ON "LedgerEntry"("supplierId", "deletedAt");
PRAGMA foreign_keys=ON;
PRAGMA defer_foreign_keys=OFF;

-- CreateIndex
CREATE INDEX "Supplier_deletedAt_idx" ON "Supplier"("deletedAt");

-- CreateIndex
CREATE INDEX "WeavingQuality_weavingId_deletedAt_idx" ON "WeavingQuality"("weavingId", "deletedAt");

-- CreateIndex
CREATE UNIQUE INDEX "WeavingQuality_weavingId_name_key" ON "WeavingQuality"("weavingId", "name");

-- CreateIndex
CREATE INDEX "YarnPurchase_qualityId_deletedAt_idx" ON "YarnPurchase"("qualityId", "deletedAt");

-- CreateIndex
CREATE INDEX "YarnPurchase_qualityId_yarnType_deletedAt_idx" ON "YarnPurchase"("qualityId", "yarnType", "deletedAt");

-- CreateIndex
CREATE INDEX "ConversionLot_qualityId_deletedAt_idx" ON "ConversionLot"("qualityId", "deletedAt");


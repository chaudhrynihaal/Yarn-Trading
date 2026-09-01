-- CreateTable
CREATE TABLE "User" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "username" TEXT NOT NULL,
    "passwordHash" TEXT NOT NULL,
    "displayName" TEXT NOT NULL,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" DATETIME NOT NULL
);

-- CreateTable
CREATE TABLE "Settings" (
    "id" TEXT NOT NULL PRIMARY KEY DEFAULT 'singleton',
    "businessName" TEXT NOT NULL DEFAULT 'ALI SAPNA FABRICS',
    "businessAddress" TEXT NOT NULL DEFAULT '',
    "businessPhone" TEXT NOT NULL DEFAULT '',
    "businessEmail" TEXT NOT NULL DEFAULT '',
    "commissionPercent" REAL NOT NULL DEFAULT 1.0,
    "checkryPaisaPerMeter" INTEGER NOT NULL DEFAULT 2,
    "settlementCycleDays" INTEGER NOT NULL DEFAULT 15,
    "reminderFlagDays" INTEGER NOT NULL DEFAULT 7,
    "updatedAt" DATETIME NOT NULL
);

-- CreateTable
CREATE TABLE "Weaving" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "name" TEXT NOT NULL,
    "contact" TEXT NOT NULL DEFAULT '',
    "address" TEXT NOT NULL DEFAULT '',
    "notes" TEXT NOT NULL DEFAULT '',
    "ratePerMeterPaisa" INTEGER NOT NULL DEFAULT 0,
    "openingBalancePaisa" INTEGER NOT NULL DEFAULT 0,
    "openingBalanceDate" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "isArchived" BOOLEAN NOT NULL DEFAULT false,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" DATETIME NOT NULL,
    "deletedAt" DATETIME
);

-- CreateTable
CREATE TABLE "Party" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "name" TEXT NOT NULL,
    "address" TEXT NOT NULL DEFAULT '',
    "phone" TEXT NOT NULL DEFAULT '',
    "notes" TEXT NOT NULL DEFAULT '',
    "openingBalancePaisa" INTEGER NOT NULL DEFAULT 0,
    "openingBalanceDate" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "activeOverride" BOOLEAN,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" DATETIME NOT NULL,
    "deletedAt" DATETIME
);

-- CreateTable
CREATE TABLE "Broker" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "name" TEXT NOT NULL,
    "phone" TEXT NOT NULL DEFAULT '',
    "notes" TEXT NOT NULL DEFAULT '',
    "openingBalancePaisa" INTEGER NOT NULL DEFAULT 0,
    "openingBalanceDate" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "isArchived" BOOLEAN NOT NULL DEFAULT false,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" DATETIME NOT NULL,
    "deletedAt" DATETIME
);

-- CreateTable
CREATE TABLE "Lot" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "weavingId" TEXT NOT NULL,
    "lotNo" TEXT NOT NULL,
    "date" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "warpBags" REAL NOT NULL DEFAULT 0,
    "warpWeight" REAL NOT NULL DEFAULT 0,
    "weftBags" REAL NOT NULL DEFAULT 0,
    "weftWeight" REAL NOT NULL DEFAULT 0,
    "warpMeters" REAL NOT NULL DEFAULT 0,
    "weftMeters" REAL NOT NULL DEFAULT 0,
    "readyMeters" REAL NOT NULL DEFAULT 0,
    "notes" TEXT NOT NULL DEFAULT '',
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" DATETIME NOT NULL,
    "deletedAt" DATETIME,
    CONSTRAINT "Lot_weavingId_fkey" FOREIGN KEY ("weavingId") REFERENCES "Weaving" ("id") ON DELETE RESTRICT ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "Deal" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "dealNo" TEXT NOT NULL,
    "lotId" TEXT NOT NULL,
    "partyId" TEXT NOT NULL,
    "brokerId" TEXT,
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
    CONSTRAINT "Deal_partyId_fkey" FOREIGN KEY ("partyId") REFERENCES "Party" ("id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "Deal_brokerId_fkey" FOREIGN KEY ("brokerId") REFERENCES "Broker" ("id") ON DELETE SET NULL ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "PakkiParchi" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "parchiNo" TEXT NOT NULL,
    "issueDate" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "dealId" TEXT NOT NULL,
    "partyNameSnapshot" TEXT NOT NULL,
    "partyAddressSnapshot" TEXT NOT NULL,
    "weavingNameSnapshot" TEXT NOT NULL,
    "lotNoSnapshot" TEXT NOT NULL,
    "netMeters" REAL NOT NULL,
    "ratePaisa" INTEGER NOT NULL,
    "amountPaisa" INTEGER NOT NULL,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" DATETIME NOT NULL,
    "deletedAt" DATETIME,
    CONSTRAINT "PakkiParchi_dealId_fkey" FOREIGN KEY ("dealId") REFERENCES "Deal" ("id") ON DELETE RESTRICT ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "CashbookEntry" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "date" DATETIME NOT NULL,
    "type" TEXT NOT NULL,
    "amountPaisa" INTEGER NOT NULL,
    "narration" TEXT NOT NULL DEFAULT '',
    "partyId" TEXT,
    "weavingId" TEXT,
    "brokerId" TEXT,
    "dealId" TEXT,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" DATETIME NOT NULL,
    "deletedAt" DATETIME,
    CONSTRAINT "CashbookEntry_partyId_fkey" FOREIGN KEY ("partyId") REFERENCES "Party" ("id") ON DELETE SET NULL ON UPDATE CASCADE,
    CONSTRAINT "CashbookEntry_weavingId_fkey" FOREIGN KEY ("weavingId") REFERENCES "Weaving" ("id") ON DELETE SET NULL ON UPDATE CASCADE,
    CONSTRAINT "CashbookEntry_brokerId_fkey" FOREIGN KEY ("brokerId") REFERENCES "Broker" ("id") ON DELETE SET NULL ON UPDATE CASCADE,
    CONSTRAINT "CashbookEntry_dealId_fkey" FOREIGN KEY ("dealId") REFERENCES "Deal" ("id") ON DELETE SET NULL ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "LedgerEntry" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "date" DATETIME NOT NULL,
    "accountType" TEXT NOT NULL,
    "partyId" TEXT,
    "weavingId" TEXT,
    "brokerId" TEXT,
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
    CONSTRAINT "LedgerEntry_brokerId_fkey" FOREIGN KEY ("brokerId") REFERENCES "Broker" ("id") ON DELETE SET NULL ON UPDATE CASCADE,
    CONSTRAINT "LedgerEntry_cashbookEntryId_fkey" FOREIGN KEY ("cashbookEntryId") REFERENCES "CashbookEntry" ("id") ON DELETE SET NULL ON UPDATE CASCADE,
    CONSTRAINT "LedgerEntry_dealId_fkey" FOREIGN KEY ("dealId") REFERENCES "Deal" ("id") ON DELETE SET NULL ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "AuditLog" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "entityType" TEXT NOT NULL,
    "entityId" TEXT NOT NULL,
    "action" TEXT NOT NULL,
    "beforeJson" TEXT,
    "afterJson" TEXT,
    "summary" TEXT NOT NULL DEFAULT '',
    "userId" TEXT,
    "at" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "AuditLog_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User" ("id") ON DELETE SET NULL ON UPDATE CASCADE
);

-- CreateIndex
CREATE UNIQUE INDEX "User_username_key" ON "User"("username");

-- CreateIndex
CREATE INDEX "Weaving_deletedAt_idx" ON "Weaving"("deletedAt");

-- CreateIndex
CREATE INDEX "Party_deletedAt_idx" ON "Party"("deletedAt");

-- CreateIndex
CREATE INDEX "Broker_deletedAt_idx" ON "Broker"("deletedAt");

-- CreateIndex
CREATE INDEX "Lot_weavingId_deletedAt_idx" ON "Lot"("weavingId", "deletedAt");

-- CreateIndex
CREATE UNIQUE INDEX "Lot_weavingId_lotNo_key" ON "Lot"("weavingId", "lotNo");

-- CreateIndex
CREATE UNIQUE INDEX "Deal_dealNo_key" ON "Deal"("dealNo");

-- CreateIndex
CREATE INDEX "Deal_partyId_deletedAt_idx" ON "Deal"("partyId", "deletedAt");

-- CreateIndex
CREATE INDEX "Deal_status_dueDate_idx" ON "Deal"("status", "dueDate");

-- CreateIndex
CREATE INDEX "Deal_deletedAt_idx" ON "Deal"("deletedAt");

-- CreateIndex
CREATE UNIQUE INDEX "PakkiParchi_parchiNo_key" ON "PakkiParchi"("parchiNo");

-- CreateIndex
CREATE UNIQUE INDEX "PakkiParchi_dealId_key" ON "PakkiParchi"("dealId");

-- CreateIndex
CREATE INDEX "CashbookEntry_date_deletedAt_idx" ON "CashbookEntry"("date", "deletedAt");

-- CreateIndex
CREATE INDEX "CashbookEntry_deletedAt_idx" ON "CashbookEntry"("deletedAt");

-- CreateIndex
CREATE INDEX "LedgerEntry_accountType_date_idx" ON "LedgerEntry"("accountType", "date");

-- CreateIndex
CREATE INDEX "LedgerEntry_partyId_deletedAt_idx" ON "LedgerEntry"("partyId", "deletedAt");

-- CreateIndex
CREATE INDEX "LedgerEntry_weavingId_deletedAt_idx" ON "LedgerEntry"("weavingId", "deletedAt");

-- CreateIndex
CREATE INDEX "LedgerEntry_brokerId_deletedAt_idx" ON "LedgerEntry"("brokerId", "deletedAt");

-- CreateIndex
CREATE INDEX "AuditLog_entityType_entityId_idx" ON "AuditLog"("entityType", "entityId");

-- CreateIndex
CREATE INDEX "AuditLog_at_idx" ON "AuditLog"("at");

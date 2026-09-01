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
    "brokerId" TEXT,
    "dealId" TEXT,
    "pakkiParchiId" TEXT,
    "systemGenerated" BOOLEAN NOT NULL DEFAULT false,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" DATETIME NOT NULL,
    "deletedAt" DATETIME,
    CONSTRAINT "CashbookEntry_partyId_fkey" FOREIGN KEY ("partyId") REFERENCES "Party" ("id") ON DELETE SET NULL ON UPDATE CASCADE,
    CONSTRAINT "CashbookEntry_weavingId_fkey" FOREIGN KEY ("weavingId") REFERENCES "Weaving" ("id") ON DELETE SET NULL ON UPDATE CASCADE,
    CONSTRAINT "CashbookEntry_brokerId_fkey" FOREIGN KEY ("brokerId") REFERENCES "Broker" ("id") ON DELETE SET NULL ON UPDATE CASCADE,
    CONSTRAINT "CashbookEntry_dealId_fkey" FOREIGN KEY ("dealId") REFERENCES "Deal" ("id") ON DELETE SET NULL ON UPDATE CASCADE,
    CONSTRAINT "CashbookEntry_pakkiParchiId_fkey" FOREIGN KEY ("pakkiParchiId") REFERENCES "PakkiParchi" ("id") ON DELETE SET NULL ON UPDATE CASCADE
);
INSERT INTO "new_CashbookEntry" ("amountPaisa", "brokerId", "category", "createdAt", "date", "dealId", "deletedAt", "id", "narration", "pakkiParchiId", "partyId", "type", "updatedAt", "weavingId") SELECT "amountPaisa", "brokerId", "category", "createdAt", "date", "dealId", "deletedAt", "id", "narration", "pakkiParchiId", "partyId", "type", "updatedAt", "weavingId" FROM "CashbookEntry";
DROP TABLE "CashbookEntry";
ALTER TABLE "new_CashbookEntry" RENAME TO "CashbookEntry";
CREATE INDEX "CashbookEntry_date_deletedAt_idx" ON "CashbookEntry"("date", "deletedAt");
CREATE INDEX "CashbookEntry_category_deletedAt_idx" ON "CashbookEntry"("category", "deletedAt");
CREATE INDEX "CashbookEntry_deletedAt_idx" ON "CashbookEntry"("deletedAt");
PRAGMA foreign_keys=ON;
PRAGMA defer_foreign_keys=OFF;

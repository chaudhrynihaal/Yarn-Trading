import { PrismaBetterSqlite3 } from "@prisma/adapter-better-sqlite3";
import { PrismaClient } from "@/generated/prisma/client";

// Single shared Prisma client. In development Next.js hot-reloads modules on
// every edit, which would otherwise open a new connection pool each time, so
// the instance is cached on globalThis.
//
// TO MOVE TO POSTGRESQL: swap PrismaBetterSqlite3 for PrismaPg from
// @prisma/adapter-pg. See the checklist in prisma.config.ts.

const globalForPrisma = globalThis as unknown as {
  prisma: PrismaClient | undefined;
};

function createClient() {
  const url = process.env.DATABASE_URL;
  if (!url) {
    throw new Error("DATABASE_URL is not set — copy .env.example to .env");
  }
  return new PrismaClient({
    adapter: new PrismaBetterSqlite3({ url }),
  });
}

export const db = globalForPrisma.prisma ?? createClient();

if (process.env.NODE_ENV !== "production") {
  globalForPrisma.prisma = db;
}

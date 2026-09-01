import path from "node:path";
import { defineConfig } from "prisma/config";

// Prisma 7 reads the migration-engine connection from here rather than from
// schema.prisma. The runtime connection is separate — it goes through the
// driver adapter in src/lib/db.ts.
//
// TO MOVE TO POSTGRESQL:
//   1. npm install @prisma/adapter-pg
//   2. change `provider` to "postgresql" in prisma/schema.prisma
//   3. swap the adapter in src/lib/db.ts for PrismaPg
//   4. point DATABASE_URL at the server, then: npx prisma migrate dev

export default defineConfig({
  schema: path.join("prisma", "schema.prisma"),
  datasource: {
    url: process.env.DATABASE_URL ?? "file:./dev.db",
  },
  migrations: {
    path: path.join("prisma", "migrations"),
    seed: "tsx prisma/seed.ts",
  },
});

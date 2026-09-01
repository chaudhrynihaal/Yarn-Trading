import bcrypt from "bcryptjs";
import { PrismaBetterSqlite3 } from "@prisma/adapter-better-sqlite3";
import { PrismaClient } from "../src/generated/prisma/client";

// `tsx` does not read .env on its own the way the Prisma CLI does.
try {
  process.loadEnvFile();
} catch {
  // .env is optional if the variables are already exported in the shell.
}

const url = process.env.DATABASE_URL;
if (!url) {
  throw new Error("DATABASE_URL is not set — copy .env.example to .env");
}

const db = new PrismaClient({ adapter: new PrismaBetterSqlite3({ url }) });

async function main() {
  // --- Settings singleton -------------------------------------------------
  const settings = await db.settings.upsert({
    where: { id: "singleton" },
    update: {},
    create: {
      id: "singleton",
      businessName: "ALI SAPNA FABRICS",
      // Letterhead details are filled in from the app's Settings page once the
      // client supplies the real address, phone and logo.
      businessAddress: "",
      businessPhone: "",
      businessEmail: "",
    },
  });
  console.log(`Settings ready for "${settings.businessName}".`);

  // --- Owner account ------------------------------------------------------
  const username = process.env.OWNER_USERNAME || "owner";
  const password = process.env.OWNER_PASSWORD;

  if (!password) {
    throw new Error(
      "OWNER_PASSWORD is not set — add it to .env before seeding the owner account.",
    );
  }

  const existing = await db.user.findUnique({ where: { username } });
  if (existing) {
    console.log(`Owner account "${username}" already exists — left untouched.`);
    return;
  }

  await db.user.create({
    data: {
      username,
      displayName: "Owner",
      passwordHash: await bcrypt.hash(password, 12),
    },
  });
  console.log(`Owner account "${username}" created.`);
}

main()
  .catch((error) => {
    console.error(error);
    process.exitCode = 1;
  })
  .finally(async () => {
    await db.$disconnect();
  });

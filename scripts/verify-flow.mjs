/**
 * Runner for the deal-lifecycle verification.
 *
 * Builds a throwaway database from the current migrations, runs the scenario
 * against it, then deletes it — so the check never touches dev data and always
 * starts from a known-empty state.
 *
 * Sets DATABASE_URL itself rather than relying on shell syntax, which differs
 * between PowerShell, cmd and sh.
 */

import { spawnSync } from "node:child_process";
import { rmSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const here = path.dirname(fileURLToPath(import.meta.url));
const root = path.join(here, "..");
const dbFile = path.join(root, "verify.db");
const env = { ...process.env, DATABASE_URL: "file:./verify.db" };

function run(command, args) {
  const result = spawnSync(command, args, {
    cwd: root,
    env,
    stdio: "inherit",
    shell: process.platform === "win32",
  });
  return result.status ?? 1;
}

function cleanup() {
  for (const suffix of ["", "-journal", "-wal", "-shm"]) {
    rmSync(`${dbFile}${suffix}`, { force: true });
  }
}

cleanup();

let code = run("npx", ["prisma", "migrate", "deploy"]);
if (code === 0) {
  code = run("npx", [
    "tsx",
    // Resolves the `server-only` package to its server build, which the
    // posting and ledger modules import.
    "--conditions=react-server",
    "scripts/verify-flow.mts",
  ]);
}

cleanup();
process.exit(code);

import { spawn } from "node:child_process";
import { mkdirSync } from "node:fs";
import path from "node:path";

// Supabase Free has no automatic backups. Run this from a machine that has
// pg_dump installed (Postgres 15+ client) and keep the dump somewhere else.
//   npm run backup
const dbUrl = process.env.SUPABASE_DB_URL;

if (!dbUrl) {
  console.error("SUPABASE_DB_URL is not set. Copy the Supavisor connection string from Supabase into .env.local.");
  process.exit(1);
}

const outDir = path.join(process.cwd(), "backups");
mkdirSync(outDir, { recursive: true });

const stamp = new Date().toISOString().replace(/[:.]/g, "-").slice(0, 19);
const file = path.join(outDir, `school-portal-${stamp}.dump`);

console.log(`Writing ${file}`);

const child = spawn("pg_dump", ["--no-owner", "--no-privileges", "-Fc", "-f", file, dbUrl], {
  stdio: "inherit",
});

child.on("error", (err) => {
  if (err.code === "ENOENT") {
    console.error("pg_dump was not found on PATH. Install the Postgres client tools, then run this again.");
  } else {
    console.error(err.message);
  }
  process.exit(1);
});

child.on("exit", (code) => {
  if (code === 0) {
    console.log(`Backup complete: ${file}`);
    console.log("Restore with: pg_restore --clean --no-owner -d \"$SUPABASE_DB_URL\" <file>");
  }
  process.exit(code ?? 1);
});

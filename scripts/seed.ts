import { readFileSync, existsSync, rmSync } from "fs";
import path from "path";

function loadEnvFile(): void {
  const file = path.join(process.cwd(), ".env");
  if (!existsSync(file)) return;
  for (const line of readFileSync(file, "utf8").split("\n")) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith("#")) continue;
    const eq = trimmed.indexOf("=");
    if (eq === -1) continue;
    const key = trimmed.slice(0, eq).trim();
    let value = trimmed.slice(eq + 1).trim();
    if ((value.startsWith('"') && value.endsWith('"')) || (value.startsWith("'") && value.endsWith("'"))) {
      value = value.slice(1, -1);
    }
    if (process.env[key] === undefined) process.env[key] = value;
  }
}

loadEnvFile();

if (process.env.SEED_DEMO !== "1") {
  console.error("Set SEED_DEMO=1 to load sample data. The database was not erased.");
  process.exit(1);
}

const appUrl = process.env.APP_URL || "http://localhost:3000";
if (!/localhost|127\.0\.0\.1/.test(appUrl)) {
  console.error("Refusing to erase a database when APP_URL is not localhost.");
  process.exit(1);
}

if (process.env.DATABASE_URL) {
  console.error("Refusing to erase a hosted database.");
  process.exit(1);
}

const { databasePath, resetDb } = await import("../src/lib/db");
const { bootstrap } = await import("../src/lib/bootstrap");

const file = databasePath();
await resetDb();
for (const suffix of ["", "-wal", "-shm"]) {
  rmSync(`${file}${suffix}`, { force: true });
}
await bootstrap({ demo: true });
console.log("Sample academy data is ready.");
console.log(`Owner: ${process.env.SEED_ADMIN_EMAIL || "corey@wichita.golf"}`);
console.log("Sample family: maria.alvarez@example.com");

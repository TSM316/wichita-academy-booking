import { mkdtempSync } from "fs";
import { tmpdir } from "os";
import path from "path";
import { resetDb } from "../src/lib/db";
import { bootstrap } from "../src/lib/bootstrap";
import { setClockForTests } from "../src/lib/time";
import { resetSyncQueueForTests } from "../src/lib/google/sync";

process.env.VITEST = "1";
process.env.APP_SECRET = "test-secret-please-change";
process.env.BCRYPT_ROUNDS = "4";

const dir = mkdtempSync(path.join(tmpdir(), "academy-test-"));
let n = 0;

export async function freshDatabase(): Promise<void> {
  process.env.VITEST = "1";
  process.env.APP_SECRET = "test-secret-please-change";
  process.env.APP_URL = "http://localhost:3000";
  process.env.SEED_DEMO = "0";
  process.env.BCRYPT_ROUNDS = "4";
  process.env.SEED_ADMIN_EMAIL = "corey@wichita.golf";
  process.env.SEED_ADMIN_PASSWORD = "test-admin-password";
  process.env.DATABASE_PATH = path.join(dir, `t-${++n}.db`);
  delete process.env.GOOGLE_CLIENT_ID;
  delete process.env.GOOGLE_CLIENT_SECRET;
  delete process.env.GOOGLE_CALENDAR_HINT;
  delete process.env.SMTP_URL;
  delete process.env.DATABASE_URL;
  delete process.env.CURSOR_APP_ID;
  delete process.env.RENDER;
  delete process.env.RENDER_SERVICE_ID;
  delete process.env.RENDER_EXTERNAL_URL;
  setClockForTests(null);
  resetSyncQueueForTests();
  await resetDb();
  await bootstrap({ demo: false });
}

export const MORNING = new Date("2026-12-17T16:00:00.000Z");

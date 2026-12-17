import { createRequire } from "node:module";
import { readFileSync } from "fs";
import { tmpdir } from "os";
import path from "path";
import { afterEach, expect, it } from "vitest";
import { GET } from "../src/app/healthz/route";
import { bootstrap } from "../src/lib/bootstrap";
import { resetDb } from "../src/lib/db";
import {
  applyPostgresMigrations,
  hostedApp,
  isUniqueConstraint,
  migratePostgres,
  postgresMigrationStatements,
  postgresPoolConfig,
  postgresSchemaSql,
  rewritePlaceholders,
  sqlGet,
  storageKind,
} from "../src/lib/sql";

const require = createRequire(import.meta.url);
const ConnectionParameters = require("pg/lib/connection-parameters") as new (config: object) => {
  ssl?: { rejectUnauthorized?: boolean } | boolean;
  host?: string;
};

const saved = {
  DATABASE_URL: process.env.DATABASE_URL,
  CURSOR_APP_ID: process.env.CURSOR_APP_ID,
  RENDER: process.env.RENDER,
  RENDER_SERVICE_ID: process.env.RENDER_SERVICE_ID,
  RENDER_EXTERNAL_URL: process.env.RENDER_EXTERNAL_URL,
  PGSSLMODE: process.env.PGSSLMODE,
  SEED_ADMIN_PASSWORD: process.env.SEED_ADMIN_PASSWORD,
  APP_SECRET: process.env.APP_SECRET,
  DATABASE_PATH: process.env.DATABASE_PATH,
};

function restore(name: keyof typeof saved): void {
  const value = saved[name];
  if (value === undefined) delete process.env[name];
  else process.env[name] = value;
}

afterEach(async () => {
  for (const name of Object.keys(saved) as (keyof typeof saved)[]) restore(name);
  await resetDb();
});

it("keeps the local file database only when the host has not provided Postgres", () => {
  delete process.env.DATABASE_URL;
  delete process.env.CURSOR_APP_ID;
  delete process.env.RENDER;
  delete process.env.RENDER_SERVICE_ID;
  expect(storageKind()).toBe("sqlite");
  expect(hostedApp()).toBe(false);
});

it("uses Postgres when the host provides DATABASE_URL", () => {
  process.env.DATABASE_URL = "postgres://academy:academy@localhost:5432/academy";
  process.env.CURSOR_APP_ID = "app_test";
  expect(storageKind()).toBe("postgres");
  expect(hostedApp()).toBe(true);
});

it("refuses to start the hosted app on a local file when Postgres is missing", async () => {
  delete process.env.DATABASE_URL;
  process.env.CURSOR_APP_ID = "app_test";
  expect(() => storageKind()).toThrow(/DATABASE_URL/);
  await expect(sqlGet("SELECT 1")).rejects.toThrow(/DATABASE_URL/);
});

it("numbers Postgres placeholders and recognizes both unique-constraint codes", () => {
  expect(rewritePlaceholders("SELECT * FROM bookings WHERE bay_id = ? AND slot_date = ? AND start_hour = ?")).toBe(
    "SELECT * FROM bookings WHERE bay_id = $1 AND slot_date = $2 AND start_hour = $3",
  );
  expect(isUniqueConstraint({ code: "23505" })).toBe(true);
  expect(isUniqueConstraint({ code: "SQLITE_CONSTRAINT_UNIQUE" })).toBe(true);
  expect(isUniqueConstraint({ code: "22P02" })).toBe(false);
  expect(isUniqueConstraint(new Error("no"))).toBe(false);
});

it("declares a durable Postgres database and an idempotent migration", () => {
  const root = path.join(__dirname, "..");
  const app = JSON.parse(readFileSync(path.join(root, "cursor-app.json"), "utf8")) as { database?: string };
  expect(app.database).toBe("postgres");
  const sql = postgresSchemaSql();
  const file = readFileSync(path.join(root, "migrations", "001_init.sql"), "utf8");
  expect(sql).toBe(file);
  expect(file).toContain("CREATE TABLE IF NOT EXISTS bookings");
  expect(file).toContain("CREATE UNIQUE INDEX IF NOT EXISTS bookings_one_active_slot");
  expect(file).toContain("WHERE status <> 'canceled'");
  expect(file.toLowerCase()).not.toContain("collate");
  expect(file).not.toContain("ChangeMeNow");
  expect(file).not.toContain("PracticeBay");
  for (const statement of file.split(";").map((part) => part.trim()).filter(Boolean)) {
    expect(statement).toMatch(/CREATE (TABLE|UNIQUE INDEX|INDEX) IF NOT EXISTS/);
  }
});

it("does not keep an owner password in the app", () => {
  const source = readFileSync(path.join(__dirname, "../src/lib/bootstrap.ts"), "utf8");
  expect(source).not.toContain("ChangeMeNow-316");
  expect(source).not.toContain("PracticeBay-316");
});

it("will not start until APP_SECRET is set", async () => {
  delete process.env.APP_SECRET;
  await expect(bootstrap({ demo: false })).rejects.toThrow(/APP_SECRET/);
});

it("will not create the owner until SEED_ADMIN_PASSWORD is set", async () => {
  delete process.env.SEED_ADMIN_PASSWORD;
  process.env.DATABASE_PATH = path.join(tmpdir(), `academy-missing-password-${Date.now()}.db`);
  await resetDb();
  await expect(bootstrap({ demo: false })).rejects.toThrow(/SEED_ADMIN_PASSWORD/);
});

it("refuses a Render start that has no Neon database", async () => {
  delete process.env.DATABASE_URL;
  delete process.env.CURSOR_APP_ID;
  process.env.RENDER = "true";
  expect(hostedApp()).toBe(true);
  expect(() => storageKind()).toThrow(/DATABASE_URL/);
  await expect(migratePostgres()).rejects.toThrow(/DATABASE_URL/);
});

it("skips startup migrations on a computer that is using the local file", async () => {
  delete process.env.DATABASE_URL;
  delete process.env.CURSOR_APP_ID;
  delete process.env.RENDER;
  delete process.env.RENDER_SERVICE_ID;
  await expect(migratePostgres()).resolves.toBeUndefined();
});

it("runs the startup migration twice without changing the statements", async () => {
  const ran: string[] = [];
  const run = async (sql: string) => {
    ran.push(sql);
  };
  await applyPostgresMigrations(run);
  const first = [...ran];
  await applyPostgresMigrations(run);
  expect(first.length).toBeGreaterThan(0);
  expect(ran).toEqual([...first, ...first]);
  for (const statement of first) expect(statement).toMatch(/\bIF NOT EXISTS\b/);
  expect(() => postgresMigrationStatements("CREATE TABLE bookings (id TEXT);")).toThrow(/idempotent/);
});

it("turns a Neon connection string into a TLS config node-postgres will keep", () => {
  delete process.env.PGSSLMODE;
  const pooled =
    "postgresql://neondb_owner:secret@ep-cool-darkness-123456-pooler.us-east-2.aws.neon.tech/neondb?sslmode=require&channel_binding=require";
  const direct =
    "postgresql://neondb_owner:secret@ep-cool-darkness-123456.us-east-2.aws.neon.tech/neondb?sslmode=require";
  const pooledConfig = postgresPoolConfig(pooled, false);
  const directConfig = postgresPoolConfig(direct, false);
  expect(pooledConfig.connectionString).toBe(
    "postgresql://neondb_owner:secret@ep-cool-darkness-123456-pooler.us-east-2.aws.neon.tech/neondb",
  );
  expect(pooledConfig.ssl).toEqual({ rejectUnauthorized: false });
  expect(directConfig.connectionString).not.toContain("sslmode");
  expect(directConfig.ssl).toEqual({ rejectUnauthorized: false });

  const pooledParams = new ConnectionParameters(pooledConfig);
  const directParams = new ConnectionParameters(directConfig);
  expect(pooledParams.host).toContain("-pooler.");
  expect(pooledParams.ssl).toEqual({ rejectUnauthorized: false });
  expect(directParams.host).toBe("ep-cool-darkness-123456.us-east-2.aws.neon.tech");
  expect(directParams.ssl).toEqual({ rejectUnauthorized: false });

  const required = postgresPoolConfig("postgres://academy:academy@db.internal:5432/academy?sslmode=require", false);
  expect(required.connectionString).toBe("postgres://academy:academy@db.internal:5432/academy");
  expect(new ConnectionParameters(required).ssl).toEqual({ rejectUnauthorized: false });

  const local = postgresPoolConfig("postgres://academy:academy@localhost:5432/academy", false);
  expect(local.ssl).toBeUndefined();
  expect(local.connectionString).toBe("postgres://academy:academy@localhost:5432/academy");
  expect(new ConnectionParameters(local).ssl).toBeFalsy();

  const kept = postgresPoolConfig(
    "postgresql://u:p@ep-pooler.aws.neon.tech/neondb?sslmode=require&application_name=academy",
    false,
  );
  expect(kept.connectionString).toBe("postgresql://u:p@ep-pooler.aws.neon.tech/neondb?application_name=academy");
});

it("answers the Render health check without opening the database", async () => {
  const response = GET();
  expect(response.status).toBe(200);
  expect(await response.text()).toBe("ok");
});

it("describes a free Render web service and no Render database", () => {
  const root = path.join(__dirname, "..");
  const blueprint = readFileSync(path.join(root, "render.yaml"), "utf8");
  const start = readFileSync(path.join(root, "scripts/start.mts"), "utf8");
  const pkg = JSON.parse(readFileSync(path.join(root, "package.json"), "utf8")) as {
    scripts: { start: string; build: string };
    engines: { node: string };
  };
  expect(blueprint).toContain("plan: free");
  expect(blueprint).toContain("autoDeploy: true");
  expect(blueprint).toContain("healthCheckPath: /healthz");
  expect(blueprint).toContain("buildCommand: npm ci --include=dev && npm run build");
  expect(blueprint).toContain("startCommand: npm start");
  expect(blueprint).toContain('value: "0"');
  expect(blueprint).toContain("value: ftwichitaacademy@gmail.com");
  for (const key of ["DATABASE_URL", "APP_SECRET", "SEED_ADMIN_PASSWORD", "APP_URL", "GOOGLE_CLIENT_ID", "GOOGLE_CLIENT_SECRET"]) {
    expect(blueprint).toContain(`key: ${key}`);
    expect(blueprint).toMatch(new RegExp(`key: ${key}\\n\\s+sync: false`));
  }
  expect(blueprint).not.toMatch(/^\s*databases:/m);
  expect(blueprint).not.toContain("fromDatabase");
  expect(blueprint).not.toContain("type: pserv");
  expect(pkg.scripts.build).toBe("next build");
  expect(pkg.scripts.start).toContain("scripts/start.mts");
  expect(pkg.engines.node).toBe(">=20");
  expect(start).toContain('process.env.PORT || 3000');
  expect(start).toContain('"0.0.0.0"');
  expect(start).toContain("--hostname");
  expect(start).toContain("migratePostgres");
});

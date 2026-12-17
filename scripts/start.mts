import { spawn } from "node:child_process";
import { createRequire } from "node:module";
import { migratePostgres } from "../src/lib/sql.ts";

const require = createRequire(import.meta.url);
const nextBin = require.resolve("next/dist/bin/next");
const port = String(process.env.PORT || 3000);
const hostname = "0.0.0.0";

await migratePostgres();

const child = spawn(process.execPath, [nextBin, "start", "--hostname", hostname, "--port", port], {
  stdio: "inherit",
  env: process.env,
});

let finished = false;
function finish(code: number): void {
  if (finished) return;
  finished = true;
  process.exit(code);
}

child.on("error", (error) => {
  console.error(error);
  finish(1);
});

for (const signal of ["SIGTERM", "SIGINT"] as const) {
  process.on(signal, () => {
    child.kill(signal);
  });
}

child.on("exit", (code, signal) => {
  if (signal) finish(1);
  else finish(code ?? 0);
});

import { beforeEach } from "vitest";
import { freshDatabase } from "./fresh";
import { settleSync } from "../src/lib/google/sync";

beforeEach(async () => {
  await settleSync();
  await freshDatabase();
});

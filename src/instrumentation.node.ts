import { bootstrap } from "./lib/bootstrap";
import { startSyncLoop } from "./lib/google/sync";

export async function registerNode(): Promise<void> {
  await bootstrap({ demo: process.env.SEED_DEMO === "1" });
  startSyncLoop();
}

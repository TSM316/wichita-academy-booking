import { decryptString } from "../crypto";
import {
  flagDirty,
  getBooking,
  getGoogleConnection,
  getSync,
  listBookingsWithSync,
  listDirtyDue,
  markAllDirty,
  saveGoogleConnection,
  saveSyncError,
  saveSyncSuccess,
  saveSyncWaiting,
  setGoogleMessage,
} from "../repo";
import { summaryValues } from "../reports";
import { sheetStatus } from "../status";
import { now } from "../time";
import type { GoogleConnection } from "../types";
import { bookingSheetValues, calendarEventFor } from "./payload";
import { createGoogleRest, GoogleRequestError, type GoogleRest } from "./rest";

let testApi: GoogleRest | undefined;
let chain: Promise<void> = Promise.resolve();
const inflight = new Set<Promise<void>>();
let draining = false;
let runAgain = false;
let loopStarted = false;

export function setGoogleApiForTests(api: GoogleRest | undefined): void {
  testApi = api;
}

export function resetSyncQueueForTests(): void {
  chain = Promise.resolve();
  inflight.clear();
  testApi = undefined;
  draining = false;
  runAgain = false;
}

export function scheduleGoogleSync(bookingId: string): void {
  const job = chain.then(async () => {
    await flagDirty(bookingId, now().toISOString());
    await drainAllDue();
  });
  track(job);
}

export function queueFullSync(): void {
  const job = chain.then(async () => {
    await markAllDirty(now().toISOString());
    await drainAllDue();
  });
  track(job);
}

function track(job: Promise<void>): void {
  chain = job.then(
    () => undefined,
    (error) => {
      if (process.env.VITEST !== "1") console.error("Could not schedule Google sync", error);
    },
  );
  inflight.add(job);
  void job.finally(() => inflight.delete(job));
  if (process.env.VITEST === "1") return;
  void import("next/server")
    .then(({ after }) => {
      try {
        after(() => job);
      } catch {
        // Outside a request the promise still runs in this process.
      }
    })
    .catch(() => undefined);
}

export async function settleSync(): Promise<void> {
  for (let i = 0; i < 25; i += 1) {
    if (inflight.size === 0) return;
    await Promise.allSettled([...inflight]);
  }
}

export async function drainAllDue(): Promise<void> {
  if (draining) {
    runAgain = true;
    return;
  }
  draining = true;
  try {
    do {
      runAgain = false;
      await drainBody();
    } while (runAgain);
  } finally {
    draining = false;
  }
}

export function googleApiFor(connection: GoogleConnection): GoogleRest {
  if (testApi) return testApi;
  if (!connection.refreshTokenEnc) throw new Error("Google is not connected.");
  return createGoogleRest({
    clientId: process.env.GOOGLE_CLIENT_ID || "",
    clientSecret: process.env.GOOGLE_CLIENT_SECRET || "",
    refreshToken: decryptString(connection.refreshTokenEnc),
  });
}

export function startSyncLoop(): void {
  if (process.env.VITEST === "1" || process.env.CURSOR_APP_ID || loopStarted) return;
  const marker = globalThis as typeof globalThis & { __academySync?: boolean };
  if (marker.__academySync) return;
  marker.__academySync = true;
  loopStarted = true;
  const timer = setInterval(() => {
    void drainAllDue().catch((error) => console.error("Google sync loop", error));
  }, 60_000);
  timer.unref?.();
}

async function sweep(at: Date): Promise<void> {
  const iso = at.toISOString();
  for (const { booking, sync } of await listBookingsWithSync()) {
    const want = sheetStatus(booking.status, booking.date, booking.startHour, at);
    if (sync?.syncedSheetStatus === want) continue;
    if (sync?.dirty && sync.nextAttemptAt && sync.nextAttemptAt > iso) continue;
    await flagDirty(booking.id, iso);
  }
}

async function drainBody(): Promise<void> {
  const at = now();
  const connection = await getGoogleConnection();
  if (!connection || connection.status !== "connected" || !connection.refreshTokenEnc || !connection.spreadsheetId) {
    await saveSyncWaiting(at.toISOString());
    return;
  }
  let api: GoogleRest;
  try {
    api = googleApiFor(connection);
  } catch (error) {
    await setGoogleMessage(
      "needs_reconnect",
      error instanceof Error ? error.message : "Google needs to be connected again.",
      at.toISOString(),
    );
    return;
  }
  await sweep(at);
  const ids = await listDirtyDue(now().toISOString());
  let ok = 0;
  for (const id of ids) {
    if (await syncOne(id, api)) ok += 1;
    if ((await getGoogleConnection())?.status === "needs_reconnect") return;
  }
  for (const id of await listDirtyDue(now().toISOString())) {
    if (await syncOne(id, api)) ok += 1;
  }
  const latest = await getGoogleConnection();
  if (!latest?.spreadsheetId || latest.status !== "connected") return;
  if (ok > 0 || latest.summaryDirty) {
    try {
      await api.replaceSummary(latest.spreadsheetId, await summaryValues(now()));
      await setGoogleMessage("connected", "", now().toISOString(), false);
    } catch (error) {
      const message = error instanceof Error ? error.message : "The summary tab will refresh on the next try.";
      await setGoogleMessage("connected", message, now().toISOString(), true);
    }
  }
}

async function syncOne(bookingId: string, api: GoogleRest): Promise<boolean> {
  const booking = await getBooking(bookingId);
  const sync = await getSync(bookingId);
  const connection = await getGoogleConnection();
  if (!booking || !sync?.dirty || !connection?.spreadsheetId) return false;
  const at = now();
  if (sync.nextAttemptAt && sync.nextAttemptAt > at.toISOString()) return false;
  const seenUpdatedAt = booking.updatedAt;
  const sheet = bookingSheetValues(booking, at);
  try {
    await api.upsertBookingRow(connection.spreadsheetId, sheet.values);
    let eventId = sync.calendarEventId;
    if (booking.status === "canceled") {
      if (eventId && connection.calendarId) {
        await api.deleteEvent(connection.calendarId, eventId);
      }
      eventId = null;
    } else if (connection.calendarId) {
      const event = calendarEventFor(booking, at);
      if (eventId) {
        try {
          await api.updateEvent(connection.calendarId, eventId, event);
        } catch (error) {
          if (error instanceof GoogleRequestError && error.status === 404) {
            eventId = await api.createEvent(connection.calendarId, event);
          } else {
            throw error;
          }
        }
      } else {
        eventId = await api.createEvent(connection.calendarId, event);
      }
    }
    const latest = await getBooking(bookingId);
    if (!latest || latest.updatedAt !== seenUpdatedAt) {
      await flagDirty(bookingId, now().toISOString());
      return false;
    }
    await saveSyncSuccess({
      bookingId,
      atIso: now().toISOString(),
      calendarEventId: eventId,
      syncedSheetStatus: sheet.status,
    });
    return true;
  } catch (error) {
    if (error instanceof GoogleRequestError && error.status === 404) {
      try {
        const created = await api.createTrackingSpreadsheet();
        const current = await getGoogleConnection();
        if (current) {
          await saveGoogleConnection({
            ...current,
            spreadsheetId: created.id,
            spreadsheetUrl: created.url,
            updatedAt: now().toISOString(),
          });
        }
        await flagDirty(bookingId, now().toISOString());
        return false;
      } catch {
        // Fall through and record the original failure.
      }
    }
    const attempts = sync.attempts + 1;
    const delaySeconds = Math.min(6 * 60 * 60, 30 * 2 ** Math.min(attempts, 8));
    await saveSyncError({
      bookingId,
      atIso: now().toISOString(),
      attempts,
      message: error instanceof Error ? error.message : "Google update failed.",
      nextAttemptAt: new Date(now().getTime() + delaySeconds * 1000).toISOString(),
    });
    if (error instanceof GoogleRequestError && (error.status === 401 || error.body.includes("invalid_grant"))) {
      await setGoogleMessage(
        "needs_reconnect",
        "Google needs to be connected again. Tap Connect Google. Bookings are still saved here.",
        now().toISOString(),
      );
    }
    return false;
  }
}

export async function retryAllNow(): Promise<void> {
  const { sqlRun } = await import("../sql");
  await sqlRun(`UPDATE booking_sync SET next_attempt_at = NULL, dirty = 1, state = 'pending'`);
  await drainAllDue();
}

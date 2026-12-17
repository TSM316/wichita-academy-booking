import { encryptString, decryptString } from "../crypto";
import {
  clearEventIds,
  getGoogleConnection,
  listCalendarEventIds,
  saveGoogleConnection,
} from "../repo";
import { now } from "../time";
import type { Result } from "../types";
import { exchangeAuthCode, createGoogleRest } from "./rest";
import { googleApiFor, queueFullSync } from "./sync";

function fail(code: string, error: string): Result<never> {
  return { ok: false, code, error };
}

export async function finishGoogleConnect(code: string, origin?: string): Promise<Result<{ email: string }>> {
  const clientId = process.env.GOOGLE_CLIENT_ID || "";
  const clientSecret = process.env.GOOGLE_CLIENT_SECRET || "";
  const tokens = await exchangeAuthCode(code, fetch, origin);
  const existing = await getGoogleConnection();
  const refreshToken = tokens.refreshToken || (existing?.refreshTokenEnc ? decryptString(existing.refreshTokenEnc) : "");
  if (!refreshToken) {
    return fail("google-config", "Google did not return a saved sign-in. Tap Connect Google again.");
  }
  const api = createGoogleRest({ clientId, clientSecret, refreshToken });
  const email = await api.getAccountEmail();
  const sameAccount = existing?.email === email;
  let spreadsheetId = sameAccount ? existing?.spreadsheetId ?? null : null;
  let spreadsheetUrl = sameAccount ? existing?.spreadsheetUrl ?? null : null;
  const calendarId = sameAccount ? existing?.calendarId ?? null : null;
  const calendarSummary = sameAccount ? existing?.calendarSummary ?? null : null;
  if (!spreadsheetId) {
    const sheet = await api.createTrackingSpreadsheet();
    spreadsheetId = sheet.id;
    spreadsheetUrl = sheet.url;
  }
  const at = now().toISOString();
  await saveGoogleConnection({
    refreshTokenEnc: encryptString(refreshToken),
    email,
    spreadsheetId,
    spreadsheetUrl,
    calendarId,
    calendarSummary,
    status: "connected",
    statusMessage: "",
    summaryDirty: true,
    connectedAt: sameAccount ? existing?.connectedAt ?? at : at,
    updatedAt: at,
  });
  queueFullSync();
  return { ok: true, email };
}

export async function selectCalendar(calendarId: string): Promise<Result<{ summary: string }>> {
  const connection = await getGoogleConnection();
  if (!connection || connection.status === "disconnected" || !connection.refreshTokenEnc) {
    return fail("google-config", "Connect Google first.");
  }
  const api = googleApiFor(connection);
  const list = await api.listCalendars();
  const found = list.find((calendar) => calendar.id === calendarId);
  if (!found) return fail("calendar", "Choose a calendar from the list.");
  if (connection.calendarId && connection.calendarId !== found.id) {
    for (const event of await listCalendarEventIds()) {
      try {
        await api.deleteEvent(connection.calendarId, event.eventId);
      } catch {
        // The old calendar may already be gone. New events are created on the calendar you pick.
      }
    }
    await clearEventIds();
  }
  const current = (await getGoogleConnection()) ?? connection;
  await saveGoogleConnection({
    ...current,
    calendarId: found.id,
    calendarSummary: found.summary,
    status: "connected",
    statusMessage: "",
    updatedAt: now().toISOString(),
  });
  queueFullSync();
  return { ok: true, summary: found.summary };
}

import { BOOKING_HEADERS, TRACKING_SHEET_TITLE } from "../constants";
import { redirectUri } from "./oauth";
import type { CalendarChoice, CalendarEventBody } from "./payload";

export class GoogleRequestError extends Error {
  status: number;
  body: string;

  constructor(status: number, body: string) {
    super(googleErrorMessage(status, body));
    this.name = "GoogleRequestError";
    this.status = status;
    this.body = body.slice(0, 800);
  }
}

export function googleErrorMessage(status: number, body: string): string {
  if (body.includes("invalid_grant")) return "Google needs to be connected again.";
  if (status === 404) return "Google could not find the sheet or the calendar event.";
  if (status === 403) return "Google refused the update. Turn on the Sheets API and the Calendar API in Google Cloud.";
  if (status === 0) return "Google could not be reached.";
  return `Google returned an error (${status}).`;
}

export type GoogleRest = {
  getAccountEmail(): Promise<string>;
  createTrackingSpreadsheet(): Promise<{ id: string; url: string }>;
  upsertBookingRow(spreadsheetId: string, values: string[]): Promise<void>;
  replaceSummary(spreadsheetId: string, table: string[][]): Promise<void>;
  listCalendars(): Promise<CalendarChoice[]>;
  createEvent(calendarId: string, event: CalendarEventBody): Promise<string>;
  updateEvent(calendarId: string, eventId: string, event: CalendarEventBody): Promise<void>;
  deleteEvent(calendarId: string, eventId: string): Promise<void>;
};

type FetchLike = typeof fetch;

export function createGoogleRest(options: {
  clientId: string;
  clientSecret: string;
  refreshToken: string;
  fetchImpl?: FetchLike;
}): GoogleRest {
  const fetchImpl = options.fetchImpl ?? fetch;
  let token: { value: string; expires: number } | null = null;

  async function raw(url: string, init: RequestInit, auth: boolean): Promise<Response> {
    const headers = new Headers(init.headers);
    if (auth) headers.set("Authorization", `Bearer ${await accessToken()}`);
    try {
      return await fetchImpl(url, { ...init, headers, signal: AbortSignal.timeout(20000) });
    } catch (error) {
      throw new GoogleRequestError(0, error instanceof Error ? error.message : "network");
    }
  }

  async function request(url: string, init: RequestInit, auth = true): Promise<Response> {
    const response = await raw(url, init, auth);
    if (!response.ok) {
      const body = await response.text();
      throw new GoogleRequestError(response.status, body);
    }
    return response;
  }

  async function accessToken(): Promise<string> {
    if (token && token.expires > Date.now() + 30_000) return token.value;
    const body = new URLSearchParams({
      client_id: options.clientId,
      client_secret: options.clientSecret,
      refresh_token: options.refreshToken,
      grant_type: "refresh_token",
    });
    const response = await request(
      "https://oauth2.googleapis.com/token",
      { method: "POST", headers: { "Content-Type": "application/x-www-form-urlencoded" }, body },
      false,
    );
    const json = (await response.json()) as { access_token?: string; expires_in?: number };
    if (!json.access_token) throw new GoogleRequestError(401, "Google did not return an access token.");
    token = { value: json.access_token, expires: Date.now() + (json.expires_in ?? 3600) * 1000 };
    return token.value;
  }

  async function putValues(spreadsheetId: string, range: string, values: string[][]): Promise<void> {
    const url = `https://sheets.googleapis.com/v4/spreadsheets/${encodeURIComponent(spreadsheetId)}/values/${encodeURIComponent(range)}?valueInputOption=RAW`;
    await request(url, {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ range, majorDimension: "ROWS", values }),
    });
  }

  async function getValues(spreadsheetId: string, range: string): Promise<string[][]> {
    const url = `https://sheets.googleapis.com/v4/spreadsheets/${encodeURIComponent(spreadsheetId)}/values/${encodeURIComponent(range)}`;
    const response = await request(url, { method: "GET" });
    const json = (await response.json()) as { values?: string[][] };
    return json.values ?? [];
  }

  return {
    async getAccountEmail() {
      const response = await request("https://www.googleapis.com/oauth2/v2/userinfo", { method: "GET" });
      const json = (await response.json()) as { email?: string };
      if (!json.email) throw new GoogleRequestError(401, "Google did not share the account email.");
      return json.email;
    },

    async createTrackingSpreadsheet() {
      const response = await request("https://sheets.googleapis.com/v4/spreadsheets", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          properties: { title: TRACKING_SHEET_TITLE },
          sheets: [{ properties: { title: "Bookings" } }, { properties: { title: "Summary" } }],
        }),
      });
      const json = (await response.json()) as { spreadsheetId?: string; spreadsheetUrl?: string };
      if (!json.spreadsheetId) throw new GoogleRequestError(500, "Google did not return a spreadsheet id.");
      await putValues(json.spreadsheetId, "Bookings!A1:L1", [[...BOOKING_HEADERS]]);
      await putValues(json.spreadsheetId, "Summary!A1", [["This tab updates automatically when bookings change."]]);
      return {
        id: json.spreadsheetId,
        url: json.spreadsheetUrl || `https://docs.google.com/spreadsheets/d/${json.spreadsheetId}`,
      };
    },

    async upsertBookingRow(spreadsheetId, values) {
      const column = await getValues(spreadsheetId, "Bookings!A:A");
      const headerOk = column[0]?.[0] === BOOKING_HEADERS[0];
      if (!headerOk) {
        await putValues(spreadsheetId, "Bookings!A1:L1", [[...BOOKING_HEADERS]]);
        await appendRow(spreadsheetId, values);
        return;
      }
      let rowNumber = 0;
      for (let index = 1; index < column.length; index += 1) {
        if (column[index]?.[0] === values[0]) {
          rowNumber = index + 1;
          break;
        }
      }
      if (!rowNumber) await appendRow(spreadsheetId, values);
      else await putValues(spreadsheetId, `Bookings!A${rowNumber}:L${rowNumber}`, [values]);
    },

    async replaceSummary(spreadsheetId, table) {
      const width = Math.max(1, ...table.map((row) => row.length));
      const padded = table.map((row) => {
        const next = row.slice();
        while (next.length < width) next.push("");
        return next;
      });
      const endCol = String.fromCharCode("A".charCodeAt(0) + width - 1);
      const clearUrl = `https://sheets.googleapis.com/v4/spreadsheets/${encodeURIComponent(spreadsheetId)}/values/${encodeURIComponent("Summary!A:Z")}:clear`;
      await request(clearUrl, { method: "POST" });
      await putValues(spreadsheetId, `Summary!A1:${endCol}${Math.max(padded.length, 1)}`, padded);
    },

    async listCalendars() {
      const calendars: CalendarChoice[] = [];
      let pageToken = "";
      for (let page = 0; page < 5; page += 1) {
        const url = new URL("https://www.googleapis.com/calendar/v3/users/me/calendarList");
        url.searchParams.set("maxResults", "250");
        if (pageToken) url.searchParams.set("pageToken", pageToken);
        const response = await request(url.toString(), { method: "GET" });
        const json = (await response.json()) as {
          items?: { id: string; summary?: string; description?: string; primary?: boolean }[];
          nextPageToken?: string;
        };
        for (const item of json.items ?? []) {
          calendars.push({
            id: item.id,
            summary: item.summary || item.id,
            description: item.description || "",
            primary: Boolean(item.primary),
          });
        }
        if (!json.nextPageToken) break;
        pageToken = json.nextPageToken;
      }
      return calendars;
    },

    async createEvent(calendarId, event) {
      const url = `https://www.googleapis.com/calendar/v3/calendars/${encodeURIComponent(calendarId)}/events`;
      const response = await request(url, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(event),
      });
      const json = (await response.json()) as { id?: string };
      if (!json.id) throw new GoogleRequestError(500, "Google did not return a calendar event id.");
      return json.id;
    },

    async updateEvent(calendarId, eventId, event) {
      const url = `https://www.googleapis.com/calendar/v3/calendars/${encodeURIComponent(calendarId)}/events/${encodeURIComponent(eventId)}`;
      await request(url, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(event),
      });
    },

    async deleteEvent(calendarId, eventId) {
      const url = `https://www.googleapis.com/calendar/v3/calendars/${encodeURIComponent(calendarId)}/events/${encodeURIComponent(eventId)}`;
      const response = await raw(url, { method: "DELETE", headers: { Authorization: `Bearer ${await accessToken()}` } }, false);
      if (response.status === 404 || response.ok) return;
      const body = await response.text();
      throw new GoogleRequestError(response.status, body);
    },
  };

  async function appendRow(spreadsheetId: string, values: string[]): Promise<void> {
    const range = "Bookings!A:L";
    const url = `https://sheets.googleapis.com/v4/spreadsheets/${encodeURIComponent(spreadsheetId)}/values/${encodeURIComponent(range)}:append?valueInputOption=RAW&insertDataOption=INSERT_ROWS`;
    await request(url, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ range, majorDimension: "ROWS", values: [values] }),
    });
  }
}

export async function exchangeAuthCode(
  code: string,
  fetchImpl: FetchLike = fetch,
  origin?: string,
): Promise<{ refreshToken: string; accessToken: string }> {
  const body = new URLSearchParams({
    code,
    client_id: process.env.GOOGLE_CLIENT_ID || "",
    client_secret: process.env.GOOGLE_CLIENT_SECRET || "",
    redirect_uri: redirectUri(origin),
    grant_type: "authorization_code",
  });
  let response: Response;
  try {
    response = await fetchImpl("https://oauth2.googleapis.com/token", {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body,
      signal: AbortSignal.timeout(20000),
    });
  } catch (error) {
    throw new GoogleRequestError(0, error instanceof Error ? error.message : "network");
  }
  const text = await response.text();
  if (!response.ok) throw new GoogleRequestError(response.status, text);
  const json = JSON.parse(text) as { refresh_token?: string; access_token?: string };
  if (!json.access_token) throw new GoogleRequestError(401, "Google did not return an access token.");
  return { refreshToken: json.refresh_token || "", accessToken: json.access_token };
}

import { describe, expect, it } from "vitest";
import { FOOTER_TEXT } from "../src/lib/constants";
import { decryptString, encryptString } from "../src/lib/crypto";
import {
  DEFAULT_CALENDAR_DESCRIPTION,
  DEFAULT_CALENDAR_ID,
  DEFAULT_CALENDAR_NAME,
} from "../src/lib/constants";
import { recommendCalendar, type CalendarChoice } from "../src/lib/google/payload";
import { buildAuthUrl, createOAuthState, verifyOAuthState } from "../src/lib/google/oauth";
import { createGoogleRest, exchangeAuthCode, GoogleRequestError } from "../src/lib/google/rest";
import { finishGoogleConnect } from "../src/lib/google/setup";
import { getGoogleConnection } from "../src/lib/repo";
import { settleSync } from "../src/lib/google/sync";
import { existsSync, readdirSync, readFileSync, statSync } from "fs";
import path from "path";

function json(data: unknown, status = 200): Response {
  return new Response(JSON.stringify(data), { status, headers: { "Content-Type": "application/json" } });
}

describe("google oauth", () => {
  it("signs the connect state and rejects tampering", async () => {
    const state = createOAuthState("user-1", 1_000);
    expect(verifyOAuthState(state.token, state.nonce, "user-1", 1_000)).toBe(true);
    expect(verifyOAuthState(state.token, state.nonce, "user-2", 1_000)).toBe(false);
    expect(verifyOAuthState(state.token, "other-nonce", "user-1", 1_000)).toBe(false);
    expect(verifyOAuthState(`${state.token}x`, state.nonce, "user-1", 1_000)).toBe(false);
    expect(verifyOAuthState(state.token, state.nonce, "user-1", 1_000 + 11 * 60 * 1000)).toBe(false);
  });

  it("round-trips the saved Google sign-in", async () => {
    const encrypted = encryptString("refresh-token-value");
    expect(encrypted).not.toContain("refresh-token-value");
    expect(decryptString(encrypted)).toBe("refresh-token-value");
  });

  it("highlights the First Tee Wichita Academy calendar", async () => {
    const list: CalendarChoice[] = [
      { id: "other", summary: "Personal", description: "", primary: true },
      {
        id: DEFAULT_CALENDAR_ID,
        summary: DEFAULT_CALENDAR_NAME,
        description: DEFAULT_CALENDAR_DESCRIPTION,
        primary: false,
      },
    ];
    expect(recommendCalendar(list, DEFAULT_CALENDAR_ID)).toBe("ftwichitaacademy@gmail.com");
    expect(recommendCalendar([{ id: "abc", summary: "First Tee Wichita Academy", description: "", primary: false }], "missing")).toBe("abc");
    expect(
      recommendCalendar(
        [{ id: "xyz", summary: "Bay calendar", description: "Calendar for all Bookings for Hitting Bays and Study Hall", primary: false }],
        "missing",
      ),
    ).toBe("xyz");
  });

  it("asks Google for offline access to Sheets and Calendar", async () => {
    process.env.GOOGLE_CLIENT_ID = "client-id";
    process.env.GOOGLE_CLIENT_SECRET = "client-secret";
    const url = new URL(buildAuthUrl("state-token"));
    expect(url.origin).toBe("https://accounts.google.com");
    expect(url.searchParams.get("client_id")).toBe("client-id");
    expect(url.searchParams.get("access_type")).toBe("offline");
    expect(url.searchParams.get("prompt")).toBe("consent");
    expect(url.searchParams.get("redirect_uri")).toBe("http://localhost:3000/api/google/callback");
    expect(url.searchParams.get("scope")).toContain("https://www.googleapis.com/auth/spreadsheets");
    expect(url.searchParams.get("scope")).toContain("https://www.googleapis.com/auth/calendar");
  });

  it("creates the tracking spreadsheet with Bookings and Summary tabs", async () => {
    const calls: { url: string; method: string; body: string }[] = [];
    const fetchImpl: typeof fetch = async (input, init) => {
      const url = String(input);
      const body = typeof init?.body === "string" ? init.body : init?.body?.toString() ?? "";
      calls.push({ url, method: init?.method || "GET", body });
      if (url.includes("oauth2.googleapis.com/token")) return json({ access_token: "ya29", expires_in: 3600, refresh_token: "rt" });
      if (url.endsWith("/spreadsheets") && init?.method === "POST") return json({ spreadsheetId: "sheet-created", spreadsheetUrl: "https://docs.google.com/spreadsheets/d/sheet-created" });
      if (url.includes("/values/") && init?.method === "GET") return json({ values: [["Booking ID"], ["book-1"]] });
      if (url.includes("calendarList")) {
        return json({ items: [{ id: "ftwichitaacademy@gmail.com", summary: "First Tee Wichita Academy", description: "Calendar for all Bookings for Hitting Bays and Study Hall" }] });
      }
      if (url.includes("/events") && init?.method === "DELETE") return new Response(null, { status: 404 });
      return json({ id: "evt-1" });
    };
    const client = createGoogleRest({ clientId: "id", clientSecret: "secret", refreshToken: "rt", fetchImpl });
    const sheet = await client.createTrackingSpreadsheet();
    expect(sheet.id).toBe("sheet-created");
    const createCall = calls.find((call) => call.url.endsWith("/spreadsheets") && call.method === "POST");
    const created = JSON.parse(createCall?.body || "{}") as { properties: { title: string }; sheets: { properties: { title: string } }[] };
    expect(created.properties.title).toBe("First Tee Academy Tracking");
    expect(created.sheets.map((item) => item.properties.title)).toEqual(["Bookings", "Summary"]);

    await client.upsertBookingRow("sheet-created", ["book-1", "ForeSight Bay", "2026-12-17", "3:00 PM", "4:00 PM", "Sam", "Ada", "ada@example.com", "316-555-0100", "booked", "created", "updated"]);
    expect(calls.some((call) => call.method === "PUT" && call.url.includes("valueInputOption=RAW") && call.body.includes("book-1"))).toBe(true);

    const event = {
      summary: "[Booked] ForeSight Bay - Ada",
      description: "Status: booked",
      start: { dateTime: "2026-12-17T15:00:00", timeZone: "America/Chicago" as const },
      end: { dateTime: "2026-12-17T16:00:00", timeZone: "America/Chicago" as const },
    };
    expect(await client.createEvent("ftwichitaacademy@gmail.com", event)).toBe("evt-1");
    const post = calls.find((call) => call.method === "POST" && call.url.includes("/events"));
    expect(post?.body).toContain("America/Chicago");
    expect(post?.url).toContain(encodeURIComponent("ftwichitaacademy@gmail.com"));
    await client.deleteEvent("ftwichitaacademy@gmail.com", "missing");

    const exchanged = await exchangeAuthCode("auth-code", fetchImpl);
    expect(exchanged.refreshToken).toBe("rt");
    expect(calls.some((call) => call.body.includes("grant_type=authorization_code"))).toBe(true);
  });

  it("stores the refresh token and sheet when Connect Google finishes", async () => {
    process.env.GOOGLE_CLIENT_ID = "client-id";
    process.env.GOOGLE_CLIENT_SECRET = "client-secret";
    const original = global.fetch;
    global.fetch = async (input, init) => {
      const url = String(input);
      if (url.includes("oauth2.googleapis.com/token")) return json({ access_token: "ya29", expires_in: 3600, refresh_token: "stored-refresh" });
      if (url.includes("userinfo")) return json({ email: "ftwichitaacademy@gmail.com" });
      if (url.endsWith("/v4/spreadsheets") && init?.method === "POST") {
        return json({ spreadsheetId: "abc123", spreadsheetUrl: "https://docs.google.com/spreadsheets/d/abc123" });
      }
      return json({});
    };
    try {
      const result = await finishGoogleConnect("auth-code");
      expect(result.ok).toBe(true);
      await settleSync();
      const connection = await getGoogleConnection();
      expect(connection?.email).toBe("ftwichitaacademy@gmail.com");
      expect(connection?.spreadsheetId).toBe("abc123");
      expect(connection?.spreadsheetUrl).toContain("abc123");
      expect(connection?.status).toBe("connected");
    } finally {
      global.fetch = original;
      await settleSync();
    }
  });

  it("surfaces a readable message when Google refuses the token", async () => {
    const error = new GoogleRequestError(400, '{"error":"invalid_grant"}');
    expect(error.message).toBe("Google needs to be connected again.");
  });
});

describe("copy", () => {
  it("uses the legal footer exactly", async () => {
    expect(FOOTER_TEXT).toBe(
      "Corey and Pete Golf FORE Kids CO DBA Wichita Golf Marathon, EIN 87-2631117, 316.806.0033 ext. 2, Corey@Wichita.golf.",
    );
  });

  it("keeps emoji out of the app copy", async () => {
    const root = process.cwd();
    const files: string[] = [];
    const walk = (dir: string) => {
      for (const entry of readdirSync(dir)) {
        if (entry === "node_modules" || entry === ".next" || entry === "data" || entry === ".git") continue;
        const full = path.join(dir, entry);
        const stat = statSync(full);
        if (stat.isDirectory()) walk(full);
        else if (/\.(ts|tsx|css|md|json|webmanifest|js|mjs|example|html)$/.test(entry) || entry === ".env.example") files.push(full);
      }
    };
    walk(path.join(root, "src"));
    walk(path.join(root, "test"));
    for (const extra of ["README.md", ".env.example"]) {
      const full = path.join(root, extra);
      if (existsSync(full)) files.push(full);
    }
    const banned = /\p{Extended_Pictographic}/u;
    const hits: string[] = [];
    for (const file of files) {
      const lines = readFileSync(file, "utf8").split("\n");
      lines.forEach((line, index) => {
        if (banned.test(line)) hits.push(`${path.relative(root, file)}:${index + 1}`);
      });
    }
    expect(hits).toEqual([]);
  });
});

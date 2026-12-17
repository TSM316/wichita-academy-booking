import { GoogleRequestError, type GoogleRest } from "../src/lib/google/rest";
import type { CalendarEventBody } from "../src/lib/google/payload";

export function fakeGoogle() {
  const rows = new Map<string, string[]>();
  const events = new Map<string, { calendarId: string; event: CalendarEventBody }>();
  let summary: string[][] | null = null;
  let failUpsert = false;
  let wait: Promise<void> | null = null;
  let seq = 1;
  const api: GoogleRest = {
    getAccountEmail: async () => "ftwichitaacademy@gmail.com",
    createTrackingSpreadsheet: async () => ({
      id: "sheet-new",
      url: "https://docs.google.com/spreadsheets/d/sheet-new",
    }),
    upsertBookingRow: async (_spreadsheetId, values) => {
      if (wait) await wait;
      if (failUpsert) throw new GoogleRequestError(503, "unavailable");
      rows.set(values[0], values);
    },
    replaceSummary: async (_spreadsheetId, table) => {
      summary = table;
    },
    listCalendars: async () => [
      { id: "other@gmail.com", summary: "Personal", description: "", primary: true },
      {
        id: "ftwichitaacademy@gmail.com",
        summary: "First Tee Wichita Academy",
        description: "Calendar for all Bookings for Hitting Bays and Study Hall",
        primary: false,
      },
    ],
    createEvent: async (calendarId, event) => {
      const id = `evt-${seq++}`;
      events.set(id, { calendarId, event });
      return id;
    },
    updateEvent: async (calendarId, eventId, event) => {
      if (!events.has(eventId)) throw new GoogleRequestError(404, "not found");
      events.set(eventId, { calendarId, event });
    },
    deleteEvent: async (_calendarId, eventId) => {
      events.delete(eventId);
    },
  };
  return {
    api,
    rows,
    events,
    summary: () => summary,
    setFailUpsert(value: boolean) {
      failUpsert = value;
    },
    setWait(promise: Promise<void> | null) {
      wait = promise;
    },
  };
}

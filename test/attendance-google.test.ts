import { beforeEach, describe, expect, it } from "vitest";
import { markAttendance } from "../src/lib/attendance";
import { createBooking } from "../src/lib/booking";
import { bookingsCsv, reportCsv, toCsv } from "../src/lib/csv";
import { getSync, insertBooking, saveGoogleConnection } from "../src/lib/repo";
import { allTimeReport, reportForRange, showRate, summaryValues } from "../src/lib/reports";
import { sheetStatus } from "../src/lib/status";
import { drainAllDue, retryAllNow, scheduleGoogleSync, setGoogleApiForTests, settleSync } from "../src/lib/google/sync";
import { setClockForTests } from "../src/lib/time";
import { findUserByEmail, findUserById } from "../src/lib/repo";
import { registerMember } from "../src/lib/users";
import { fakeGoogle } from "./fake-google";
import { MORNING } from "./fresh";

beforeEach(() => {
  setClockForTests(() => MORNING);
});

async function family(email: string, junior: string) {
  const created = await registerMember({
    parentName: "Sam Parent",
    email,
    phone: "316-555-0199",
    juniorName: junior,
    password: "correct-horse",
  });
  if (!created.ok) throw new Error(created.error);
  const user = await findUserById(created.userId);
  if (!user) throw new Error("missing");
  return user;
}

async function connect(fake: ReturnType<typeof fakeGoogle>, calendarId: string | null = "ftwichitaacademy@gmail.com") {
  setGoogleApiForTests(fake.api);
  await saveGoogleConnection({
    refreshTokenEnc: "test-refresh",
    email: "ftwichitaacademy@gmail.com",
    spreadsheetId: "sheet123",
    spreadsheetUrl: "https://docs.google.com/spreadsheets/d/sheet123",
    calendarId,
    calendarSummary: calendarId ? "First Tee Wichita Academy" : null,
    status: "connected",
    statusMessage: "",
    summaryDirty: false,
    connectedAt: MORNING.toISOString(),
    updatedAt: MORNING.toISOString(),
  });
}

describe("attendance", () => {
  it("lets the desk mark showed and no-show, and keeps past bookings unmarked until then", async () => {
    const fake = fakeGoogle();
    await connect(fake);
    const junior = await family("ada@example.com", "Ada Junior");
    const booked = await createBooking({ userId: junior.id, bayId: "foresight", date: "2026-12-17", startHour: 15 });
    if (!booked.ok) throw new Error(booked.error);
    await settleSync();
    expect(fake.rows.get(booked.bookingId)?.[9]).toBe("booked");
    expect([...fake.events.values()][0].event.summary).toContain("[Booked] ForeSight Bay - Ada Junior");

    const owner = await findUserByEmail("corey@wichita.golf");
    if (!owner) throw new Error("owner missing");
    const showed = await markAttendance(booked.bookingId, "showed", owner);
    expect(showed.ok).toBe(true);
    await settleSync();
    expect(fake.rows.get(booked.bookingId)?.[9]).toBe("showed");
    const event = [...fake.events.values()][0];
    expect(event.event.summary.startsWith("[Showed]")).toBe(true);
    expect(event.event.description).toContain("Ada Junior");
    expect(event.event.description).toContain("316-555-0199");
    expect(event.event.start.timeZone).toBe("America/Chicago");

    const switched = await markAttendance(booked.bookingId, "no_show", owner);
    expect(switched.ok).toBe(true);
    await settleSync();
    expect(fake.rows.get(booked.bookingId)?.[9]).toBe("no-show");
    expect([...fake.events.values()][0].event.summary.startsWith("[No-show]")).toBe(true);

    const pastId = await insertBooking({
      bayId: "study-hall",
      userId: junior.id,
      date: "2026-12-16",
      startHour: 15,
      status: "booked",
      createdAt: MORNING.toISOString(),
      updatedAt: MORNING.toISOString(),
    });
    expect(sheetStatus("booked", "2026-12-16", 15, MORNING)).toBe("unmarked");
    scheduleGoogleSync(pastId);
    await settleSync();
    expect(fake.rows.get(pastId)?.[9]).toBe("unmarked");
  });

  it("lets a family check in only during the window, and only as showed", async () => {
    const junior = await family("ada@example.com", "Ada Junior");
    const booked = await createBooking({ userId: junior.id, bayId: "full-swing", date: "2026-12-17", startHour: 15 });
    if (!booked.ok) throw new Error(booked.error);
    const early = await markAttendance(booked.bookingId, "showed", junior);
    expect(early.ok).toBe(false);
    if (!early.ok) expect(early.code).toBe("window");
    const noShow = await markAttendance(booked.bookingId, "no_show", junior);
    expect(noShow.ok).toBe(false);

    setClockForTests(() => new Date("2026-12-17T20:40:00.000Z"));
    const here = await markAttendance(booked.bookingId, "showed", junior);
    expect(here.ok).toBe(true);
  });

  it("turns a booked hour into unmarked on the sheet after the hour ends", async () => {
    const fake = fakeGoogle();
    await connect(fake);
    const junior = await family("ada@example.com", "Ada Junior");
    const booked = await createBooking({ userId: junior.id, bayId: "rapsodo-2", date: "2026-12-17", startHour: 15 });
    if (!booked.ok) throw new Error(booked.error);
    await settleSync();
    expect(fake.rows.get(booked.bookingId)?.[9]).toBe("booked");
    setClockForTests(() => new Date("2026-12-17T22:30:00.000Z"));
    await drainAllDue();
    expect(fake.rows.get(booked.bookingId)?.[9]).toBe("unmarked");
    expect([...fake.events.values()][0].event.summary.startsWith("[Unmarked]")).toBe(true);
    expect((await getSync(booked.bookingId))?.state).toBe("synced");
  });
});

describe("google sync", () => {
  it("keeps the booking when Google is down, then sends it on the next try", async () => {
    const fake = fakeGoogle();
    await connect(fake);
    fake.setFailUpsert(true);
    const junior = await family("ada@example.com", "Ada Junior");
    const booked = await createBooking({ userId: junior.id, bayId: "foresight", date: "2026-12-17", startHour: 18 });
    expect(booked.ok).toBe(true);
    if (!booked.ok) return;
    await settleSync();
    expect((await getSync(booked.bookingId))?.state).toBe("error");
    expect(fake.rows.has(booked.bookingId)).toBe(false);
    fake.setFailUpsert(false);
    await retryAllNow();
    expect((await getSync(booked.bookingId))?.state).toBe("synced");
    expect(fake.rows.get(booked.bookingId)?.[1]).toBe("ForeSight Bay");
    expect(fake.rows.get(booked.bookingId)?.[5]).toBe("Sam Parent");
    expect(fake.summary()?.some((row) => row.includes("Show rate is shows divided by shows plus no-shows. Unmarked visits and cancellations are left out of the rate."))).toBe(true);
  });

  it("does not wait on Google before saving the booking", async () => {
    const fake = fakeGoogle();
    await connect(fake);
    let release: () => void = () => undefined;
    const gate = new Promise<void>((resolve) => {
      release = resolve;
    });
    fake.setWait(gate);
    const junior = await family("ada@example.com", "Ada Junior");
    const booked = await createBooking({ userId: junior.id, bayId: "study-hall", date: "2026-12-17", startHour: 19 });
    expect(booked.ok).toBe(true);
    if (!booked.ok) return;
    expect(fake.rows.has(booked.bookingId)).toBe(false);
    release();
    await settleSync();
    expect(fake.rows.has(booked.bookingId)).toBe(true);
  });

  it("updates the sheet and removes the calendar event when a booking is canceled", async () => {
    const fake = fakeGoogle();
    await connect(fake);
    const junior = await family("ada@example.com", "Ada Junior");
    const booked = await createBooking({ userId: junior.id, bayId: "rapsodo-1", date: "2026-12-18", startHour: 15 });
    if (!booked.ok) throw new Error(booked.error);
    await settleSync();
    expect(fake.events.size).toBe(1);
    const owner = await findUserByEmail("corey@wichita.golf");
    if (!owner) throw new Error("owner missing");
    const { cancelBooking } = await import("../src/lib/booking");
    expect((await cancelBooking(booked.bookingId, owner)).ok).toBe(true);
    await settleSync();
    expect(fake.rows.get(booked.bookingId)?.[9]).toBe("canceled");
    expect(fake.events.size).toBe(0);
  });

  it("waits quietly when Google is not connected", async () => {
    const junior = await family("ada@example.com", "Ada Junior");
    const booked = await createBooking({ userId: junior.id, bayId: "foresight", date: "2026-12-17", startHour: 15 });
    expect(booked.ok).toBe(true);
    if (!booked.ok) return;
    await settleSync();
    expect((await getSync(booked.bookingId))?.state).toBe("waiting");
  });
});

describe("reports and csv", () => {
  it("counts shows, no-shows, cancellations, and show rate", async () => {
    const junior = await family("ada@example.com", "Ada Junior");
    const other = await family("bea@example.com", "Bea Junior");
    const stamp = MORNING.toISOString();
    await insertBooking({ bayId: "foresight", userId: junior.id, date: "2026-12-14", startHour: 15, status: "showed", createdAt: stamp, updatedAt: stamp });
    await insertBooking({ bayId: "foresight", userId: junior.id, date: "2026-12-15", startHour: 15, status: "showed", createdAt: stamp, updatedAt: stamp });
    await insertBooking({ bayId: "foresight", userId: junior.id, date: "2026-12-16", startHour: 15, status: "showed", createdAt: stamp, updatedAt: stamp });
    await insertBooking({ bayId: "full-swing", userId: junior.id, date: "2026-12-14", startHour: 16, status: "no_show", createdAt: stamp, updatedAt: stamp });
    await insertBooking({ bayId: "study-hall", userId: junior.id, date: "2026-12-15", startHour: 16, status: "canceled", createdAt: stamp, updatedAt: stamp, canceledAt: stamp });
    await insertBooking({ bayId: "rapsodo-1", userId: junior.id, date: "2026-12-16", startHour: 16, status: "booked", createdAt: stamp, updatedAt: stamp });
    await insertBooking({ bayId: "rapsodo-2", userId: other.id, date: "2026-12-18", startHour: 15, status: "booked", createdAt: stamp, updatedAt: stamp });

    expect(showRate(3, 1)).toBe("75%");
    expect(showRate(0, 0)).toBe("n/a");
    const report = await reportForRange("2026-12-14", "2026-12-16");
    const ada = report.find((row) => row.juniorName === "Ada Junior");
    expect(ada).toMatchObject({ bookings: 6, shows: 3, noShows: 1, cancellations: 1, unmarked: 1, showRate: "75%" });
    const all = await allTimeReport();
    expect(all.find((row) => row.juniorName === "Bea Junior")?.bookings).toBe(1);
    const sheet = await summaryValues(MORNING);
    expect(sheet[3]).toEqual(["Member", "Junior", "Email", "Phone", "Bookings", "Shows", "No-shows", "Cancellations", "Unmarked", "Show rate"]);
    const total = sheet.find((row) => row[0] === "All members");
    expect(total?.[9]).toBe("75%");
  });

  it("builds a spreadsheet copy and neutralizes formula cells", async () => {
    const csv = toCsv(["Name"], [["=1+1"], ["Ada, Jr."]]);
    expect(csv.startsWith("\uFEFF")).toBe(true);
    expect(csv).toContain("'=1+1");
    expect(csv).toContain('"Ada, Jr."');
    const junior = await family("ada@example.com", "Ada Junior");
    const stamp = MORNING.toISOString();
    const id = await insertBooking({
      bayId: "foresight",
      userId: junior.id,
      date: "2026-12-14",
      startHour: 15,
      status: "showed",
      createdAt: stamp,
      updatedAt: stamp,
    });
    const file = bookingsCsv(
      [
        {
          id,
          bayId: "foresight",
          bayName: "ForeSight Bay",
          userId: junior.id,
          parentName: "=cmd",
          juniorName: "Ada Junior",
          email: "ada@example.com",
          phone: "316-555-0199",
          date: "2026-12-14",
          startHour: 15,
          status: "showed",
          createdAt: stamp,
          updatedAt: stamp,
          canceledAt: null,
          attendanceAt: stamp,
          attendanceBy: null,
        },
      ],
      MORNING,
    );
    expect(file).toContain("ForeSight Bay");
    expect(file).toContain("'=cmd");
    expect(file).toContain("showed");
    const reportFile = reportCsv(await reportForRange("2026-12-01", "2026-12-31"));
    expect(reportFile).toContain("Ada Junior");
    expect(reportFile).toContain("100%");
  });
});

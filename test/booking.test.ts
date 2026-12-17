import { beforeEach, describe, expect, it } from "vitest";
import { createBlock, updateHours, updateLimits } from "../src/lib/academy";
import { createBooking, cancelBooking, listSlots } from "../src/lib/booking";
import { sendBookingNotice } from "../src/lib/email";
import { findUserByEmail, findUserById, saveGoogleConnection, setBayActive } from "../src/lib/repo";
import { setClockForTests } from "../src/lib/time";
import { authenticate, registerMember, setMemberActive, setMemberRole } from "../src/lib/users";
import { MORNING } from "./fresh";

beforeEach(() => {
  setClockForTests(() => MORNING);
});

async function family(email: string, junior = "Sam Junior") {
  const created = await registerMember({
    parentName: "Sam Parent",
    email,
    phone: "316-555-0100",
    juniorName: junior,
    password: "correct-horse",
  });
  if (!created.ok) throw new Error(created.error);
  const user = await findUserById(created.userId);
  if (!user) throw new Error("missing user");
  return user;
}

describe("accounts", () => {
  it("signs a family up and signs them in", async () => {
    const user = await family("sam.parent@example.com");
    expect(user.juniorName).toBe("Sam Junior");
    expect(user.role).toBe("member");
    const signedIn = await authenticate("Sam.Parent@example.com", "correct-horse");
    expect(signedIn.ok).toBe(true);
    const wrong = await authenticate("sam.parent@example.com", "nope-nope-nope");
    expect(wrong.ok).toBe(false);
    const again = await registerMember({
      parentName: "Sam Parent",
      email: "sam.parent@example.com",
      phone: "316-555-0100",
      juniorName: "Sam Junior",
      password: "correct-horse",
    });
    expect(again.ok).toBe(false);
    if (!again.ok) expect(again.code).toBe("duplicate");
  });

  it("keeps the owner from removing their own access", async () => {
    const owner = await findUserByEmail("corey@wichita.golf");
    if (!owner) throw new Error("owner missing");
    const self = await setMemberRole(owner.id, owner.id, "member");
    expect(self.ok).toBe(false);
    const paused = await setMemberActive(owner.id, owner.id, false);
    expect(paused.ok).toBe(false);
  });
});

describe("booking", () => {
  it("books an open hour and rejects a second booking for that bay and hour", async () => {
    const a = await family("a@example.com", "Ada Junior");
    const b = await family("b@example.com", "Bea Junior");
    const first = await createBooking({ userId: a.id, bayId: "foresight", date: "2026-12-17", startHour: 15 });
    expect(first.ok).toBe(true);
    const second = await createBooking({ userId: b.id, bayId: "foresight", date: "2026-12-17", startHour: 15 });
    expect(second.ok).toBe(false);
    if (!second.ok) expect(second.code).toBe("taken");
    const sameDay = await createBooking({ userId: a.id, bayId: "full-swing", date: "2026-12-17", startHour: 15 });
    expect(sameDay.ok).toBe(false);
    if (!sameDay.ok) expect(sameDay.code).toBe("daily");
    const otherBay = await createBooking({ userId: b.id, bayId: "full-swing", date: "2026-12-17", startHour: 15 });
    expect(otherBay.ok).toBe(true);
  });

  it("frees the hour when the family cancels", async () => {
    const a = await family("a@example.com");
    const b = await family("b@example.com", "Bea Junior");
    const booked = await createBooking({ userId: a.id, bayId: "study-hall", date: "2026-12-17", startHour: 16 });
    if (!booked.ok) throw new Error(booked.error);
    const canceled = await cancelBooking(booked.bookingId, a);
    expect(canceled.ok).toBe(true);
    const again = await createBooking({ userId: b.id, bayId: "study-hall", date: "2026-12-17", startHour: 16 });
    expect(again.ok).toBe(true);
  });

  it("stops a family from canceling someone else's booking and lets the owner cancel it", async () => {
    const a = await family("a@example.com");
    const b = await family("b@example.com", "Bea Junior");
    const booked = await createBooking({ userId: a.id, bayId: "rapsodo-1", date: "2026-12-18", startHour: 15 });
    if (!booked.ok) throw new Error(booked.error);
    const denied = await cancelBooking(booked.bookingId, b);
    expect(denied.ok).toBe(false);
    const owner = await findUserByEmail("corey@wichita.golf");
    if (!owner) throw new Error("owner missing");
    const removed = await cancelBooking(booked.bookingId, owner);
    expect(removed.ok).toBe(true);
  });

  it("enforces the weekly limit, the booking window, closed days, and closed bays", async () => {
    const user = await family("a@example.com");
    const limits = await updateLimits({ maxPerDay: 1, maxPerWeek: 2, advanceDays: 14, checkinLeadMinutes: 30 });
    expect(limits.ok).toBe(true);
    setClockForTests(() => new Date("2026-12-14T16:00:00.000Z"));
    expect((await createBooking({ userId: user.id, bayId: "foresight", date: "2026-12-14", startHour: 15 })).ok).toBe(true);
    expect((await createBooking({ userId: user.id, bayId: "foresight", date: "2026-12-15", startHour: 15 })).ok).toBe(true);
    const weekly = await createBooking({ userId: user.id, bayId: "foresight", date: "2026-12-16", startHour: 15 });
    expect(weekly.ok).toBe(false);
    if (!weekly.ok) expect(weekly.code).toBe("weekly");

    setClockForTests(() => MORNING);
    const nextWeek = await family("next@example.com", "Next Junior");
    expect((await createBooking({ userId: nextWeek.id, bayId: "foresight", date: "2026-12-31", startHour: 15 })).ok).toBe(true);
    const tooFar = await createBooking({ userId: nextWeek.id, bayId: "full-swing", date: "2027-01-01", startHour: 15 });
    expect(tooFar.ok).toBe(false);
    if (!tooFar.ok) expect(tooFar.code).toBe("horizon");

    const sunday = await createBooking({ userId: nextWeek.id, bayId: "study-hall", date: "2026-12-20", startHour: 15 });
    expect(sunday.ok).toBe(false);
    if (!sunday.ok) expect(sunday.code).toBe("closed");

    await setBayActive("rapsodo-2", false);
    const closedBay = await createBooking({ userId: nextWeek.id, bayId: "rapsodo-2", date: "2026-12-18", startHour: 15 });
    expect(closedBay.ok).toBe(false);
    if (!closedBay.ok) expect(closedBay.code).toBe("closed");
  });

  it("rejects a block-off and a past hour", async () => {
    const user = await family("a@example.com");
    const block = await createBlock({
      bayId: "foresight",
      startDate: "2026-12-17",
      endDate: "2026-12-17",
      allDay: false,
      startHour: 15,
      endHour: 17,
      reason: "Coach meeting",
    });
    expect(block.ok).toBe(true);
    const blocked = await createBooking({ userId: user.id, bayId: "foresight", date: "2026-12-17", startHour: 16 });
    expect(blocked.ok).toBe(false);
    if (!blocked.ok) expect(blocked.code).toBe("blocked");
    const later = await createBooking({ userId: user.id, bayId: "foresight", date: "2026-12-17", startHour: 17 });
    expect(later.ok).toBe(true);
    const otherUser = await family("b@example.com", "Bea Junior");
    const other = await createBooking({ userId: otherUser.id, bayId: "full-swing", date: "2026-12-17", startHour: 15 });
    expect(other.ok).toBe(true);

    setClockForTests(() => new Date("2026-12-17T21:30:00.000Z"));
    const past = await createBooking({ userId: user.id, bayId: "study-hall", date: "2026-12-17", startHour: 15 });
    expect(past.ok).toBe(false);
    if (!past.ok) expect(past.code).toBe("past");
  });

  it("shows open, taken, and blocked hours on the bay", async () => {
    const user = await family("a@example.com", "Ada Junior");
    const other = await family("b@example.com", "Bea Junior");
    await createBooking({ userId: other.id, bayId: "foresight", date: "2026-12-17", startHour: 16 });
    await createBlock({
      bayId: "foresight",
      startDate: "2026-12-17",
      endDate: "2026-12-17",
      allDay: false,
      startHour: 15,
      endHour: 16,
      reason: "Team talk",
    });
    const view = await listSlots("foresight", "2026-12-17", user.id);
    expect(view.slots.find((slot) => slot.startHour === 15)?.state).toBe("blocked");
    expect(view.slots.find((slot) => slot.startHour === 16)?.state).toBe("taken");
    expect(view.slots.find((slot) => slot.startHour === 17)?.state).toBe("open");
    const mine = await listSlots("foresight", "2026-12-18", other.id);
    await createBooking({ userId: other.id, bayId: "foresight", date: "2026-12-18", startHour: 15 });
    const after = await listSlots("foresight", "2026-12-18", other.id);
    expect(mine.slots.find((slot) => slot.startHour === 15)?.state).toBe("open");
    expect(after.slots.find((slot) => slot.startHour === 15)?.state).toBe("yours");
  });

  it("rejects hours that close before they open", async () => {
    const saved = await updateHours([
      { dayOfWeek: 0, closed: true, openHour: 9, closeHour: 17 },
      { dayOfWeek: 1, closed: false, openHour: 18, closeHour: 15 },
      { dayOfWeek: 2, closed: false, openHour: 15, closeHour: 20 },
      { dayOfWeek: 3, closed: false, openHour: 15, closeHour: 20 },
      { dayOfWeek: 4, closed: false, openHour: 15, closeHour: 20 },
      { dayOfWeek: 5, closed: false, openHour: 15, closeHour: 20 },
      { dayOfWeek: 6, closed: false, openHour: 9, closeHour: 17 },
    ]);
    expect(saved.ok).toBe(false);
  });
});

describe("email hook", () => {
  it("does not send mail unless a mail account is configured", async () => {
    const result = await sendBookingNotice({
      type: "booked",
      to: "sam.parent@example.com",
      parentName: "Sam Parent",
      juniorName: "Sam Junior",
      bayName: "ForeSight Bay",
      whenLabel: "Thu, Dec 17, 3:00 PM to 4:00 PM",
    });
    expect(result.sent).toBe(false);
  });
});

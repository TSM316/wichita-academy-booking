import { describe, expect, it } from "vitest";
import { addDays, chicagoParts, weekBounds, zonedTimeToUtc } from "../src/lib/time";

describe("Wichita time", () => {
  it("converts winter and summer academy time to UTC", async () => {
    expect(zonedTimeToUtc("2026-12-17", 12, 30).toISOString()).toBe("2026-12-17T18:30:00.000Z");
    expect(zonedTimeToUtc("2026-07-17", 13, 30).toISOString()).toBe("2026-07-17T18:30:00.000Z");
    const winter = chicagoParts(new Date("2026-12-17T18:30:00.000Z"));
    expect(winter).toMatchObject({ date: "2026-12-17", hour: 12, minute: 30, weekday: "Thu" });
    const summer = chicagoParts(new Date("2026-07-17T18:30:00.000Z"));
    expect(summer).toMatchObject({ date: "2026-07-17", hour: 13, minute: 30 });
  });

  it("treats a week as Monday through Sunday", async () => {
    expect(weekBounds("2026-12-17")).toEqual({ start: "2026-12-14", end: "2026-12-20" });
    expect(weekBounds("2026-12-20")).toEqual({ start: "2026-12-14", end: "2026-12-20" });
    expect(weekBounds("2026-12-21")).toEqual({ start: "2026-12-21", end: "2026-12-27" });
    expect(addDays("2026-12-17", 14)).toBe("2026-12-31");
  });
});

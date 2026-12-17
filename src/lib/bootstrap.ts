import { BAYS, DEFAULT_HOURS, DEFAULT_LIMITS } from "./constants";
import { hashPassword } from "./password";
import {
  countMembers,
  findUserByEmail,
  hoursFor,
  insertBay,
  insertBlock,
  insertBooking,
  insertUser,
  listBays,
  replaceHours,
  saveSettings,
} from "./repo";
import { addDays, chicagoDate, now, weekdayIndex } from "./time";

export async function bootstrap(options: { demo: boolean }): Promise<void> {
  if ((process.env.APP_SECRET || "").length < 16) {
    throw new Error("Set APP_SECRET before the first start. It is not stored in the app.");
  }
  if ((await listBays()).length === 0) {
    for (const bay of BAYS) await insertBay(bay.id, bay.name, bay.sortOrder);
    await replaceHours(
      DEFAULT_HOURS.map((day) => ({
        dayOfWeek: day.day,
        closed: day.closed === 1,
        openHour: day.openHour,
        closeHour: day.closeHour,
      })),
    );
    await saveSettings(DEFAULT_LIMITS);
  }
  const adminEmail = (process.env.SEED_ADMIN_EMAIL || "corey@wichita.golf").trim().toLowerCase();
  if (!(await findUserByEmail(adminEmail))) {
    const password = process.env.SEED_ADMIN_PASSWORD || "";
    if (password.length < 10) {
      throw new Error("Set SEED_ADMIN_PASSWORD before the first start. It is not stored in the app.");
    }
    await insertUser({
      email: adminEmail,
      passwordHash: hashPassword(password),
      role: "admin",
      parentName: "Corey",
      phone: "316.806.0033",
      juniorName: "",
      createdAt: now().toISOString(),
    });
  }
  if (options.demo && (await countMembers()) === 0) await seedDemo();
}

async function openHour(date: string, index: number): Promise<number | null> {
  const hours = await hoursFor(weekdayIndex(date));
  if (!hours || hours.closed) return null;
  const hour = hours.openHour + index;
  if (hour + 1 > hours.closeHour) return null;
  return hour;
}

async function nextOpenDate(from: string): Promise<string> {
  for (let offset = 1; offset <= 7; offset += 1) {
    const date = addDays(from, offset);
    if ((await openHour(date, 0)) !== null) return date;
  }
  return addDays(from, 1);
}

async function seedDemo(): Promise<void> {
  const demoPassword = process.env.SEED_DEMO_PASSWORD || "";
  if (demoPassword.length < 10) {
    throw new Error("Set SEED_DEMO_PASSWORD when SEED_DEMO=1. The sample password is only for a local computer.");
  }
  const passwordHash = hashPassword(demoPassword);
  const stamp = now().toISOString();
  const maria = await insertUser({
    email: "maria.alvarez@example.com",
    passwordHash,
    role: "member",
    parentName: "Maria Alvarez",
    phone: "316-555-0142",
    juniorName: "Sofia Alvarez",
    createdAt: stamp,
  });
  const james = await insertUser({
    email: "james.patel@example.com",
    passwordHash,
    role: "member",
    parentName: "James Patel",
    phone: "316-555-0177",
    juniorName: "Arjun Patel",
    createdAt: stamp,
  });
  const denise = await insertUser({
    email: "denise.brooks@example.com",
    passwordHash,
    role: "member",
    parentName: "Denise Brooks",
    phone: "316-555-0194",
    juniorName: "Caleb Brooks",
    createdAt: stamp,
  });
  const desk = await insertUser({
    email: "desk@example.com",
    passwordHash,
    role: "staff",
    parentName: "Front desk",
    phone: "316.806.0033",
    juniorName: "",
    createdAt: stamp,
  });

  const today = chicagoDate(now());
  const yesterday = addDays(today, -1);
  const twoDaysAgo = addDays(today, -2);
  const upcoming = await nextOpenDate(today);
  const yesterdayHour = (await openHour(yesterday, 1)) ?? 16;
  const yesterdayLater = (await openHour(yesterday, 2)) ?? 17;
  const olderHour = (await openHour(twoDaysAgo, 0)) ?? 15;
  const todaySofia = (await openHour(today, 1)) ?? 16;
  const todayArjun = (await openHour(today, 2)) ?? 17;
  const upcomingHour = (await openHour(upcoming, 1)) ?? (await openHour(upcoming, 0)) ?? 16;
  const blockHour = await openHour(today, 0);

  await insertBooking({
    bayId: "foresight",
    userId: maria,
    date: yesterday,
    startHour: yesterdayHour,
    status: "showed",
    createdAt: stamp,
    updatedAt: stamp,
    attendanceAt: stamp,
    attendanceBy: desk,
  });
  await insertBooking({
    bayId: "rapsodo-1",
    userId: james,
    date: yesterday,
    startHour: yesterdayLater,
    status: "no_show",
    createdAt: stamp,
    updatedAt: stamp,
    attendanceAt: stamp,
    attendanceBy: desk,
  });
  await insertBooking({
    bayId: "study-hall",
    userId: denise,
    date: twoDaysAgo,
    startHour: olderHour,
    status: "booked",
    createdAt: stamp,
    updatedAt: stamp,
  });
  if ((await openHour(today, 1)) !== null) {
    await insertBooking({
      bayId: "full-swing",
      userId: maria,
      date: today,
      startHour: todaySofia,
      status: "booked",
      createdAt: stamp,
      updatedAt: stamp,
    });
  }
  if ((await openHour(today, 2)) !== null) {
    await insertBooking({
      bayId: "foresight",
      userId: james,
      date: today,
      startHour: todayArjun,
      status: "booked",
      createdAt: stamp,
      updatedAt: stamp,
    });
  }
  await insertBooking({
    bayId: "rapsodo-2",
    userId: denise,
    date: upcoming,
    startHour: upcomingHour,
    status: "booked",
    createdAt: stamp,
    updatedAt: stamp,
  });
  if (blockHour !== null) {
    await insertBlock({
      bayId: "foresight",
      startDate: today,
      endDate: today,
      allDay: false,
      startHour: blockHour,
      endHour: blockHour + 1,
      reason: "Team talk",
      createdAt: stamp,
    });
  }
}

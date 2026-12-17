import { notFound, redirect } from "next/navigation";
import { bookSlot } from "@/app/actions";
import { Banners } from "@/components/banners";
import { listSlots } from "@/lib/booking";
import { one, readValue } from "@/lib/page";
import { countActiveBookingsBetween, countActiveBookingsOnDate, findBay, getSettings } from "@/lib/repo";
import { getCurrentUser } from "@/lib/session";
import { addDays, chicagoDate, formatDate, formatHourRange, now, weekBounds, weekdayShort, weekdayIndex } from "@/lib/time";
import { isDateStr } from "@/lib/validators";

export const metadata = { title: "Open hours" };

export default async function BayPage({
  params,
  searchParams,
}: {
  params: Promise<{ slug: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const user = await getCurrentUser();
  if (!user) redirect("/sign-in");
  const { slug } = await readValue(params);
  const bay = await findBay(slug);
  if (!bay) notFound();
  const sp = await readValue(searchParams);
  const settings = await getSettings();
  const today = chicagoDate(now());
  const last = addDays(today, settings.advanceDays);
  const requested = one(sp.date);
  let date = requested && isDateStr(requested) ? requested : today;
  if (date < today) date = today;
  if (date > last) date = last;
  const slots = await listSlots(bay.id, date, user.id);
  const dayCount = await countActiveBookingsOnDate(user.id, date);
  const week = weekBounds(date);
  const weekCount = await countActiveBookingsBetween(user.id, week.start, week.end);
  const atDay = dayCount >= settings.maxPerDay;
  const atWeek = weekCount >= settings.maxPerWeek;
  const days = Array.from({ length: settings.advanceDays + 1 }, (_, index) => addDays(today, index));

  return (
    <div className="stack" data-testid="bay-page">
      <Banners code={one(sp.e)} notice={one(sp.n)} settings={settings} />
      <p className="kicker">One-hour blocks</p>
      <h1>{bay.name}</h1>
      {settings.maxPerDay < 50 ? (
        <p className="fine">
          {dayCount} of {settings.maxPerDay} used today. {weekCount} of {settings.maxPerWeek} used this week (Monday through Sunday).
        </p>
      ) : null}
      {atDay ? (
        <p className="banner info">
          This account already has {settings.maxPerDay} booking{settings.maxPerDay === 1 ? "" : "s"} on this day.
        </p>
      ) : null}
      {atWeek ? (
        <p className="banner info">
          This account already has {settings.maxPerWeek} bookings this week.
        </p>
      ) : null}
      <nav className="days" aria-label="Days">
        {days.map((day) => (
          <a key={day} className={day === date ? "day on" : "day"} href={`/bays/${bay.id}?date=${day}`}>
            <span>{weekdayShort(weekdayIndex(day))}</span>
            <strong>{Number(day.slice(8))}</strong>
          </a>
        ))}
      </nav>
      <section className="card">
        <h2>{formatDate(date)}</h2>
        {slots.bayClosed ? <p>This bay is closed.</p> : null}
        {slots.dayClosed ? <p>The academy is closed this day.</p> : null}
        {slots.slots.map((slot) => (
          <div className="slot" key={slot.startHour} data-testid={`slot-${slot.startHour}`}>
            <div>
              <div className="time">{formatHourRange(slot.startHour)}</div>
              <div className="fine">{slotLabel(slot.state, slot.reason)}</div>
            </div>
            {slot.state === "open" ? (
              atDay || atWeek ? (
                <button className="btn secondary small" type="button" disabled>
                  Limit reached
                </button>
              ) : (
                <form action={bookSlot}>
                  <input type="hidden" name="bayId" value={bay.id} />
                  <input type="hidden" name="date" value={date} />
                  <input type="hidden" name="startHour" value={slot.startHour} />
                  <button className="btn small" type="submit">
                    Book
                  </button>
                </form>
              )
            ) : null}
          </div>
        ))}
      </section>
    </div>
  );
}

function slotLabel(state: string, reason: string): string {
  if (state === "yours") return "Your booking";
  if (state === "taken") return "Taken";
  if (state === "past") return "Passed";
  if (state === "blocked") return reason ? `Unavailable. ${reason}` : "Unavailable";
  return "Open";
}

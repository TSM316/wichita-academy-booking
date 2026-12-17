import { redirect } from "next/navigation";
import { markDesk } from "@/app/actions";
import { Banners } from "@/components/banners";
import { canMarkForOthers } from "@/lib/booking";
import { drainAllDue } from "@/lib/google/sync";
import { one, readValue } from "@/lib/page";
import { getSettings, listAllBookings, listBays, listBookingsForDate } from "@/lib/repo";
import { getCurrentUser } from "@/lib/session";
import { displayStatus, sheetStatus } from "@/lib/status";
import { chicagoDate, formatDate, formatHourRange, now } from "@/lib/time";
import { isDateStr } from "@/lib/validators";

export const metadata = { title: "Today" };

export default async function TodayPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const user = await getCurrentUser();
  if (!user) redirect("/sign-in");
  if (!canMarkForOthers(user.role)) redirect("/bookings");
  void drainAllDue().catch(() => undefined);
  const sp = await readValue(searchParams);
  const settings = await getSettings();
  const at = now();
  const today = chicagoDate(at);
  const requested = one(sp.date);
  const date = requested && isDateStr(requested) && requested <= today ? requested : today;
  const bookings = (await listBookingsForDate(date)).filter((booking) => booking.status !== "canceled");
  const unmarked = (await listAllBookings()).filter(
    (booking) => sheetStatus(booking.status, booking.date, booking.startHour, at) === "unmarked" && booking.date !== date,
  );
  const bays = await listBays();

  return (
    <div className="stack" data-testid="today-page">
      <Banners code={one(sp.e)} notice={one(sp.n)} settings={settings} />
      <h1>{date === today ? "Today" : formatDate(date)}</h1>
      <p>Tap Showed or No-show. Past hours stay unmarked until someone marks them.</p>
      <form method="get" className="split">
        <label>
          Day
          <input type="date" name="date" defaultValue={date} max={today} />
        </label>
        <button className="btn secondary" type="submit">Show this day</button>
      </form>
      {unmarked.length > 0 ? (
        <section className="card">
          <h2>Needs a mark</h2>
          {unmarked.map((booking) => (
            <p key={booking.id}>
              <a href={`/today?date=${booking.date}`}>
                {formatDate(booking.date)} · {booking.bayName} · {booking.juniorName || booking.parentName}
              </a>
            </p>
          ))}
        </section>
      ) : null}
      {bays.map((bay) => {
        const rows = bookings.filter((booking) => booking.bayId === bay.id);
        return (
          <section key={bay.id}>
            <h2>{bay.name}</h2>
            {rows.length === 0 ? <p className="fine">No bookings.</p> : null}
            {rows.map((booking) => {
              const label = displayStatus(booking.status, booking.date, booking.startHour, at);
              return (
                <article className={label === "Unmarked" ? "visit unmarked" : "visit"} key={booking.id} data-testid="visit">
                  <div className="row-actions">
                    <strong>{formatHourRange(booking.startHour)}</strong>
                    <span className="tag">{label}</span>
                  </div>
                  <p className="who">
                    <strong>{booking.juniorName || booking.parentName}</strong>
                  </p>
                  <p className="fine">
                    {booking.parentName} · <a href={`tel:${booking.phone}`}>{booking.phone}</a>
                  </p>
                  <div className="pair">
                    <form action={markDesk}>
                      <input type="hidden" name="bookingId" value={booking.id} />
                      <input type="hidden" name="status" value="showed" />
                      <input type="hidden" name="date" value={date} />
                      <button className={booking.status === "showed" ? "btn small on" : "btn small"} type="submit">
                        Showed
                      </button>
                    </form>
                    <form action={markDesk}>
                      <input type="hidden" name="bookingId" value={booking.id} />
                      <input type="hidden" name="status" value="no_show" />
                      <input type="hidden" name="date" value={date} />
                      <button className={booking.status === "no_show" ? "btn secondary small on" : "btn secondary small"} type="submit">
                        No-show
                      </button>
                    </form>
                  </div>
                </article>
              );
            })}
          </section>
        );
      })}
    </div>
  );
}

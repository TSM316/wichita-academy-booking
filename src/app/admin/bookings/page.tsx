import { adminCancel } from "@/app/actions";
import { Banners } from "@/components/banners";
import { syncLabel } from "@/lib/messages";
import { one, readValue } from "@/lib/page";
import { getSettings, getSync, listAllBookings, listBookingsForDate } from "@/lib/repo";
import { displayStatus } from "@/lib/status";
import { formatDate, formatHourRange, now } from "@/lib/time";
import { isDateStr } from "@/lib/validators";

export const metadata = { title: "All bookings" };

export default async function AdminBookingsPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const sp = await readValue(searchParams);
  const settings = await getSettings();
  const at = now();
  const requested = one(sp.date);
  const date = requested && isDateStr(requested) ? requested : "";
  const bookings = date ? await listBookingsForDate(date) : await listAllBookings();
  const rows = [];
  for (const booking of bookings) rows.push({ booking, sync: await getSync(booking.id) });
  const csv = date ? `/api/export/bookings?date=${date}` : "/api/export/bookings";
  return (
    <div className="stack">
      <Banners code={one(sp.e)} notice={one(sp.n)} settings={settings} />
      <h1>All bookings</h1>
      <p>The tracking sheet is the live record. This download is only a spare copy.</p>
      <form method="get" className="split">
        <label>
          Day
          <input type="date" name="date" defaultValue={date} />
        </label>
        <button className="btn secondary" type="submit">Filter</button>
      </form>
      {date ? <p><a href="/admin/bookings">Show every day</a></p> : null}
      <p><a className="btn secondary" href={csv}>Download a copy</a></p>
      {rows.length === 0 ? <p>No bookings.</p> : null}
      {rows.map(({ booking, sync }) => {
        return (
          <article className="visit" key={booking.id}>
            <strong>{booking.bayName}</strong>
            <p>
              {formatDate(booking.date)} · {formatHourRange(booking.startHour)}
            </p>
            <p>
              {booking.juniorName || booking.parentName}
              <br />
              <span className="fine">{booking.parentName} · {booking.email}</span>
            </p>
            <div className="row-actions">
              <span className="tag">{displayStatus(booking.status, booking.date, booking.startHour, at)}</span>
              <span className="fine">{syncLabel(sync?.state)}</span>
            </div>
            {booking.status !== "canceled" ? (
              <form action={adminCancel}>
                <input type="hidden" name="bookingId" value={booking.id} />
                <input type="hidden" name="date" value={date} />
                <button className="btn danger small" type="submit">Cancel this booking</button>
              </form>
            ) : null}
          </article>
        );
      })}
    </div>
  );
}

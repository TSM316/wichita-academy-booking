import { redirect } from "next/navigation";
import { cancelMine, checkIn } from "@/app/actions";
import { Banners } from "@/components/banners";
import { one, readValue } from "@/lib/page";
import { getSettings, listBookingsForUser } from "@/lib/repo";
import { getCurrentUser } from "@/lib/session";
import { displayStatus } from "@/lib/status";
import { formatDate, formatHourRange, now, slotEnd, slotHasEnded, slotHasStarted, slotStart } from "@/lib/time";

export const metadata = { title: "My bookings" };

export default async function BookingsPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const user = await getCurrentUser();
  if (!user) redirect("/sign-in");
  const sp = await readValue(searchParams);
  const settings = await getSettings();
  const at = now();
  const mine = await listBookingsForUser(user.id);
  const upcoming = mine.filter((booking) => booking.status !== "canceled" && !slotHasEnded(booking.date, booking.startHour, at));
  const earlier = mine.filter((booking) => booking.status === "canceled" || slotHasEnded(booking.date, booking.startHour, at));

  return (
    <div className="stack" data-testid="bookings-page">
      <Banners code={one(sp.e)} notice={one(sp.n)} settings={settings} />
      <h1>My bookings</h1>
      <p className="fine">Check-in opens {settings.checkinLeadMinutes} minutes before the bay time.</p>
      <section>
        <h2>Upcoming</h2>
        {upcoming.length === 0 ? <p>You have no upcoming bay times.</p> : null}
        {upcoming.map((booking) => {
          const opens = slotStart(booking.date, booking.startHour).getTime() - settings.checkinLeadMinutes * 60_000;
          const canCheck = booking.status === "booked" && at.getTime() >= opens && at.getTime() < slotEnd(booking.date, booking.startHour).getTime();
          const canCancel = booking.status === "booked" && !slotHasStarted(booking.date, booking.startHour, at);
          return (
            <article className="visit" key={booking.id}>
              <strong>{booking.bayName}</strong>
              <p>
                {formatDate(booking.date)}
                <br />
                {formatHourRange(booking.startHour)}
              </p>
              <p className="fine">{displayStatus(booking.status, booking.date, booking.startHour, at)}</p>
              {canCheck ? (
                <form action={checkIn}>
                  <input type="hidden" name="bookingId" value={booking.id} />
                  <button className="btn full" type="submit">I'm here</button>
                </form>
              ) : booking.status === "booked" ? (
                <p className="fine">Check-in opens {settings.checkinLeadMinutes} minutes before this bay time.</p>
              ) : null}
              {canCancel ? (
                <form action={cancelMine}>
                  <input type="hidden" name="bookingId" value={booking.id} />
                  <button className="btn danger full" type="submit">Cancel</button>
                </form>
              ) : null}
            </article>
          );
        })}
      </section>
      <section>
        <h2>Earlier</h2>
        {earlier.length === 0 ? <p>Past bookings will show here.</p> : null}
        {earlier.map((booking) => (
          <article className="visit" key={booking.id}>
            <strong>{booking.bayName}</strong>
            <p>
              {formatDate(booking.date)} · {formatHourRange(booking.startHour)}
            </p>
            <span className="tag">{displayStatus(booking.status, booking.date, booking.startHour, at)}</span>
            {displayStatus(booking.status, booking.date, booking.startHour, at) === "Unmarked" ? (
              <p className="fine">The desk can mark showed or no-show.</p>
            ) : null}
          </article>
        ))}
      </section>
    </div>
  );
}

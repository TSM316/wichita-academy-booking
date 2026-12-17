import { chooseCalendar, retrySync } from "@/app/actions";
import { Banners } from "@/components/banners";
import { DEFAULT_CALENDAR_ID } from "@/lib/constants";
import { calendarHintId } from "@/lib/constants";
import { GoogleRequestError } from "@/lib/google/rest";
import { oauthConfigured } from "@/lib/google/oauth";
import { recommendCalendar } from "@/lib/google/payload";
import { googleApiFor } from "@/lib/google/sync";
import { syncLabel } from "@/lib/messages";
import { one, readValue } from "@/lib/page";
import { getGoogleConnection, getSettings, listBookingsWithSync } from "@/lib/repo";
import type { CalendarChoice } from "@/lib/google/payload";
import { formatDate, formatHourRange } from "@/lib/time";

export const metadata = { title: "Google" };

export default async function GooglePage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const sp = await readValue(searchParams);
  const settings = await getSettings();
  const configured = oauthConfigured();
  const connection = await getGoogleConnection();
  const connected = connection?.status === "connected" || connection?.status === "needs_reconnect";
  const change = one(sp.change) === "1";
  const showPicker = Boolean(connection && connection.status === "connected" && (!connection.calendarId || change));
  let calendars: CalendarChoice[] = [];
  let calendarError = "";
  if (showPicker && connection) {
    try {
      calendars = await googleApiFor(connection).listCalendars();
    } catch (error) {
      calendarError = error instanceof GoogleRequestError ? error.message : "Google could not list calendars. Tap Connect Google again.";
    }
  }
  const recommended = recommendCalendar(calendars, calendarHintId());
  const recent = (await listBookingsWithSync()).slice(0, 8);

  return (
    <div className="stack">
      <Banners code={one(sp.e)} notice={one(sp.n)} settings={settings} />
      <h1>Google</h1>
      <p>The sheet in Drive is the tracking record. Bookings, cancellations, and showed or no-show marks are written there on their own. You do not upload or export anything.</p>
      {!configured ? (
        <section className="card">
          <h2>One setup step is still needed</h2>
          <p>The person who put this app online adds the Google sign-in once. After that, you only tap Connect Google. You do not create a service account, and you do not paste sheet or calendar IDs.</p>
          <p className="fine">That one-time step is in the README, under Google.</p>
        </section>
      ) : (
        <form action="/api/google/start" method="post">
          <button className="btn full" type="submit">{connected ? "Reconnect Google" : "Connect Google"}</button>
        </form>
      )}
      {connection?.status === "needs_reconnect" ? (
        <p className="banner bad">Google needs to be connected again. Tap Reconnect Google and sign in with the same account.</p>
      ) : null}
      {connection?.email ? (
        <section className="card">
          <h2>Connected</h2>
          <p>{connection.email}</p>
          {connection.email.toLowerCase() !== DEFAULT_CALENDAR_ID ? (
            <p className="banner info">
              The tracking sheet was created in this Google account's Drive. The academy calendar belongs to {DEFAULT_CALENDAR_ID}. Connect that account, or give this account Make changes to events on the First Tee Wichita Academy calendar.
            </p>
          ) : (
            <p className="fine">This is the academy Google account. The sheet named First Tee Academy Tracking is in its Drive.</p>
          )}
          {connection.spreadsheetUrl ? (
            <a className="btn full" href={connection.spreadsheetUrl} target="_blank" rel="noreferrer">Open the tracking sheet</a>
          ) : null}
          {connection.calendarSummary ? <p className="fine">Calendar: {connection.calendarSummary}</p> : <p className="fine">Pick the calendar next.</p>}
          {connection.calendarId && !change ? <p><a href="/admin/google?change=1">Choose a different calendar</a></p> : null}
          {connection.statusMessage ? <p className="fine">{connection.statusMessage}</p> : null}
        </section>
      ) : null}
      {calendarError ? <p className="banner bad">{calendarError}</p> : null}
      {showPicker && calendars.length > 0 ? (
        <form action={chooseCalendar} className="stack">
          <h2>Which calendar should hold the bay times?</h2>
          {calendars.map((calendar) => (
            <label className={calendar.id === recommended ? "pick recommended" : "pick"} key={calendar.id}>
              <input type="radio" name="calendarId" value={calendar.id} defaultChecked={calendar.id === recommended || (!recommended && calendar.primary)} />
              <span>
                <strong>{calendar.summary || calendar.id}</strong>
                {calendar.id === recommended ? <span className="fine"> Suggested</span> : null}
                <br />
                <span className="fine">{calendar.description || calendar.id}</span>
              </span>
            </label>
          ))}
          <button className="btn full" type="submit">Use this calendar</button>
        </form>
      ) : null}
      <section className="stack">
        <h2>Send status</h2>
        <form action={retrySync}>
          <button className="btn secondary" type="submit">Try sending again</button>
        </form>
        {recent.length === 0 ? <p className="fine">Bookings will show here after the first one.</p> : null}
        {recent.map(({ booking, sync }) => (
          <article className="visit" key={booking.id}>
            <strong>{booking.bayName}</strong>
            <p className="fine">
              {formatDate(booking.date)} · {formatHourRange(booking.startHour)} · {booking.juniorName || booking.parentName}
            </p>
            <p>{syncLabel(sync?.state)}</p>
            {sync?.state === "error" && sync.lastError ? <p className="fine">{sync.lastError}</p> : null}
          </article>
        ))}
      </section>
    </div>
  );
}

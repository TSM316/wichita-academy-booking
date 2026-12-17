import { Banners } from "@/components/banners";
import { drainAllDue } from "@/lib/google/sync";
import { one, readValue } from "@/lib/page";
import { getGoogleConnection, getSettings, listAllBookings, listBookingsForDate } from "@/lib/repo";
import { sheetStatus } from "@/lib/status";
import { chicagoDate, now } from "@/lib/time";

export const metadata = { title: "Admin" };

export default async function AdminHome({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  void drainAllDue().catch(() => undefined);
  const sp = await readValue(searchParams);
  const settings = await getSettings();
  const at = now();
  const today = chicagoDate(at);
  const todays = (await listBookingsForDate(today)).filter((booking) => booking.status !== "canceled");
  const unmarked = (await listAllBookings()).filter((booking) => sheetStatus(booking.status, booking.date, booking.startHour, at) === "unmarked");
  const connection = await getGoogleConnection();
  const connected = connection?.status === "connected";

  return (
    <div className="stack" data-testid="admin-page">
      <Banners code={one(sp.e)} notice={one(sp.n)} settings={settings} />
      <h1>Academy desk</h1>
      <section className="card hero">
        <p className="kicker">Tracking</p>
        <h2>The Google Sheet updates itself</h2>
        <p>Every booking, cancellation, showed mark, and no-show is written to the sheet. There is nothing to upload.</p>
        {connected && connection?.spreadsheetUrl ? (
          <a className="btn full" href={connection.spreadsheetUrl} target="_blank" rel="noreferrer">
            Open the tracking sheet
          </a>
        ) : (
          <a className="btn full" href="/admin/google">Connect Google</a>
        )}
        <p className="fine">
          {connected ? `Connected as ${connection?.email}.` : "Google is not connected yet."}
          {connection?.calendarSummary ? ` Calendar: ${connection.calendarSummary}.` : ""}
        </p>
      </section>
      <section className="card">
        <h2>Today</h2>
        <dl className="stats">
          <div>
            <dt>Booked</dt>
            <dd>{todays.length}</dd>
          </div>
          <div>
            <dt>Unmarked</dt>
            <dd>{unmarked.length}</dd>
          </div>
          <div>
            <dt>Sheet</dt>
            <dd>{connection?.status === "needs_reconnect" ? "Sign in again" : connected ? "Live" : "Off"}</dd>
          </div>
        </dl>
        <p>
          <a href="/today">Open the check-in screen</a>
        </p>
      </section>
    </div>
  );
}

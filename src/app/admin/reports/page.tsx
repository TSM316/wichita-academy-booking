import { Banners } from "@/components/banners";
import { one, readValue } from "@/lib/page";
import { getSettings } from "@/lib/repo";
import { reportForRange, showRate } from "@/lib/reports";
import { addDays, chicagoDate, now } from "@/lib/time";
import { isDateStr } from "@/lib/validators";

export const metadata = { title: "Reports" };

export default async function ReportsPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const sp = await readValue(searchParams);
  const settings = await getSettings();
  const today = chicagoDate(now());
  const requestedStart = one(sp.start);
  const requestedEnd = one(sp.end);
  const start = requestedStart && isDateStr(requestedStart) ? requestedStart : addDays(today, -29);
  const end = requestedEnd && isDateStr(requestedEnd) ? requestedEnd : today;
  const ordered = start <= end;
  const rows = ordered ? await reportForRange(start, end) : [];
  const totals = rows.reduce(
    (sum, row) => {
      sum.bookings += row.bookings;
      sum.shows += row.shows;
      sum.noShows += row.noShows;
      sum.cancellations += row.cancellations;
      sum.unmarked += row.unmarked;
      return sum;
    },
    { bookings: 0, shows: 0, noShows: 0, cancellations: 0, unmarked: 0 },
  );
  return (
    <div className="stack">
      <Banners code={one(sp.e)} notice={one(sp.n)} settings={settings} />
      <h1>Attendance</h1>
      <p>The Summary tab in the Google Sheet is the live all-time record and updates by itself. This page is a date range. The download is only a spare copy.</p>
      {!ordered ? <p className="banner bad">The end date needs to be on or after the start date.</p> : null}
      <form method="get" className="card stack">
        <div className="split">
          <label>
            From
            <input type="date" name="start" defaultValue={start} />
          </label>
          <label>
            Through
            <input type="date" name="end" defaultValue={end} />
          </label>
        </div>
        <button className="btn" type="submit">Show this range</button>
      </form>
      <dl className="stats">
        <div><dt>Bookings</dt><dd>{totals.bookings}</dd></div>
        <div><dt>Shows</dt><dd>{totals.shows}</dd></div>
        <div><dt>No-shows</dt><dd>{totals.noShows}</dd></div>
        <div><dt>Canceled</dt><dd>{totals.cancellations}</dd></div>
        <div><dt>Unmarked</dt><dd>{totals.unmarked}</dd></div>
        <div><dt>Show rate</dt><dd>{showRate(totals.shows, totals.noShows)}</dd></div>
      </dl>
      <p className="fine">Show rate is shows divided by shows plus no-shows. Unmarked hours and cancellations are left out. It reads n/a when nobody has been marked.</p>
      {ordered ? (
        <p>
          <a className="btn secondary" href={`/api/export/reports?start=${start}&end=${end}`}>Download a copy</a>
        </p>
      ) : null}
      {rows.map((row) => (
        <article className="visit" key={row.userId}>
          <strong>{row.juniorName || row.parentName}</strong>
          <p className="fine">{row.parentName} · {row.email}</p>
          <dl className="stats">
            <div><dt>Bookings</dt><dd>{row.bookings}</dd></div>
            <div><dt>Shows</dt><dd>{row.shows}</dd></div>
            <div><dt>No-shows</dt><dd>{row.noShows}</dd></div>
            <div><dt>Canceled</dt><dd>{row.cancellations}</dd></div>
            <div><dt>Show rate</dt><dd>{row.showRate}</dd></div>
          </dl>
        </article>
      ))}
    </div>
  );
}

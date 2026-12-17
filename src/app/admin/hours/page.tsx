import { saveBay, saveHours } from "@/app/actions";
import { Banners } from "@/components/banners";
import { one, readValue } from "@/lib/page";
import { getSettings, listBays, listHours } from "@/lib/repo";
import { formatHour, weekdayName } from "@/lib/time";

export const metadata = { title: "Hours" };

export default async function HoursPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const sp = await readValue(searchParams);
  const settings = await getSettings();
  const hours = await listHours();
  const bays = await listBays();
  return (
    <div className="stack">
      <Banners code={one(sp.e)} notice={one(sp.n)} settings={settings} />
      <h1>Hours</h1>
      <p>Times are Wichita time. A closed day has no open hours.</p>
      <form action={saveHours} className="stack">
        <div className="day-set">
          {hours.map((day) => (
            <fieldset className="card" key={day.dayOfWeek}>
              <legend>{weekdayName(day.dayOfWeek)}</legend>
              <label className="check">
                <input type="checkbox" name={`closed-${day.dayOfWeek}`} defaultChecked={day.closed} />
                Closed
              </label>
              <div className="split">
                <label>
                  Opens
                  <select name={`open-${day.dayOfWeek}`} defaultValue={day.openHour}>
                    {hourOptions(0, 23)}
                  </select>
                </label>
                <label>
                  Closes
                  <select name={`close-${day.dayOfWeek}`} defaultValue={day.closeHour}>
                    {hourOptions(1, 24)}
                  </select>
                </label>
              </div>
            </fieldset>
          ))}
        </div>
        <button className="btn full" type="submit">Save hours</button>
      </form>
      <section className="stack">
        <h2>Bays</h2>
        {bays.map((bay) => (
          <form className="card row-actions" action={saveBay} key={bay.id}>
            <input type="hidden" name="bayId" value={bay.id} />
            <input type="hidden" name="active" value={bay.active ? "0" : "1"} />
            <strong>{bay.name}</strong>
            <span className="fine">{bay.active ? "Open for booking" : "Closed"}</span>
            <button className="btn secondary small" type="submit">{bay.active ? "Close this bay" : "Open this bay"}</button>
          </form>
        ))}
      </section>
    </div>
  );
}

function hourOptions(start: number, end: number) {
  const options = [];
  for (let hour = start; hour <= end; hour += 1) {
    options.push(
      <option key={hour} value={hour}>
        {hour === 24 ? "12:00 AM (midnight)" : formatHour(hour)}
      </option>,
    );
  }
  return options;
}

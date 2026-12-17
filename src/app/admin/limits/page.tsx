import { saveLimits } from "@/app/actions";
import { Banners } from "@/components/banners";
import { one, readValue } from "@/lib/page";
import { getSettings } from "@/lib/repo";

export const metadata = { title: "Limits" };

export default async function LimitsPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const sp = await readValue(searchParams);
  const settings = await getSettings();
  return (
    <div className="stack">
      <Banners code={one(sp.e)} notice={one(sp.n)} settings={settings} />
      <h1>Fairness limits</h1>
      <p>A week is Monday through Sunday, Wichita time. To pause booking, close a day or a bay. These numbers stay at least 1.</p>
      <form action={saveLimits} className="card stack">
        <label>
          Bookings per family per day
          <input name="maxPerDay" type="number" min={1} max={8} required defaultValue={settings.maxPerDay} />
        </label>
        <label>
          Bookings per family per week
          <input name="maxPerWeek" type="number" min={1} max={21} required defaultValue={settings.maxPerWeek} />
        </label>
        <label>
          How many days ahead booking opens
          <input name="advanceDays" type="number" min={1} max={60} required defaultValue={settings.advanceDays} />
        </label>
        <label>
          Minutes before a bay time that a family can tap I'm here
          <input name="checkinLeadMinutes" type="number" min={0} max={180} required defaultValue={settings.checkinLeadMinutes} />
        </label>
        <button className="btn full" type="submit">Save limits</button>
      </form>
    </div>
  );
}

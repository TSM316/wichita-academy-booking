import { deleteBlockAction, saveBlock } from "@/app/actions";
import { Banners } from "@/components/banners";
import { one, readValue } from "@/lib/page";
import { getSettings, listBays, listBlocks } from "@/lib/repo";
import { chicagoDate, formatDate, formatHour, now } from "@/lib/time";

export const metadata = { title: "Blocks" };

export default async function BlocksPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const sp = await readValue(searchParams);
  const settings = await getSettings();
  const bays = await listBays();
  const blocks = await listBlocks();
  const today = chicagoDate(now());
  return (
    <div className="stack">
      <Banners code={one(sp.e)} notice={one(sp.n)} settings={settings} />
      <h1>Block off time</h1>
      <p>Use this for lessons, tournaments, or a bay that is down. Families see the hour as unavailable.</p>
      <form action={saveBlock} className="card stack">
        <label>
          Bay
          <select name="bayId" defaultValue="">
            <option value="">All bays</option>
            {bays.map((bay) => (
              <option key={bay.id} value={bay.id}>{bay.name}</option>
            ))}
          </select>
        </label>
        <div className="split">
          <label>
            Start date
            <input type="date" name="startDate" required defaultValue={today} />
          </label>
          <label>
            End date
            <input type="date" name="endDate" required defaultValue={today} />
          </label>
        </div>
        <label className="check">
          <input type="checkbox" name="allDay" defaultChecked />
          All day
        </label>
        <div className="split">
          <label>
            From
            <select name="startHour" defaultValue={15}>
              {hourOptions(0, 23)}
            </select>
          </label>
          <label>
            Until
            <select name="endHour" defaultValue={16}>
              {hourOptions(1, 24)}
            </select>
          </label>
        </div>
        <label>
          Reason families will see
          <input name="reason" maxLength={120} placeholder="Team talk" />
        </label>
        <button className="btn full" type="submit">Add block</button>
      </form>
      <section className="stack">
        <h2>Current blocks</h2>
        {blocks.length === 0 ? <p>No blocks.</p> : null}
        {blocks.map((block) => (
          <article className="visit" key={block.id}>
            <strong>{block.bayName || "All bays"}</strong>
            <p>
              {formatDate(block.startDate)}
              {block.endDate !== block.startDate ? ` through ${formatDate(block.endDate)}` : ""}
            </p>
            <p className="fine">
              {block.allDay || block.startHour === null || block.endHour === null
                ? "All day"
                : `${formatHour(block.startHour)} to ${formatHour(block.endHour)}`}
              {block.reason ? ` · ${block.reason}` : ""}
            </p>
            <form action={deleteBlockAction}>
              <input type="hidden" name="blockId" value={block.id} />
              <button className="btn danger small" type="submit">Remove</button>
            </form>
          </article>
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

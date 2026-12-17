import { Banners } from "@/components/banners";
import { ACADEMY_PHONE } from "@/lib/constants";
import { listSlots } from "@/lib/booking";
import { one, readValue } from "@/lib/page";
import { getSettings, listBays } from "@/lib/repo";
import { getCurrentUser } from "@/lib/session";
import { chicagoDate, formatDate, now } from "@/lib/time";

export const metadata = { title: "Book a bay" };

export default async function HomePage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const sp = await readValue(searchParams);
  const user = await getCurrentUser();
  const settings = await getSettings();
  if (!user) {
    return (
      <div className="stack">
        <p className="kicker">Wichita Golf Marathon</p>
        <h1>Book a practice bay</h1>
        <AcademyRule />
        <p>Families reserve one hour at a time at the First Tee Junior Academy.</p>
        <p>The bays are ForeSight Bay, Full Swing Bay, Rapsodo Bay 1, Rapsodo Bay 2, and Study Hall.</p>
        <a className="btn full" href="/sign-in">Sign in</a>
        <a className="btn secondary full" href="/sign-up">Create account</a>
        <p className="fine">Questions: {ACADEMY_PHONE}</p>
      </div>
    );
  }
  const today = chicagoDate(now());
  const bays = await listBays();
  const cards = [];
  for (const bay of bays) {
    const slots = await listSlots(bay.id, today, user.id);
    const open = slots.slots.filter((slot) => slot.state === "open").length;
    const detail = !bay.active || slots.bayClosed || slots.dayClosed ? "Closed today" : `${open} open hour${open === 1 ? "" : "s"} today`;
    cards.push(
      <a className="bay" key={bay.id} href={`/bays/${bay.id}`}>
        <span>{bay.name}</span>
        <small>{detail}</small>
      </a>,
    );
  }
  return (
    <div className="stack" data-testid="home">
      <Banners code={one(sp.e)} notice={one(sp.n)} settings={settings} />
      <h1>{user.juniorName ? `Booking for ${user.juniorName}` : `Hello, ${user.parentName}`}</h1>
      <AcademyRule />
      <p>Choose a bay, then pick an open hour. Each booking is one hour.</p>
      {cards}
      <p className="fine">
        {formatDate(today)}. Booking is open {settings.advanceDays} days ahead.
      </p>
    </div>
  );
}

function AcademyRule() {
  return (
    <div className="banner info rule" role="note">
      <span className="kicker">Academy rule</span>
      Juniors must be accompanied by an adult First Tee coach.
    </div>
  );
}

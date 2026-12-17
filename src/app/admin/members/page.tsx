import { saveMemberActive, saveMemberRole } from "@/app/actions";
import { Banners } from "@/components/banners";
import { one, readValue } from "@/lib/page";
import { getSettings, listUsers } from "@/lib/repo";
import { getCurrentUser } from "@/lib/session";
import { redirect } from "next/navigation";

export const metadata = { title: "Members" };

const ROLES = [
  ["member", "Family"],
  ["staff", "Desk"],
  ["admin", "Owner"],
] as const;

export default async function MembersPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const actor = await getCurrentUser();
  if (!actor) redirect("/sign-in");
  const sp = await readValue(searchParams);
  const settings = await getSettings();
  const users = await listUsers();
  return (
    <div className="stack">
      <Banners code={one(sp.e)} notice={one(sp.n)} settings={settings} />
      <h1>Members</h1>
      <p>Paused accounts cannot sign in. Keep at least one owner.</p>
      {users.map((user) => (
        <article className="visit" key={user.id}>
          <strong>{user.juniorName || user.parentName}</strong>
          <p>
            {user.parentName}
            <br />
            {user.email}
            <br />
            <a href={`tel:${user.phone}`}>{user.phone}</a>
          </p>
          {user.id === actor.id ? (
            <p className="fine">This is your account. Change the password from Account.</p>
          ) : (
            <div className="stack">
              <form action={saveMemberRole} className="row-actions">
                <input type="hidden" name="userId" value={user.id} />
                <label>
                  Role
                  <select name="role" defaultValue={user.role}>
                    {ROLES.map(([value, label]) => (
                      <option key={value} value={value}>{label}</option>
                    ))}
                  </select>
                </label>
                <button className="btn secondary small" type="submit">Save role</button>
              </form>
              <form action={saveMemberActive}>
                <input type="hidden" name="userId" value={user.id} />
                <input type="hidden" name="active" value={user.active ? "0" : "1"} />
                <button className={user.active ? "btn danger small" : "btn small"} type="submit">
                  {user.active ? "Pause account" : "Restore account"}
                </button>
              </form>
            </div>
          )}
        </article>
      ))}
    </div>
  );
}

import { redirect } from "next/navigation";
import { signOut } from "@/app/actions";
import { Banners } from "@/components/banners";
import { PasswordForm } from "@/components/forms";
import { one, readValue } from "@/lib/page";
import { getSettings } from "@/lib/repo";
import { getCurrentUser } from "@/lib/session";

export const metadata = { title: "Account" };

export default async function AccountPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const user = await getCurrentUser();
  if (!user) redirect("/sign-in");
  const sp = await readValue(searchParams);
  const settings = await getSettings();
  return (
    <div className="stack">
      <Banners code={one(sp.e)} notice={one(sp.n)} settings={settings} />
      <h1>Account</h1>
      <section className="card">
        <p>
          <strong>{user.parentName}</strong>
        </p>
        {user.juniorName ? <p>Junior: {user.juniorName}</p> : <p>{user.role === "admin" ? "Owner account" : "Staff account"}</p>}
        <p>{user.email}</p>
        <p>
          <a href={`tel:${user.phone}`}>{user.phone}</a>
        </p>
        {user.role === "admin" ? <a className="btn full" href="/admin">Academy admin</a> : null}
      </section>
      <section className="card">
        <h2>Password</h2>
        <PasswordForm />
      </section>
      <form action={signOut}>
        <button className="btn secondary full" type="submit">Sign out</button>
      </form>
    </div>
  );
}

import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { getCurrentUser } from "@/lib/session";

const LINKS = [
  ["/admin", "Overview"],
  ["/today", "Today"],
  ["/admin/bookings", "Bookings"],
  ["/admin/members", "Members"],
  ["/admin/hours", "Hours"],
  ["/admin/blocks", "Blocks"],
  ["/admin/limits", "Limits"],
  ["/admin/reports", "Reports"],
  ["/admin/google", "Google"],
];

export default async function AdminLayout({ children }: { children: React.ReactNode }) {
  const user = await getCurrentUser();
  if (!user) redirect("/sign-in");
  if (user.role !== "admin") redirect("/");
  const path = (await headers()).get("x-pathname") || "";
  return (
    <div className="stack">
      <nav className="subnav" aria-label="Admin">
        {LINKS.map(([href, label]) => (
          <a key={href} href={href} aria-current={path === href ? "page" : undefined}>
            {label}
          </a>
        ))}
      </nav>
      {children}
    </div>
  );
}

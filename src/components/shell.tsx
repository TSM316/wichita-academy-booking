import { FOOTER_TEXT } from "@/lib/constants";
import type { User } from "@/lib/types";
import { headers } from "next/headers";
import { RegisterServiceWorker } from "./service-worker";

export async function Shell({ user, children }: { user: User | null; children: React.ReactNode }) {
  const path = (await headers()).get("x-pathname") || "";
  const items = navItems(user);
  return (
    <>
      <RegisterServiceWorker />
      <header className="top">
        <div className="top-inner">
          <a className="brand" href="/">
            <span className="kicker">First Tee · Wichita</span>
            <strong>Junior Academy</strong>
          </a>
          {user ? <span className="who">{user.juniorName || user.parentName}</span> : <a className="signin" href="/sign-in">Sign in</a>}
        </div>
      </header>
      <main>{children}</main>
      <footer className="footer">
        <p className="footer-inner">{FOOTER_TEXT}</p>
      </footer>
      {user ? (
        <nav className="nav" aria-label="Main">
          {items.map((item) => (
            <a key={item.href} href={item.href} aria-current={current(path, item.href) ? "page" : undefined}>
              {item.label}
            </a>
          ))}
        </nav>
      ) : null}
    </>
  );
}

function navItems(user: User | null) {
  const items = [
    { href: "/", label: "Book" },
    { href: "/bookings", label: "My bookings" },
  ];
  if (user && (user.role === "admin" || user.role === "staff")) items.push({ href: "/today", label: "Today" });
  items.push({ href: "/account", label: "Account" });
  return items;
}

function current(path: string, href: string): boolean {
  if (href === "/") return path === "/";
  return path === href || path.startsWith(`${href}/`);
}

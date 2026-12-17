import "@fontsource/fraunces/600.css";
import "@fontsource/source-sans-3/400.css";
import "@fontsource/source-sans-3/600.css";
import type { Metadata, Viewport } from "next";
import { Shell } from "@/components/shell";
import { bootstrap } from "@/lib/bootstrap";
import { hostedApp } from "@/lib/sql";
import { drainAllDue, startSyncLoop } from "@/lib/google/sync";
import { getCurrentUser } from "@/lib/session";
import "./globals.css";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

export const viewport: Viewport = {
  themeColor: "#1c4534",
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
};

export const metadata: Metadata = {
  title: { default: "First Tee Junior Academy", template: "%s · First Tee Academy" },
  description: "Book a practice bay at the First Tee Junior Academy in Wichita.",
  applicationName: "Bay Booking",
  manifest: "/manifest.webmanifest",
  appleWebApp: { capable: true, title: "Bay Booking", statusBarStyle: "default" },
  icons: {
    icon: [
      { url: "/icons/icon-192.png", sizes: "192x192", type: "image/png" },
      { url: "/icons/icon-512.png", sizes: "512x512", type: "image/png" },
    ],
    apple: "/icons/icon-192.png",
  },
  robots: { index: false, follow: false },
};

export default async function RootLayout({ children }: { children: React.ReactNode }) {
  await bootstrap({ demo: process.env.SEED_DEMO === "1" });
  startSyncLoop();
  if (hostedApp()) void drainAllDue();
  const user = await getCurrentUser();
  return (
    <html lang="en">
      <body>
        <Shell user={user}>{children}</Shell>
      </body>
    </html>
  );
}

import { bookingsCsv } from "@/lib/csv";
import { listAllBookings, listBookingsForDate } from "@/lib/repo";
import { getCurrentUser } from "@/lib/session";
import { isDateStr } from "@/lib/validators";

export async function GET(request: Request) {
  const user = await getCurrentUser();
  if (!user || user.role !== "admin") {
    return new Response("Sign in as the owner.", { status: 401 });
  }
  const date = new URL(request.url).searchParams.get("date") || "";
  const bookings = date && isDateStr(date) ? await listBookingsForDate(date) : await listAllBookings();
  const filename = date && isDateStr(date) ? `academy-bookings-${date}.csv` : "academy-bookings.csv";
  return new Response(bookingsCsv(bookings), {
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="${filename}"`,
      "Cache-Control": "no-store",
    },
  });
}

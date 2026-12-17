import { reportCsv } from "@/lib/csv";
import { reportForRange } from "@/lib/reports";
import { getCurrentUser } from "@/lib/session";
import { isDateStr } from "@/lib/validators";

export async function GET(request: Request) {
  const user = await getCurrentUser();
  if (!user || user.role !== "admin") {
    return new Response("Sign in as the owner.", { status: 401 });
  }
  const url = new URL(request.url);
  const start = url.searchParams.get("start") || "";
  const end = url.searchParams.get("end") || "";
  if (!isDateStr(start) || !isDateStr(end) || start > end) {
    return new Response("Choose a start date and an end date.", { status: 400 });
  }
  return new Response(reportCsv(await reportForRange(start, end)), {
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="academy-attendance-${start}-to-${end}.csv"`,
      "Cache-Control": "no-store",
    },
  });
}

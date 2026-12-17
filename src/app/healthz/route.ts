export const dynamic = "force-dynamic";
export const runtime = "nodejs";

export function GET(): Response {
  return new Response("ok", {
    status: 200,
    headers: { "cache-control": "no-store" },
  });
}

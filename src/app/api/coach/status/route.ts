/**
 * GET /api/coach/status — whether AI answers are available to the signed-in
 * user, and how many of today's requests they have used.
 *
 * Reading the Authorization header makes this request-time (never
 * prerendered) under Cache Components; no `runtime`/`dynamic` exports are
 * allowed or needed. Logic: src/lib/ai/handler.ts.
 */
import { getCoachDeps } from "@/lib/ai/deps";
import { handleStatusRequest } from "@/lib/ai/handler";

export async function GET(request: Request): Promise<Response> {
  const result = await handleStatusRequest(getCoachDeps(), {
    authorization: request.headers.get("authorization"),
  });
  return Response.json(result.body, { status: result.status, headers: { "cache-control": "no-store" } });
}

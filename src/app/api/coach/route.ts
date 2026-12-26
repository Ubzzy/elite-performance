/**
 * POST /api/coach — optional AI coach answers.
 *
 * Runtime/caching: this project enables Cache Components, which requires the
 * default Node.js runtime and rejects the `runtime` and `dynamic` route segment
 * exports (see node_modules/next/dist/docs/.../route-segment-config/runtime.md).
 * So there are none here: the handler runs on Node.js (needed for node:crypto
 * and the service-role client), and POST handlers are never cached. Responses
 * also carry `Cache-Control: no-store`.
 *
 * All logic lives in src/lib/ai/handler.ts (unit-tested).
 */
import { getCoachDeps } from "@/lib/ai/deps";
import { handleCoachRequest } from "@/lib/ai/handler";

/** Generous upper bound for a valid body (question + 6 history messages + 6000-char summary). */
const MAX_BODY_BYTES = 32 * 1024;

const NO_STORE = { "cache-control": "no-store" };

export async function POST(request: Request): Promise<Response> {
  const authorization = request.headers.get("authorization");

  let body: unknown = null;
  const declared = Number(request.headers.get("content-length") ?? "0");
  if (Number.isFinite(declared) && declared > MAX_BODY_BYTES) {
    return Response.json({ error: "invalid_request" }, { status: 413, headers: NO_STORE });
  }
  try {
    const text = await request.text();
    if (new TextEncoder().encode(text).byteLength > MAX_BODY_BYTES) {
      return Response.json({ error: "invalid_request" }, { status: 413, headers: NO_STORE });
    }
    body = text ? JSON.parse(text) : null;
  } catch {
    body = null; // handled as invalid_request after authentication
  }

  const result = await handleCoachRequest(getCoachDeps(), { authorization, body });
  return Response.json(result.body, { status: result.status, headers: NO_STORE });
}

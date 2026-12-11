import { clientKey, createRateLimiter, tooManyRequests } from "@/lib/api/rate-limit";
import { getStatus } from "@/lib/status/check";

export const dynamic = "force-dynamic";

const NO_STORE = { "cache-control": "no-store" };
const limiter = createRateLimiter({ limit: 30, windowMs: 60_000 });

/**
 * The live report /tools shows, as JSON. The answer is HTTP 200 whenever
 * the checks ran, whatever they found: read `overall` ("operational",
 * "degraded" or "down") and each entry of `checks`.
 */
export async function GET(req: Request): Promise<Response> {
  const allowed = limiter.check(clientKey(req));
  if (!allowed.ok) return tooManyRequests(allowed.retryAfterSeconds);
  return Response.json(await getStatus(), { headers: NO_STORE });
}

import { clientKey, createRateLimiter, tooManyRequests } from "@/lib/rate-limit";
import { getStatus } from "@/lib/status";

export const dynamic = "force-dynamic";

const NO_STORE = { "cache-control": "no-store" };
const limiter = createRateLimiter({ limit: 30, windowMs: 60_000 });

/**
 * The live checks of the public test gateway (lib/status.ts), as JSON: the
 * "Live checks" panel and the live badge on /tools and the homepage read it,
 * and so does the README badge. The answer is HTTP 200 whenever the checks
 * ran, whatever they found: read `overall` ("operational", "degraded" or
 * "down"), `checkedAt` and each entry of `checks` (five, the fee payer last).
 */
export async function GET(req: Request): Promise<Response> {
  const allowed = limiter.check(clientKey(req));
  if (!allowed.ok) return tooManyRequests(allowed.retryAfterSeconds);
  return Response.json(await getStatus(), { headers: NO_STORE });
}

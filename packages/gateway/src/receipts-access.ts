import { createHash, timingSafeEqual } from "node:crypto";
import { MIN_RECEIPTS_TOKEN_LENGTH, RECEIPTS_TOKEN_ENV, type EnvSource } from "@cascet/core";

/**
 * Access to `GET /receipts` (`receipts.expose`). Receipts name each payer,
 * the tool, the amount and the time, which the chain does not show together,
 * so the route is off by default and, when exposed, answers only the bearer
 * of CASCET_RECEIPTS_TOKEN.
 */

/** What an RFC 6750 bearer token may contain. */
const BEARER_TOKEN = /^[A-Za-z0-9\-._~+/]+=*$/;

/**
 * The receipts token in `env`, for `receipts.expose: "token"`. Throws,
 * naming the variable and never its value, when it is unset, shorter than
 * {@link MIN_RECEIPTS_TOKEN_LENGTH} or not a bearer token.
 */
export function receiptsTokenFrom(env: EnvSource): string {
  const token = (Object.hasOwn(env, RECEIPTS_TOKEN_ENV) ? env[RECEIPTS_TOKEN_ENV] : undefined)?.trim();
  if (!token) {
    throw new Error(
      `${RECEIPTS_TOKEN_ENV} is not set: receipts.expose is "token", so set it to a random secret ` +
        `(openssl rand -hex 32) in the gateway's environment, or set receipts.expose to "off"`,
    );
  }
  if (token.length < MIN_RECEIPTS_TOKEN_LENGTH || !BEARER_TOKEN.test(token)) {
    throw new Error(
      `${RECEIPTS_TOKEN_ENV} must be at least ${MIN_RECEIPTS_TOKEN_LENGTH} letters, digits or "-._~+/" characters: ` +
        "generate one with openssl rand -hex 32",
    );
  }
  return token;
}

/**
 * Whether an Authorization header carries `token` as its bearer token. The
 * comparison takes the same time whatever the header holds (both sides are
 * hashed first, so their lengths do not matter either).
 */
export function hasReceiptsAccess(authorization: string | undefined, token: string): boolean {
  const match = /^Bearer +(\S+) *$/i.exec(authorization ?? "");
  const given = createHash("sha256").update(match?.[1] ?? "").digest();
  const expected = createHash("sha256").update(token).digest();
  return timingSafeEqual(given, expected) && match !== null;
}

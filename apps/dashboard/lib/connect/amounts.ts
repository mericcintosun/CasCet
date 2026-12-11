/** Amounts on /connect and /sell: whole tokens as typed, and the raw integer units the CLI and the gateway use. */

export type AmountResult = { ok: true; raw: string } | { ok: false; error: string };

/** Whole tokens with decimals ("0.25") → raw integer units, exactly (BigInt, no floats). */
export function tokensToRaw(input: string, decimals: number): AmountResult {
  const s = input.trim();
  if (!s) return { ok: false, error: "required" };
  if (!Number.isInteger(decimals) || decimals < 0 || decimals > 18) return { ok: false, error: "token decimals must be 0-18" };
  if (!/^\d+(\.\d+)?$/.test(s)) return { ok: false, error: "enter a positive number such as 0.5" };
  const [int = "0", frac = ""] = s.split(".");
  if (frac.length > decimals) return { ok: false, error: `this token has ${decimals} decimals; use at most ${decimals} digits after the point` };
  const raw = BigInt(int + frac.padEnd(decimals, "0"));
  if (raw <= 0n) return { ok: false, error: "must be greater than zero" };
  const str = raw.toString();
  if (str.length > 40) return { ok: false, error: "too large" };
  return { ok: true, raw: str };
}

/** Raw integer units → exact decimal token string ("250000000", 9 → "0.25"). */
export function rawToTokens(raw: bigint | string, decimals: number): string {
  const v = typeof raw === "bigint" ? raw : /^\d+$/.test(raw) ? BigInt(raw) : 0n;
  if (decimals <= 0) return v.toString();
  const base = 10n ** BigInt(decimals);
  const frac = (v % base).toString().padStart(decimals, "0").replace(/0+$/, "");
  return frac ? `${v / base}.${frac}` : (v / base).toString();
}

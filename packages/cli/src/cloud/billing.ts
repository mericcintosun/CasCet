import { createInterface } from "node:readline/promises";
import { createPayingFetch, PaymentRefusedError } from "@cascet/client";
import { normalizePackageHash, normalizePayTo, OFFICIAL_WCSPR_PACKAGES } from "@cascet/core";
import { checkArgs, CliError, type ParsedArgs } from "../args.js";
import { cloudEnv, cloudFetch, CLOUD_COMMON_FLAGS, CLOUD_TIMEOUT_MS, dropSession, login, type CloudEnv } from "./http.js";

/**
 * `cascet cloud plans | buy <sku> | status` (design §6). `buy` pays CasCet's
 * own billing gateway with the normal x402 client, pinned to the revenue
 * account the buyer names (--payto / CASCET_CLOUD_PAYTO), never to whatever
 * the server says, and only in the official Wrapped CSPR (CX402, CasCet's
 * test token, on testnet only).
 */

const TESTNET = "casper:casper-test";
/** CasCet's own test token (testnet only). */
const CX402_TESTNET = "cb65a928f8e1b7ce172bddd075c10dd0de8bcfd9cf808c799fd409766a1735c3";
/** A paid call may take this long (verify, settle first, tool). */
export const BUY_TIMEOUT_MS = 200_000;
export const UNKNOWN_OUTCOME =
  "The payment may have gone through; do not pay again. Run `cascet cloud status` in a few minutes: a settled payment shows up there with its transaction.";

const BUY_FLAGS = Object.freeze({ ...CLOUD_COMMON_FLAGS, "--yes": "switch", "--max": "value" } as const);

export interface BillingIo {
  env?: NodeJS.ProcessEnv;
  out?: (line: string) => void;
  /** Ask the buyer to confirm (default: a y/N prompt on a terminal). */
  confirm?: (question: string) => Promise<boolean>;
}

export async function run(args: ParsedArgs, io: BillingIo = {}): Promise<void> {
  const out = io.out ?? ((line: string) => console.log(line));
  switch (args.command) {
    case "plans":
      checkArgs({ ...args, command: "cloud plans" }, CLOUD_COMMON_FLAGS, 0);
      return plans(cloudEnv(args, io.env), out);
    case "status":
      checkArgs({ ...args, command: "cloud status" }, CLOUD_COMMON_FLAGS, 0);
      return status(cloudEnv(args, io.env), out);
    case "buy":
      checkArgs({ ...args, command: "cloud buy" }, BUY_FLAGS, 1);
      return buy(args, io, out);
    default:
      throw new CliError(`unknown cloud command "${String(args.command)}"`);
  }
}

export function explorerTx(network: string, txHash: string): string {
  return `https://${network === TESTNET ? "testnet." : ""}cspr.live/transaction/${txHash}`;
}

/** Raw units of a 9-decimal token as "5.85". */
export function formatToken(raw: string, decimals = 9): string {
  const value = BigInt(raw);
  const scale = 10n ** BigInt(decimals);
  const frac = (value % scale).toString().padStart(decimals, "0").replace(/0+$/, "");
  return `${value / scale}${frac ? `.${frac}` : ""}`;
}

/** Token package (bare hex) → symbol, for the tokens this command pays in on `network`. */
export function payableAssets(network: string): Map<string, string> {
  const assets = new Map<string, string>();
  const wcspr = OFFICIAL_WCSPR_PACKAGES[network];
  if (wcspr) assets.set(wcspr, "WCSPR");
  if (network === TESTNET) assets.set(CX402_TESTNET, "CX402");
  return assets;
}

export interface Offer {
  network: string;
  payTo: string;
  asset: string;
  symbol: string;
  amount: string;
}

/**
 * Pick the option of a 402 this buyer may pay: the configured network, the
 * pinned revenue account, and WCSPR (CX402 on testnet only). Throws a
 * CliError naming the reason otherwise; nothing has been signed.
 */
export function chooseOffer(accepts: unknown, env: Pick<CloudEnv, "network">, pinnedPayTo: string): Offer {
  const options = Array.isArray(accepts) ? (accepts as Array<Record<string, unknown>>) : [];
  if (options.length === 0) throw new CliError("the server's 402 offers no payment option; nothing was paid");
  const assets = payableAssets(env.network);
  const reasons: string[] = [];
  for (const option of options) {
    if (typeof option !== "object" || option === null) continue;
    const network = String(option.network ?? "");
    let payTo = "";
    try {
      payTo = normalizePayTo(String(option.payTo ?? ""));
    } catch {
      reasons.push("an option names an invalid payTo");
      continue;
    }
    const asset = normalizePackageHash(String(option.asset ?? ""));
    const amount = String(option.amount ?? "");
    if (network !== env.network) reasons.push(`network ${network.slice(0, 40)} is not ${env.network}`);
    else if (payTo !== pinnedPayTo) reasons.push(`it asks to pay ${payTo}, not the pinned CasCet account ${pinnedPayTo}`);
    else if (!assets.has(asset)) reasons.push(`token ${asset.slice(0, 64)} is not ${[...assets.values()].join(" or ")} on ${env.network}`);
    else if (!/^[1-9]\d{0,39}$/.test(amount)) reasons.push("an option has an invalid amount");
    else return { network, payTo, asset, symbol: assets.get(asset)!, amount };
  }
  throw new CliError(`refusing to pay: ${[...new Set(reasons)].join("; ")}. Nothing was signed.`);
}

function decodeHeader(value: string | null): Record<string, unknown> | undefined {
  if (!value) return undefined;
  try {
    const parsed = JSON.parse(Buffer.from(value, "base64").toString("utf8")) as unknown;
    return typeof parsed === "object" && parsed !== null ? (parsed as Record<string, unknown>) : undefined;
  } catch {
    return undefined;
  }
}

async function readJson(res: Response): Promise<Record<string, any>> {
  const text = await res.text().catch(() => "");
  try {
    const parsed = JSON.parse(text) as unknown;
    return typeof parsed === "object" && parsed !== null ? (parsed as Record<string, any>) : {};
  } catch {
    return {};
  }
}

function errorMessage(body: Record<string, any>, status: number): string {
  const error = body.error;
  const message = typeof error === "string" ? error : typeof error?.message === "string" ? error.message : `HTTP ${status}`;
  return message.slice(0, 300);
}

function pinnedPayTo(env: CloudEnv): string {
  if (!env.payTo) {
    throw new CliError("pin CasCet's revenue account with --payto=<00 + 64 hex> or CASCET_CLOUD_PAYTO: the CLI never pays an account only the server names");
  }
  try {
    const payTo = normalizePayTo(env.payTo);
    if (!payTo.startsWith("00")) throw new Error("not an account hash");
    return payTo;
  } catch {
    throw new CliError('--payto must be an account hash ("00" + 64 hex or "account-hash-<64 hex>")');
  }
}

async function defaultConfirm(question: string): Promise<boolean> {
  if (!process.stdin.isTTY) throw new CliError("not a terminal: confirm with --yes --max=<raw amount>");
  const rl = createInterface({ input: process.stdin, output: process.stderr });
  try {
    return /^y(es)?$/i.test((await rl.question(`${question} [y/N] `)).trim());
  } finally {
    rl.close();
  }
}

async function buy(args: ParsedArgs, io: BillingIo, out: (line: string) => void): Promise<void> {
  const sku = args.positionals[0];
  if (!sku || !/^[a-z0-9_]{1,64}$/.test(sku)) throw new CliError("usage: cascet cloud buy <sku> --payto=<CasCet revenue account> [--yes --max=<raw>] (see cascet cloud plans)");
  const env = cloudEnv(args, io.env);
  const payTo = pinnedPayTo(env);
  const yes = args.flags.has("--yes");
  const max = args.flags.get("--max");
  if (yes && (max === undefined || !/^[1-9]\d{0,39}$/.test(max))) throw new CliError("--yes needs --max=<raw token amount> (the most you agree to pay)");

  const { token } = await login(env);
  const url = `${env.url}/pay/tools/${sku}`;
  const init = (): RequestInit => ({
    method: "POST",
    headers: { authorization: `Bearer ${token}`, "content-type": "application/json", accept: "application/json" },
    body: "{}",
    redirect: "manual",
  });

  // 1. Unpaid call: read the 402 and check it against the pin before anything is signed.
  let first: Response;
  try {
    first = await fetch(url, { ...init(), signal: AbortSignal.timeout(CLOUD_TIMEOUT_MS) });
  } catch (err) {
    throw new CliError(`cannot reach CasCet Cloud: ${err instanceof Error ? err.message : String(err)}`);
  }
  if (first.status === 401) {
    dropSession(env);
    throw new CliError("the session expired: run the command again (or cascet cloud login)");
  }
  if (first.status !== 402) {
    const body = await readJson(first);
    throw new CliError(`CasCet Cloud did not offer a payment (HTTP ${first.status}): ${errorMessage(body, first.status)}. Nothing was charged.`);
  }
  await first.body?.cancel().catch(() => undefined);
  const challenge = decodeHeader(first.headers.get("payment-required"));
  const offer = chooseOffer(challenge?.accepts, env, payTo);

  // 2. Check the amount against the published plan and its rate, show both, get consent.
  const quote = await planQuote(env, sku, offer);
  out(`${sku}: ${formatToken(offer.amount)} ${offer.symbol} (${offer.amount} raw) to ${offer.payTo} on ${offer.network}`);
  out(`  = ${quote.priceUsd} at ${quote.tokensPerUsd} ${offer.symbol}/USD (rate set ${quote.rateSetAt})`);
  if (yes) {
    if (BigInt(offer.amount) > BigInt(max!)) throw new CliError(`the price ${offer.amount} raw is above --max=${max}; nothing was paid`);
  } else {
    const ok = await (io.confirm ?? defaultConfirm)(`Pay ${formatToken(offer.amount)} ${offer.symbol}?`);
    if (!ok) throw new CliError("not paid");
  }

  // 3. Pay: the client re-checks payTo, token, network and the amount itself.
  const paying = await createPayingFetch({
    privateKeyPath: env.keyPath!,
    keyAlgorithm: env.keyAlgorithm,
    networks: [env.network],
    allowedPayTo: [payTo],
    allowedAssets: [offer.asset],
    budget: { maxPerCallRaw: offer.amount, maxSessionRaw: offer.amount },
    timeoutMs: BUY_TIMEOUT_MS,
  });
  let res: Response;
  try {
    res = (await paying.fetch(url, init())) as Response;
  } catch (err) {
    if (err instanceof PaymentRefusedError) throw new CliError(`${err.message}. Nothing was signed.`);
    throw new CliError(`${err instanceof Error ? err.message : String(err)}\n${UNKNOWN_OUTCOME}`);
  }
  const body = await readJson(res);
  if (res.status === 402) {
    throw new CliError(`the payment did not settle: ${errorMessage(body, 402)}. Nothing was charged.`);
  }
  if (body.error) {
    const data = body.error.data as { status?: string; cascet?: string; txHash?: string } | undefined;
    const message = errorMessage(body, res.status);
    if (data?.cascet === "admission" || /nothing was charged/i.test(message)) throw new CliError(message);
    if (data?.txHash) out(`transaction: ${data.txHash}\n  ${explorerTx(env.network, data.txHash)}`);
    throw new CliError(`${message}\n${UNKNOWN_OUTCOME}`);
  }
  const result = body.result as { content?: Array<{ text?: string }>; isError?: boolean; _meta?: { cascet?: { txHash?: string } } } | undefined;
  if (!res.ok || !result) throw new CliError(`CasCet Cloud answered HTTP ${res.status}.\n${UNKNOWN_OUTCOME}`);
  const txHash = result._meta?.cascet?.txHash;
  if (txHash) out(`✅ paid: transaction ${txHash}\n  ${explorerTx(env.network, txHash)}`);
  const text = result.content?.[0]?.text ?? "";
  if (result.isError) {
    // Settled (or possibly settled) but not granted yet: never report success to a script.
    throw new CliError(`${text.slice(0, 300)}\n${UNKNOWN_OUTCOME}`);
  }
  try {
    const granted = JSON.parse(text) as { paymentId?: string; effects?: Array<Record<string, unknown>> };
    out(`payment ${String(granted.paymentId)}`);
    for (const effect of granted.effects ?? []) out(`  ${describeEffect(effect)}`);
  } catch {
    out(text.slice(0, 300));
  }
  out("See `cascet cloud status`.");
}

function describeEffect(effect: Record<string, unknown>): string {
  switch (effect.kind) {
    case "subscription":
      return `${String(effect.product)} until ${String(effect.endsAt)}`;
    case "credit":
      return `credit +${String(effect.creditNano)} nano-USD`;
    case "order":
      return `order ${String(effect.orderId)} (${String(effect.hours)} hours): send your intake with cascet cloud support`;
    default:
      return JSON.stringify(effect).slice(0, 200);
  }
}

interface PlansAnswer {
  network: string;
  payTo: string;
  salesOpen: boolean;
  assets: Array<{ id: string; symbol: string; packageHash?: string; tokensPerUsd?: string; rateSetAt?: string }>;
  plans: Array<{ sku: string; kind: string; title: string; priceUsd?: string | null; amountsRaw: Record<string, string | null> }>;
}

/**
 * The plan's USD price and rate for the offered token, from GET /v1/plans.
 * Refuses when the 402 amount is not the plan's amount (a mistyped rate or a
 * changed price shows up here, before anything is signed).
 */
async function planQuote(env: CloudEnv, sku: string, offer: Offer): Promise<{ priceUsd: string; tokensPerUsd: string; rateSetAt: string }> {
  let answer: PlansAnswer;
  try {
    answer = await cloudFetch<PlansAnswer>(env, "GET", "/v1/plans");
  } catch (err) {
    throw new CliError(`cannot read the plans to check the price: ${err instanceof Error ? err.message : String(err)}. Nothing was signed.`);
  }
  const asset = (answer.assets ?? []).find(a => a.packageHash !== undefined && normalizePackageHash(a.packageHash) === offer.asset);
  const plan = (answer.plans ?? []).find(p => p.sku === sku);
  const planned = asset ? plan?.amountsRaw?.[asset.id] : undefined;
  if (!asset || !plan || !planned || typeof plan.priceUsd !== "string" || !asset.tokensPerUsd || !asset.rateSetAt) {
    throw new CliError(`the plans list has no price for ${sku} in ${offer.symbol}; nothing was signed`);
  }
  if (planned !== offer.amount) {
    throw new CliError(`the 402 asks ${offer.amount} raw but the plan says ${planned} raw for ${sku}; refusing. Nothing was signed.`);
  }
  return { priceUsd: plan.priceUsd, tokensPerUsd: asset.tokensPerUsd, rateSetAt: asset.rateSetAt };
}

async function plans(env: CloudEnv, out: (line: string) => void): Promise<void> {
  const answer = await cloudFetch<PlansAnswer>(env, "GET", "/v1/plans");
  out(`CasCet Cloud on ${answer.network}; revenue account ${answer.payTo}; sales ${answer.salesOpen ? "open" : "closed"}`);
  if (env.payTo && normalizedOrRaw(env.payTo) !== answer.payTo) out(`⚠️  the server's revenue account differs from your pinned --payto (${env.payTo}): buy will refuse`);
  for (const plan of answer.plans) {
    const amounts = answer.assets
      .map(a => (plan.amountsRaw[a.id] ? `${formatToken(plan.amountsRaw[a.id]!)} ${a.symbol}` : undefined))
      .filter(Boolean)
      .join(" or ");
    out(`  ${plan.sku.padEnd(22)} ${plan.kind.padEnd(13)} ${plan.title}${amounts ? ` | ${amounts}` : ""}`);
  }
  out("Buy with: cascet cloud buy <sku> --payto=<revenue account>. Pin CasCet's published revenue account (see the CasCet Cloud docs); do not copy it from this output.");
}

function normalizedOrRaw(payTo: string): string {
  try {
    return normalizePayTo(payTo);
  } catch {
    return payTo;
  }
}

interface AccountAnswer {
  accountId: string;
  entitlements: Record<string, { state: string; endsAt?: string }>;
  credit: { usd: string; nano?: string };
  payments: Array<{ sku: string; txHash: string; settledAt: string; network: string }>;
  orders: Array<{ id: string; sku: string; status: string; hoursTotal: number; hoursUsed: number }>;
}

async function status(env: CloudEnv, out: (line: string) => void): Promise<void> {
  const a = await cloudFetch<AccountAnswer>(env, "GET", "/v1/account");
  out(`account ${a.accountId}`);
  for (const [product, e] of Object.entries(a.entitlements)) out(`  ${product.padEnd(15)} ${e.state}${e.endsAt ? ` (until ${e.endsAt})` : ""}`);
  out(`  credit          ${a.credit.usd}`);
  if (a.credit.nano !== undefined && /^-\d+$/.test(a.credit.nano)) {
    out("  ⚠️  your prepaid credit is below zero: top it up (cascet cloud buy credit_small) before paid calls stop");
  }
  for (const o of a.orders) out(`  order ${o.id} ${o.sku} ${o.status} (${o.hoursUsed}/${o.hoursTotal} h)`);
  if (a.payments.length > 0) out("payments:");
  for (const p of a.payments) out(`  ${p.settledAt} ${p.sku} ${explorerTx(p.network, p.txHash)}`);
}

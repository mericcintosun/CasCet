import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import {
  REFUSAL_PREFIX,
  authorizeCall,
  checkCall,
  refusalMessage,
  spentTotal,
  type SimCall,
  type SimDecision,
  type SimLimits,
  type SimSpent,
} from "./policy-sim";
import { SIM_SELLERS, SIM_TOKENS, toRawUnits } from "./scenario";

/**
 * The real buyer-side policy of the bridge. Loaded from its source at run time (tsx compiles it), so this
 * package's typecheck does not compile another package; the shape it is used with is typed below.
 */
const CLIENT_SRC = new URL("../../../../packages/client/src/", import.meta.url);

type RealDecision = { ok: true; asset: string; amount: bigint } | { ok: false; reason: string };
interface RealPolicy {
  check(requirements: unknown): RealDecision;
  authorize(requirements: unknown): RealDecision;
  spentByAsset(): Record<string, string>;
}
type RealPolicyOptions = { allowedPayTo?: readonly string[]; allowedAssets?: readonly string[]; maxPerCallRaw?: string; maxSessionRaw?: string };
type RealPolicyClass = new (opts: RealPolicyOptions) => RealPolicy;

let realPolicyClass: RealPolicyClass | undefined;
async function realPolicy(limits: SimLimits): Promise<RealPolicy> {
  if (!realPolicyClass) {
    const mod = (await import(new URL("policy.ts", CLIENT_SRC).href)) as { SpendPolicy: RealPolicyClass };
    realPolicyClass = mod.SpendPolicy;
  }
  return new realPolicyClass({
    ...(limits.allowedPayTo ? { allowedPayTo: limits.allowedPayTo } : {}),
    ...(limits.allowedAssets ? { allowedAssets: limits.allowedAssets } : {}),
    ...(limits.maxPerCallRaw !== null ? { maxPerCallRaw: limits.maxPerCallRaw } : {}),
    ...(limits.maxSessionRaw !== null ? { maxSessionRaw: limits.maxSessionRaw } : {}),
  });
}

/** The 402 payment option the bridge would see for `call`: valid in every field the playground does not change. */
const requirement = (call: SimCall) => ({
  scheme: "exact",
  network: "casper:casper-test",
  payTo: call.payTo,
  asset: call.asset,
  amount: call.amountRaw,
  maxTimeoutSeconds: 300,
  extra: { name: "Wrapped CSPR", version: "1" },
});

const same = (sim: SimDecision, real: RealDecision, where: string) => {
  assert.equal(sim.ok, real.ok, `${where}: ok`);
  if (!sim.ok && !real.ok) assert.equal(sim.reason, real.reason, `${where}: reason`);
  if (sim.ok && real.ok) assert.equal(sim.amountRaw, real.amount.toString(), `${where}: amount`);
};

const DATA = SIM_SELLERS.data.payTo;
const RESEARCH = SIM_SELLERS.research.payTo;
const LOOKALIKE = SIM_SELLERS.lookalike.payTo;
const WCSPR = SIM_TOKENS.wcspr.hash;
const CX402 = SIM_TOKENS.cx402.hash;
const raw = (whole: string) => toRawUnits(whole);

const LIMITS: Record<string, SimLimits> = {
  none: { allowedPayTo: null, allowedAssets: null, maxPerCallRaw: null, maxSessionRaw: null },
  defaults: { allowedPayTo: [DATA, RESEARCH], allowedAssets: [WCSPR], maxPerCallRaw: raw("12"), maxSessionRaw: raw("30") },
  payToOnly: { allowedPayTo: [DATA], allowedAssets: null, maxPerCallRaw: null, maxSessionRaw: null },
  assetOnly: { allowedPayTo: null, allowedAssets: [CX402], maxPerCallRaw: null, maxSessionRaw: null },
  tight: { allowedPayTo: [DATA, RESEARCH, LOOKALIKE], allowedAssets: [WCSPR, CX402], maxPerCallRaw: raw("1"), maxSessionRaw: raw("1.5") },
  sessionOnly: { allowedPayTo: null, allowedAssets: null, maxPerCallRaw: null, maxSessionRaw: raw("12") },
  upperCase: { allowedPayTo: [DATA.toUpperCase()], allowedAssets: [WCSPR.toUpperCase()], maxPerCallRaw: raw("100"), maxSessionRaw: null },
};

const CALLS: SimCall[] = [];
for (const payTo of [DATA, RESEARCH, LOOKALIKE]) {
  for (const asset of [WCSPR, CX402]) {
    for (const amountRaw of [raw("0.5"), raw("1"), raw("5.85"), raw("11.7"), raw("12"), raw("20"), "1"]) CALLS.push({ payTo, asset, amountRaw });
  }
}

test("the simulation decides every single call as the bridge does, with the same refusal text", async () => {
  for (const [name, limits] of Object.entries(LIMITS)) {
    for (const call of CALLS) {
      const real = (await realPolicy(limits)).check(requirement(call));
      same(checkCall(limits, call), real, `${name} ${call.payTo.slice(0, 4)} ${call.asset.slice(0, 2)} ${call.amountRaw}`);
    }
  }
});

test("over a whole session the simulation counts and refuses as the bridge does, per token", async () => {
  for (const [name, limits] of Object.entries(LIMITS)) {
    const policy = await realPolicy(limits);
    let spent: SimSpent = {};
    // Every call twice, in order: the session budget fills up and starts refusing.
    for (const call of [...CALLS, ...CALLS]) {
      const real = policy.authorize(requirement(call));
      const sim = authorizeCall(limits, call, spent);
      same(sim.decision, real, `${name} session`);
      spent = sim.spent;
      assert.deepEqual(spent, policy.spentByAsset(), `${name}: spent per token`);
    }
  }
});

test("a refusal names the limit that refused", () => {
  const limits = LIMITS.defaults!;
  const at = (call: SimCall, spent: SimSpent = {}) => {
    const decision = checkCall(limits, call, spent);
    assert.equal(decision.ok, false);
    return decision.ok ? null : decision.limit;
  };
  assert.equal(at({ payTo: LOOKALIKE, asset: WCSPR, amountRaw: raw("2") }), "payTo");
  assert.equal(at({ payTo: DATA, asset: CX402, amountRaw: raw("0.5") }), "asset");
  assert.equal(at({ payTo: RESEARCH, asset: WCSPR, amountRaw: raw("20") }), "perCall");
  assert.equal(at({ payTo: DATA, asset: WCSPR, amountRaw: raw("5.85") }, { [WCSPR]: raw("29.25") }), "session");
});

test("the bridge's refusal line starts with the same prefix", () => {
  const source = readFileSync(new URL("paying-fetch.ts", CLIENT_SRC), "utf8");
  assert.ok(source.includes("new PaymentRefusedError(`payment refused: ${refusal}`)"));
  assert.equal(REFUSAL_PREFIX, "payment refused: ");
  assert.equal(
    refusalMessage(`price ${raw("5.85")} exceeds the per-call budget ${raw("1")}`),
    "payment refused: price 5850000000 exceeds the per-call budget 1000000000",
  );
});

test("a refused call is not counted, a paid one is, and the total adds every token", () => {
  const limits = LIMITS.defaults!;
  const first = authorizeCall(limits, { payTo: DATA, asset: WCSPR, amountRaw: raw("5.85") }, {});
  assert.equal(first.decision.ok, true);
  assert.deepEqual(first.spent, { [WCSPR]: raw("5.85") });
  const refused = authorizeCall(limits, { payTo: RESEARCH, asset: WCSPR, amountRaw: raw("20") }, first.spent);
  assert.equal(refused.decision.ok, false);
  assert.equal(refused.spent, first.spent);
  assert.equal(spentTotal({ [WCSPR]: raw("5.85"), [CX402]: raw("0.5") }), 6_350_000_000n);
  assert.equal(spentTotal({}), 0n);
});

test("amounts and budgets the bridge would not accept throw instead of deciding", () => {
  const limits = LIMITS.none!;
  for (const amountRaw of ["0", "-5", "1.5", "0x10", "", " 5"]) {
    assert.throws(() => checkCall(limits, { payTo: DATA, asset: WCSPR, amountRaw }), amountRaw);
  }
  assert.throws(() => checkCall({ ...limits, maxPerCallRaw: "0" }, { payTo: DATA, asset: WCSPR, amountRaw: "1" }));
  assert.throws(() => checkCall({ ...limits, maxSessionRaw: "0" }, { payTo: DATA, asset: WCSPR, amountRaw: "1" }));
});

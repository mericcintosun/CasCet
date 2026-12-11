import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { keygenCommand } from "../connect/config";
import { GITHUB_URL } from "../site/constants";
import { CX402_HASH } from "./setup";
import { CHECKOUT_DIR, CONFIG_FILE, FACILITATOR_SETUP, FEE_PAYER_KEY_FILE, HOSTED_FACILITATOR_HOST, facilitatorHowto } from "./setup-commands";

const PAY_TO = `00${"ab".repeat(32)}`;
const OTHER_TOKEN = "ee".repeat(32);

test("the facilitator line names the fee payer's key by an absolute path and the seller it settles to", () => {
  assert.equal(
    facilitatorHowto(PAY_TO, CX402_HASH),
    `CASCET_FACILITATOR_KEY="$HOME/.cascet/fee-payer.pem" CASCET_SELLER_ACCOUNT_HASH=${PAY_TO} pnpm --filter @cascet/e2e facilitator`,
  );
  // pnpm runs the script from tools/e2e: "~" or a relative path would point somewhere else.
  assert.match(facilitatorHowto(PAY_TO, CX402_HASH), /^CASCET_FACILITATOR_KEY="\$HOME\/\.cascet\//);
});

test("until the payee is known the line shows where the account hash goes", () => {
  assert.equal(
    facilitatorHowto(null, null),
    'CASCET_FACILITATOR_KEY="$HOME/.cascet/fee-payer.pem" CASCET_SELLER_ACCOUNT_HASH=00<your account hash> pnpm --filter @cascet/e2e facilitator',
  );
});

test("a token other than CX402 is allowed by name; CX402 is the facilitator's default", () => {
  assert.ok(!facilitatorHowto(PAY_TO, CX402_HASH).includes("CASCET_ALLOWED_ASSETS"));
  assert.ok(!facilitatorHowto(PAY_TO, null).includes("CASCET_ALLOWED_ASSETS"));
  assert.match(facilitatorHowto(PAY_TO, OTHER_TOKEN), new RegExp(` CASCET_ALLOWED_ASSETS=${OTHER_TOKEN} pnpm `));
});

test("the line runs a script that exists in the checkout", () => {
  const e2e = JSON.parse(readFileSync(new URL("../../../../tools/e2e/package.json", import.meta.url), "utf8"));
  assert.equal(e2e.name, "@cascet/e2e");
  assert.equal(typeof e2e.scripts.facilitator, "string");
});

test("the setup before it clones this repository and makes the fee payer's key like a buyer's key", () => {
  const [checkout, key, ...rest] = FACILITATOR_SETUP.split("\n");
  assert.deepEqual(rest, []);
  assert.equal(checkout, `git clone ${GITHUB_URL} && cd CasCet && pnpm install && pnpm build`);
  assert.equal(CHECKOUT_DIR, "CasCet");
  assert.equal(key, keygenCommand(FEE_PAYER_KEY_FILE));
  assert.match(key!, /~\/\.cascet\/fee-payer\.pem$/);
});

test("the file and the hosted facilitator keep their names", () => {
  assert.equal(CONFIG_FILE, "cascet.config.json");
  assert.equal(FEE_PAYER_KEY_FILE, "fee-payer.pem");
  assert.equal(HOSTED_FACILITATOR_HOST, "x402-facilitator.cspr.cloud");
});

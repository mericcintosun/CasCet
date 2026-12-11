/**
 * The file and the commands of the /sell setup form's last card (components/pages/sell/build-wizard): program
 * text, the same in every language. Pure, so lib/sell/setup-commands.test.ts can check it.
 */
import { keygenCommand } from "../connect/config";
import { GITHUB_URL } from "../site/constants";
import { CX402_HASH } from "./setup";

/** The file the form writes. */
export const CONFIG_FILE = "cascet.config.json";

/** The key file of the self-hosted facilitator's fee payer, in ~/.cascet next to a buyer's agent.pem. */
export const FEE_PAYER_KEY_FILE = "fee-payer.pem";

/** The hosted facilitator, as the form names it. */
export const HOSTED_FACILITATOR_HOST = "x402-facilitator.cspr.cloud";

const SELLER_ENV = "CASCET_SELLER_ACCOUNT_HASH";

/** The folder `git clone GITHUB_URL` creates ("CasCet"). */
export const CHECKOUT_DIR = new URL(GITHUB_URL).pathname.split("/").filter(Boolean).at(-1) ?? "CasCet";

/**
 * Before the self-hosted facilitator can run: a CasCet checkout to run it from, and a new key for its fee
 * payer, made with the same command as the buyer's key on /connect.
 */
export const FACILITATOR_SETUP = [`git clone ${GITHUB_URL} && cd ${CHECKOUT_DIR} && pnpm install && pnpm build`, keygenCommand(FEE_PAYER_KEY_FILE)].join("\n");

/**
 * One line that starts CasCet's self-hosted facilitator for this seller, from the checkout. It only settles to
 * the accounts in CASCET_SELLER_ACCOUNT_HASH and in the tokens in CASCET_ALLOWED_ASSETS (default: CX402).
 * pnpm runs the script from tools/e2e, so the key path is absolute: "$HOME/…" in double quotes.
 */
export function facilitatorHowto(payTo: string | null, assetHash: string | null): string {
  const env = [
    `CASCET_FACILITATOR_KEY="$HOME/.cascet/${FEE_PAYER_KEY_FILE}"`,
    `${SELLER_ENV}=${payTo ?? "00<your account hash>"}`,
    ...(assetHash && assetHash !== CX402_HASH ? [`CASCET_ALLOWED_ASSETS=${assetHash}`] : []),
  ];
  return `${env.join(" ")} pnpm --filter @cascet/e2e facilitator`;
}

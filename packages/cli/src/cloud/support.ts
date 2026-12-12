import { readFileSync } from "node:fs";
import { checkArgs, CliError, type ParsedArgs } from "../args.js";
import { cloudEnv, cloudFetch, CLOUD_COMMON_FLAGS } from "./http.js";

/**
 * `cascet cloud support orders` and `cascet cloud support intake <orderId> --file=<intake.json>`.
 * The intake file is checked here too, so a key or password never leaves this machine.
 */

export const SUPPORT_USAGE = `usage: cascet cloud support orders
       cascet cloud support intake <orderId> --file=<intake.json>
intake.json: {"contact": "@handle or email", "links": ["https://..."], "notes": "..."}
Never put keys, passwords or seed phrases in an intake.`;

const SECRET_LIKE: RegExp[] = [
  /-----BEGIN/i,
  /(?:^|[^0-9a-f])[0-9a-f]{64,}(?![0-9a-f])/i,
  /(?:^|[^A-Za-z0-9])(?:sk|pk|api)[_-][A-Za-z0-9_-]{16,}/i,
  /\b(?:password|passphrase|passwd|seed[\s_-]*phrase|mnemonic|secret[\s_-]*key|private[\s_-]*key)\s*[:=]/i,
];

/** Whether the text looks like it carries a secret (same rules as the server). */
export function intakeLooksSecret(text: string): boolean {
  return SECRET_LIKE.some(re => re.test(text));
}

interface Order {
  id: string;
  sku: string;
  status: string;
  hoursTotal: number;
  hoursUsed: number;
  intakeReceived: boolean;
  createdAt: string;
}

export async function run(args: ParsedArgs): Promise<void> {
  const [action, ...rest] = args.positionals;
  switch (action) {
    case "orders": {
      checkArgs({ ...args, command: "cloud support orders", positionals: rest }, CLOUD_COMMON_FLAGS, 0);
      const { orders } = await cloudFetch<{ orders: Order[] }>(cloudEnv(args), "GET", "/v1/orders");
      if (orders.length === 0) {
        console.log("no orders");
        return;
      }
      for (const o of orders) {
        console.log(`${o.id}  ${o.sku}  ${o.status}  hours ${o.hoursUsed}/${o.hoursTotal}  intake ${o.intakeReceived ? "received" : "missing"}  ${o.createdAt}`);
      }
      return;
    }
    case "intake": {
      checkArgs({ ...args, command: "cloud support intake", positionals: rest }, { ...CLOUD_COMMON_FLAGS, "--file": "value" }, 1);
      const orderId = rest[0];
      const file = args.flags.get("--file");
      if (!orderId || !file) throw new CliError(SUPPORT_USAGE);
      if (!/^[A-Za-z0-9_-]{1,80}$/.test(orderId)) throw new CliError("orderId looks wrong (see cascet cloud support orders)");
      let raw: string;
      try {
        raw = readFileSync(file, "utf8");
      } catch (err) {
        throw new CliError(`cannot read ${file}: ${(err as NodeJS.ErrnoException).code ?? String(err)}`);
      }
      if (Buffer.byteLength(raw) > 16 * 1024) throw new CliError(`${file} is larger than 16 KB`);
      let body: unknown;
      try {
        body = JSON.parse(raw);
      } catch {
        throw new CliError(`${file} is not valid JSON`);
      }
      // Check the decoded values too (JSON escapes could hide a PEM header).
      if (intakeLooksSecret(raw) || intakeLooksSecret(JSON.stringify(body, null, 0).replace(/\\n/g, "\n"))) {
        throw new CliError("refusing to send: the intake looks like it contains a key, token, password or seed phrase. Never send those; describe them instead.");
      }
      const result = await cloudFetch<{ order: Order }>(cloudEnv(args), "POST", `/v1/orders/${encodeURIComponent(orderId)}/intake`, body);
      console.log(`✅ intake received for ${result.order.id} (${result.order.sku}, ${result.order.status})`);
      return;
    }
    default:
      throw new CliError(SUPPORT_USAGE);
  }
}

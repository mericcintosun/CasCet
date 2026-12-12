import { readFileSync } from "node:fs";
import { accountHashFromPublicKey, payToClaimText, publicKeyFromPem, signCasperText } from "@cascet/client";
import { normalizePayTo } from "@cascet/core";
import { checkArgs, CliError, type ParsedArgs } from "../args.js";
import { cloudEnv, cloudFetch, CLOUD_COMMON_FLAGS, readPem, request, type CloudEnv } from "./http.js";

/**
 * `cascet cloud gateway ...`: hosted gateways (testnet only). Secret values
 * are read from stdin (hidden on a terminal), never from argv, and the server
 * never sends them back.
 */

export const GATEWAY_USAGE = `usage: cascet cloud gateway <command> [--url=<origin>] [--key=<pem>]
  create --slug=<slug> --name=<name> --upstream=<https url> [--payto=<account hash> --payto-key=<pem of that account>]
                                (payTo defaults to your own account; another account needs its key to sign a claim)
  list | show <id> | probe <id>
  price <id> <tool> <$0.01|free|hidden> [--settle-first]
  header <id> <Header-Name> '<template with \${SECRET}>' | header <id> <Header-Name> --remove
  secret set <id> <NAME>        (value from stdin, never from the command line)
  secret rm <id> <NAME>
  approve <id>                  (CasCet admin)
  activate <id> | pause <id> | delete <id>
  usage <id> [--from=<iso date>] [--to=<iso date>]`;

export interface HostedIo {
  stdin: NodeJS.ReadStream | NodeJS.ReadableStream;
  print: (line: string) => void;
}

interface GatewayView {
  id: string;
  slug: string;
  name: string;
  status: string;
  upstreamUrl: string;
  payTo: string;
  headers: Record<string, string>;
  tools: Record<string, { price: string; settleBeforeExecute?: boolean }>;
  freeTools: string[];
  secrets: Array<{ name: string; fingerprint: string; setAt: string }>;
  running: boolean;
  lastError: string | null;
  mcpUrl: string;
  connect?: { command: string; mcpUrl: string; payTo: string; asset: string };
}

const FLAGS = {
  ...CLOUD_COMMON_FLAGS,
  "--slug": "value",
  "--name": "value",
  "--upstream": "value",
  "--settle-first": "switch",
  "--payto-key": "value",
  "--remove": "switch",
  "--from": "value",
  "--to": "value",
} as const;

const ID = /^gw_[0-9a-f]{16}$/;

function gatewayId(value: string | undefined): string {
  if (!value || !ID.test(value)) throw new CliError(`expected a gateway id like gw_0123456789abcdef\n${GATEWAY_USAGE}`);
  return value;
}

const enc = encodeURIComponent;

function describe(gw: GatewayView): string[] {
  const lines = [
    `${gw.id}  ${gw.slug}  ${gw.status}${gw.running ? " (running)" : ""}  ${gw.name}`,
    `  upstream: ${gw.upstreamUrl}`,
    `  payTo:    ${gw.payTo}`,
    `  mcp:      ${gw.mcpUrl}`,
  ];
  for (const [tool, t] of Object.entries(gw.tools)) lines.push(`  tool ${tool}: ${t.price}${t.settleBeforeExecute ? " (settle first)" : ""}`);
  for (const tool of gw.freeTools) lines.push(`  tool ${tool}: free`);
  for (const [name, template] of Object.entries(gw.headers)) lines.push(`  header ${name}: ${template}`);
  for (const s of gw.secrets) lines.push(`  secret ${s.name}: fingerprint ${s.fingerprint}, set ${s.setAt}`);
  if (gw.lastError) lines.push(`  last error: ${gw.lastError}`);
  return lines;
}

/** Read a secret value: hidden input on a terminal, else all of stdin (one trailing newline dropped). */
export async function readSecretValue(stdin: HostedIo["stdin"], prompt: string): Promise<string> {
  const tty = stdin as NodeJS.ReadStream;
  if (tty.isTTY && typeof tty.setRawMode === "function") {
    process.stderr.write(prompt);
    tty.setRawMode(true);
    tty.resume();
    try {
      return await new Promise<string>((resolve, reject) => {
        let value = "";
        const onData = (chunk: Buffer) => {
          for (const ch of chunk.toString("utf8")) {
            if (ch === "\r" || ch === "\n") {
              tty.off("data", onData);
              process.stderr.write("\n");
              return resolve(value);
            }
            if (ch === "\u0003") {
              tty.off("data", onData);
              return reject(new CliError("cancelled"));
            }
            if (ch === "\u007f" || ch === "\b") value = value.slice(0, -1);
            else value += ch;
          }
        };
        tty.on("data", onData);
      });
    } finally {
      tty.setRawMode(false);
      tty.pause();
    }
  }
  const chunks: Buffer[] = [];
  for await (const chunk of stdin) chunks.push(typeof chunk === "string" ? Buffer.from(chunk) : (chunk as Buffer));
  return Buffer.concat(chunks).toString("utf8").replace(/\r?\n$/, "");
}

export async function run(args: ParsedArgs, io: HostedIo = { stdin: process.stdin, print: line => console.log(line) }): Promise<void> {
  const [action, ...rest] = args.positionals;
  if (action === undefined || action === "help") {
    io.print(GATEWAY_USAGE);
    return;
  }
  const check = (max: number) => checkArgs({ ...args, command: `cloud gateway ${action}` }, FLAGS, max + 1);
  const flag = (name: string) => {
    const v = args.flags.get(name);
    return v === undefined || v === "" ? undefined : v;
  };
  const env: CloudEnv = cloudEnv(args);
  if (env.network !== "casper:casper-test") throw new CliError("hosted gateways are testnet only in this version");
  const get = <T>(path: string) => cloudFetch<T>(env, "GET", path);
  const send = <T>(method: string, path: string, body: unknown = {}) => cloudFetch<T>(env, method, path, body);
  const show = (gw: GatewayView) => describe(gw).forEach(io.print);

  switch (action) {
    case "create": {
      check(0);
      const slug = flag("--slug");
      const name = flag("--name") ?? slug;
      const upstreamUrl = flag("--upstream");
      if (!slug || !upstreamUrl) throw new CliError(`create needs --slug and --upstream\n${GATEWAY_USAGE}`);
      const own = accountHashFromPublicKey(publicKeyFromPem(readPem(env), env.keyAlgorithm)).toLowerCase();
      let payTo = own;
      const given = flag("--payto");
      if (given) {
        try {
          payTo = normalizePayTo(given);
        } catch {
          throw new CliError('--payto must be an account hash ("00" + 64 hex)');
        }
      }
      const body: Record<string, unknown> = { slug, name, upstreamUrl, payTo };
      if (payTo !== own) body.payToProof = await payToProof(env, payTo, flag("--payto-key"));
      const gw = await send<GatewayView>("POST", "/v1/gateways", body);
      show(gw);
      io.print(`next: cascet cloud gateway probe ${gw.id}`);
      return;
    }
    case "list": {
      check(0);
      const { gateways } = await get<{ gateways: GatewayView[] }>("/v1/gateways");
      if (gateways.length === 0) io.print("no hosted gateways");
      for (const gw of gateways) io.print(describe(gw)[0]!);
      return;
    }
    case "show": {
      check(1);
      show(await get<GatewayView>(`/v1/gateways/${gatewayId(rest[0])}`));
      return;
    }
    case "probe": {
      check(1);
      const { tools } = await send<{ tools: Array<{ name: string; description?: string }> }>("POST", `/v1/gateways/${gatewayId(rest[0])}/probe`);
      io.print(`${tools.length} tool(s) upstream:`);
      for (const t of tools) io.print(`  ${t.name}${t.description ? `  ${t.description}` : ""}`);
      return;
    }
    case "price": {
      check(3);
      const id = gatewayId(rest[0]);
      const tool = rest[1];
      const price = rest[2];
      if (!tool || !price) throw new CliError(`usage: cascet cloud gateway price <id> <tool> <$0.01|free|hidden> [--settle-first]`);
      const gw = await get<GatewayView>(`/v1/gateways/${id}`);
      const tools = { ...gw.tools };
      let freeTools = gw.freeTools.filter(t => t !== tool);
      delete tools[tool];
      if (price === "free") freeTools = [...freeTools, tool];
      else if (price !== "hidden") {
        if (!/^\$\d+(\.\d{1,9})?$/.test(price)) throw new CliError('price must look like "$0.01" (quote it in the shell), "free" or "hidden"');
        tools[tool] = args.flags.has("--settle-first") ? { price, settleBeforeExecute: true } : { price };
      }
      show(await send<GatewayView>("PUT", `/v1/gateways/${id}/tools`, { tools, freeTools }));
      return;
    }
    case "header": {
      check(3);
      const id = gatewayId(rest[0]);
      const name = rest[1];
      const template = rest[2];
      const remove = args.flags.has("--remove");
      if (!name || (template === undefined) === !remove) throw new CliError(`usage: cascet cloud gateway header <id> <Header-Name> '<template>' (or --remove)`);
      const gw = await get<GatewayView>(`/v1/gateways/${id}`);
      const headers = { ...gw.headers };
      if (remove) delete headers[name];
      else headers[name] = template!;
      show(await send<GatewayView>("PUT", `/v1/gateways/${id}/headers`, headers));
      return;
    }
    case "secret": {
      check(3);
      const [verb, rawId, name] = rest;
      const id = gatewayId(rawId);
      if (!name || (verb !== "set" && verb !== "rm")) throw new CliError("usage: cascet cloud gateway secret set|rm <id> <NAME>");
      if (verb === "rm") {
        await send("DELETE", `/v1/gateways/${id}/secrets/${enc(name)}`);
        io.print(`secret ${name} removed`);
        return;
      }
      const value = await readSecretValue(io.stdin, `value for ${name} (input hidden): `);
      if (value === "") throw new CliError("empty value: pipe the secret on stdin or type it at the prompt");
      const meta = await send<{ name: string; fingerprint: string; version: number }>("PUT", `/v1/gateways/${id}/secrets/${enc(name)}`, { value });
      io.print(`secret ${meta.name} set (version ${meta.version}, fingerprint ${meta.fingerprint})`);
      return;
    }
    case "approve": {
      check(1);
      show(await send<GatewayView>("POST", `/v1/admin/gateways/${gatewayId(rest[0])}/approve`));
      return;
    }
    case "activate": {
      check(1);
      const gw = await send<GatewayView>("POST", `/v1/gateways/${gatewayId(rest[0])}/activate`);
      show(gw);
      if (gw.connect) {
        io.print("buyers connect with:");
        io.print(`  ${gw.connect.command}`);
      }
      return;
    }
    case "pause": {
      check(1);
      show(await send<GatewayView>("POST", `/v1/gateways/${gatewayId(rest[0])}/pause`));
      return;
    }
    case "delete": {
      check(1);
      await send("DELETE", `/v1/gateways/${gatewayId(rest[0])}`, undefined);
      io.print("deleted (secrets destroyed on the server; copies inside sealed backups last until those backups expire, at most 8 weeks; receipts and usage kept)");
      return;
    }
    case "usage": {
      check(1);
      const q = new URLSearchParams();
      const from = flag("--from");
      const to = flag("--to");
      if (from) q.set("from", from);
      if (to) q.set("to", to);
      const u = await get<{
        days: Array<{ day: string; settledCalls: number; salesUsd: string; feeUsd: string }>;
        totals: { settledCalls: number; salesUsd: string; feeUsd: string };
        usageFee: { live: boolean };
        creditUsd: string;
      }>(`/v1/gateways/${gatewayId(rest[0])}/usage${q.size > 0 ? `?${q}` : ""}`);
      for (const d of u.days) io.print(`${d.day}  ${d.settledCalls} settled  sales ${d.salesUsd}  fee ${d.feeUsd}`);
      io.print(`total: ${u.totals.settledCalls} settled calls, sales ${u.totals.salesUsd} (paid straight to you), fee ${u.totals.feeUsd}`);
      io.print(`usage fee: ${u.usageFee.live ? "on" : "off"}; CasCet credit: ${u.creditUsd}`);
      if (u.creditUsd.startsWith("-")) io.print("⚠️  your CasCet credit is below zero: top it up (cascet cloud buy credit_small) before paid calls stop");
      return;
    }
    default:
      throw new CliError(`unknown gateway command "${action}"\n${GATEWAY_USAGE}`);
  }
}

/**
 * Sign a "CasCet payTo claim v1" with the key of the payTo account, so the
 * server knows the payee lets this CasCet account host a gateway for it.
 */
async function payToProof(env: CloudEnv, payTo: string, keyPath: string | undefined): Promise<Record<string, string>> {
  if (!keyPath) throw new CliError("--payto is not your own account: add --payto-key=<pem of that account> to sign a claim (the key never leaves this machine)");
  let pem: string;
  try {
    pem = readFileSync(keyPath, "utf8");
  } catch (err) {
    throw new CliError(`cannot read --payto-key ${keyPath}: ${err instanceof Error ? err.message : String(err)}`);
  }
  const publicKey = publicKeyFromPem(pem, env.keyAlgorithm);
  if (accountHashFromPublicKey(publicKey).toLowerCase() !== payTo) {
    throw new CliError("--payto-key is not the key of the --payto account");
  }
  const me = await cloudFetch<{ accountId: string }>(env, "GET", "/v1/me");
  const json = { "content-type": "application/json", accept: "application/json" };
  const ch = (await request(`${env.url}/v1/auth/challenge`, { method: "POST", headers: json, body: JSON.stringify({ publicKey }) })).body;
  const nonce = String(ch.nonce ?? "");
  if (!/^[0-9a-f]{32}$/.test(nonce) || ch.origin !== env.url || ch.network !== env.network) throw new CliError("the server sent an odd challenge; refusing to sign");
  const text = payToClaimText({ origin: env.url, network: env.network, payTo, accountId: me.accountId, nonce });
  return { publicKey, nonce, signature: signCasperText(pem, env.keyAlgorithm, text) };
}

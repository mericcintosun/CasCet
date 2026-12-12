#!/usr/bin/env node
import { existsSync, readFileSync, statSync, writeFileSync } from "node:fs";
import { homedir } from "node:os";
import { resolve } from "node:path";
import { cascetConfigSchema } from "@cascet/core";
import {
  accountHashFromPublicKey,
  createPayingFetch,
  ensurePinFileWritable,
  readPinFile,
  runBridge,
} from "@cascet/client";
import { checkArgs, CliError, CONNECT_FLAGS, INIT_FLAGS, parseArgs, type ParsedArgs } from "./args.js";
import { resolveConnectConfig } from "./connect-config.js";
import { initNetwork, initNextSteps, initTemplate, type InitNetwork } from "./init-template.js";
import { formatConfigIssues, literalSecretWarnings, priceLines, settleFeeWarnings, wrapWarnings } from "./wrap-check.js";

try {
  await main(parseArgs(process.argv.slice(2)));
} catch (err) {
  fail(err);
}

async function main(args: ParsedArgs): Promise<void> {
  if (args.version) {
    console.log(version());
    return;
  }
  if (args.help || args.command === undefined || args.command === "help") {
    help();
    return;
  }
  switch (args.command) {
    case "init":
      checkArgs(args, INIT_FLAGS, 1);
      init(initNetwork(args.flags), args.positionals[0]);
      return;
    case "wrap":
      checkArgs(args, {}, 1);
      await wrap(args.positionals[0]);
      return;
    case "connect":
      checkArgs(args, CONNECT_FLAGS, 1);
      await connect(args);
      return;
    case "account-hash":
      checkArgs(args, {}, 1);
      accountHash(args.positionals[0]);
      return;
    case "cloud":
      await (await import("./cloud/index.js")).runCloud(args);
      return;
    case "team":
      await (await import("./cloud/team-agent.js")).runTeam(args);
      return;
    default:
      throw new CliError(`unknown command "${args.command}" (see cascet --help)`);
  }
}

/** `cascet wrap [config path]`: start a paid-MCP gateway in front of the configured upstream. */
async function wrap(configArg?: string): Promise<void> {
  const configPath = resolve(configArg ?? "cascet.config.json");
  if (!existsSync(configPath)) {
    throw new CliError(`config not found: ${configPath}\n   Run "cascet init" to create one.`);
  }
  let raw: unknown;
  try {
    raw = JSON.parse(readFileSync(configPath, "utf8"));
  } catch (err) {
    throw new CliError(`${configPath} is not valid JSON: ${err instanceof Error ? err.message : String(err)}`);
  }
  const parsed = cascetConfigSchema.safeParse(raw);
  if (!parsed.success) {
    throw new CliError(`invalid config ${configPath}:\n${formatConfigIssues(parsed.error.issues)}`);
  }
  const cfg = parsed.data;
  const prices = priceLines(cfg);
  if (prices.length > 0) {
    console.log("[cascet] tool prices, converted at each asset's tokensPerUsd (a fixed rate you keep by hand):");
    for (const line of prices) console.log(`[cascet]   ${line}`);
  }
  const file = { path: configPath, mode: statSync(configPath).mode };
  for (const warning of [...wrapWarnings(cfg), ...literalSecretWarnings(cfg, file), ...settleFeeWarnings(cfg)]) {
    console.error(`[cascet] ${warning}`);
  }

  // Loaded lazily so buyers (connect, account-hash) never load the gateway stack.
  const { gatewayProcessHooks, startGateway } = await import("@cascet/gateway");
  // SIGINT/SIGTERM let calls in flight finish (a second one exits at once); a lost upstream exits 1, for a supervisor to restart.
  const hooks = gatewayProcessHooks();
  hooks.attach(await startGateway(cfg, { onFatal: hooks.onFatal }));
}

/** `cascet connect <gateway mcp url>`: stdio bridge that pays x402 challenges within mandatory limits. */
async function connect(args: ParsedArgs): Promise<void> {
  const cfg = resolveConnectConfig({
    url: args.positionals[0],
    env: process.env,
    flags: args.flags,
    cwd: process.cwd(),
    home: homedir(),
  });
  // Fail before starting when the pin file cannot be read, or new pins could not be saved.
  try {
    readPinFile(cfg.bridge.toolPins.path);
    ensurePinFileWritable(cfg.bridge.toolPins.path);
  } catch (err) {
    throw new CliError(`CASCET_TOOL_PINS: ${err instanceof Error ? err.message : String(err)}`);
  }
  for (const notice of cfg.notices) console.error(notice);
  const paying = await createPayingFetch({
    ...cfg.paying,
    onPayment: info =>
      console.error(
        `[cascet] 💸 authorized ${info.amountRaw} raw units of ${info.asset.slice(0, 10)}…` +
          `${info.authorizationStyle ? ` (${info.authorizationStyle})` : ""} → ${info.payTo.slice(0, 12)}…`,
      ),
  });
  console.error(cfg.summary);
  await runBridge(cfg.url, paying, cfg.bridge);
}

/** `cascet account-hash <public key>`: print the "00"-prefixed payTo for a Casper public key. */
function accountHash(publicKey?: string): void {
  if (!publicKey) throw new CliError("usage: cascet account-hash <public-key-hex>");
  console.log(accountHashFromPublicKey(publicKey));
  console.error('[cascet] use this value as "payTo" in cascet.config.json, and buyers use it in CASCET_ALLOWED_PAYTO.');
}

/** `cascet init [name] [--network mainnet|testnet]`: write a starter config (testnet by default). */
function init(network: InitNetwork, name = "my-paid-mcp"): void {
  const path = resolve("cascet.config.json");
  // One atomic step: the "wx" flag fails if the file exists, so there is no
  // check-then-write window (CodeQL js/file-system-race).
  try {
    writeFileSync(path, `${JSON.stringify(initTemplate(name, network), null, 2)}\n`, { flag: "wx" });
  } catch (err) {
    if ((err as NodeJS.ErrnoException).code === "EEXIST") throw new CliError(`${path} already exists`);
    throw err;
  }
  console.log(`✅ wrote ${path}\n`);
  console.log(initNextSteps(network, version()));
}

function help(): void {
  console.log(`CasCet: let your AI agent pay, without losing control.
Pay-per-call MCP tools over x402, settled on Casper, within spending limits you set.

usage:
  cascet init [name] [--network mainnet|testnet]
                                      create a starter cascet.config.json (default testnet; mainnet:
                                      official Wrapped CSPR through the hosted facilitator)
  cascet wrap [config]                start the paid gateway (default: ./cascet.config.json)
  cascet connect <mcp-url> [flags]    stdio bridge for MCP hosts; pays per call within your limits
  cascet account-hash <public-key>    print the payTo value ("00" + account hash) for a public key
  cascet cloud <command>              CasCet Cloud account, plans, hosted gateways, teams (testnet preview)
  cascet team <command>               join a CasCet Cloud team with this agent's key (testnet preview)
  cascet --version | --help

wrap env vars:
  CASCET_RECEIPTS_TOKEN           bearer token of GET /receipts when the config sets receipts.expose to "token"
                                  (at least 32 characters: openssl rand -hex 32)
  <NAME>                          any variable the config refers to as \${NAME} (a facilitator apiKey,
                                  upstream.env and upstream.headers values), read at start-up

connect env vars:
  CASCET_KEY_PATH                 PEM private key of the paying wallet (required): an absolute path outside
                                  your projects, chmod 600 (connect warns otherwise)
  CASCET_KEY_ALGO                 ed25519 | secp256k1 (default ed25519)
  CASCET_NETWORK                  comma-separated CAIP-2 networks to pay on (default casper:casper-test;
                                  add casper:casper for mainnet)
  CASCET_ALLOWED_PAYTO            comma-separated payTo account hashes to pay (required*)
  CASCET_ALLOWED_ASSETS           comma-separated CEP-18 package hashes to pay in (required*)
  CASCET_MAX_PER_CALL             largest single payment, raw token units (required**)
  CASCET_MAX_SESSION              total per token for one bridge run (it starts again when the bridge
                                  restarts), raw token units (required**)
  CASCET_PREFER_STYLES            comma-separated authorization styles in order of preference
                                  (cep3009-value, legacy-amount) when a gateway offers several tokens;
                                  only orders the options the allowlists and budgets accept
  CASCET_TIMEOUT_MS               deadline per call in ms (default 200000: a paid call settles on-chain)
  CASCET_TOOL_PINS                tool pin file (default ~/.cascet/tool-pins.json)
  CASCET_ALLOW_ANY_SELLER=1       same as --allow-any-seller
  CASCET_ALLOW_UNLIMITED_BUDGET=1 same as --allow-unlimited-budget

connect flags:
  --allow-any-seller              * run without the payTo/asset allowlists (not recommended)
  --allow-unlimited-budget        ** run without the per-call/per-run limits (not recommended)
  --accept-tool-changes=<sha256>[,<sha256>...]
                                  pin the reviewed tool definitions (or gateway instructions) with these
                                  digests, as printed in the quarantine warning; other changes stay quarantined

Set CASCET_DEBUG=1 to print stack traces.`);
}

function version(): string {
  try {
    const pkg = JSON.parse(readFileSync(new URL("../package.json", import.meta.url), "utf8")) as { version?: string };
    return pkg.version ?? "unknown";
  } catch {
    return "unknown";
  }
}

function fail(err: unknown): never {
  console.error(`❌ ${err instanceof Error ? err.message : String(err)}`);
  if (process.env.CASCET_DEBUG && err instanceof Error && err.stack) console.error(err.stack);
  process.exit(1);
}

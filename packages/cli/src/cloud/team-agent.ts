import { readFileSync } from "node:fs";
import { homedir } from "node:os";
import { isAbsolute, resolve } from "node:path";
import { accountHashFromPublicKey, PanelClient, panelErrorMessage, publicKeyFromPem, type TeamGate } from "@cascet/client";
import { checkArgs, CliError, type ParsedArgs } from "../args.js";
import { checkGatewayUrl, resolveConnectConfig } from "../connect-config.js";

export const TEAM_USAGE = `usage: cascet team <command>
  join <panel-url> --team=<id> --invite=<code> [--label=<name>]   enroll this agent's key (CASCET_KEY_PATH) in a team
  status                                                          the team policy this bridge would enforce, today's totals and caps
env: CASCET_KEY_PATH, CASCET_KEY_ALGO; status also reads CASCET_TEAM_URL, CASCET_TEAM_ID, CASCET_TEAM_KEYS, CASCET_TEAM_DIR
and the cascet connect limits (CASCET_ALLOWED_PAYTO, CASCET_ALLOWED_ASSETS, CASCET_MAX_PER_CALL, CASCET_MAX_SESSION)`;

export interface TeamRunOptions {
  env?: NodeJS.ProcessEnv;
  cwd?: string;
  home?: string;
  print?: (line: string) => void;
}

/** `cascet team join | status` (args.positionals[0] is the subcommand). */
export async function runTeam(args: ParsedArgs, opts: TeamRunOptions = {}): Promise<void> {
  const env = opts.env ?? process.env;
  const cwd = opts.cwd ?? process.cwd();
  const home = opts.home ?? homedir();
  const print = opts.print ?? ((line: string) => console.log(line));
  const [sub] = args.positionals;
  switch (sub) {
    case "join":
      checkArgs(args, { "--team": "value", "--invite": "value", "--label": "value" }, 2);
      await join(args, env, cwd, print);
      return;
    case "status":
      checkArgs(args, {}, 1);
      await status(env, cwd, home, print);
      return;
    case undefined:
    case "help":
      print(TEAM_USAGE);
      return;
    default:
      throw new CliError(`unknown team command "${sub}"\n${TEAM_USAGE}`);
  }
}

function agentKey(env: NodeJS.ProcessEnv, cwd: string): { pem: string; algorithm: "ed25519" | "secp256k1" } {
  const raw = env.CASCET_KEY_PATH?.trim();
  if (!raw) throw new CliError("CASCET_KEY_PATH (the agent's PEM private key) is required");
  const path = isAbsolute(raw) ? raw : resolve(cwd, raw);
  const algorithm = (env.CASCET_KEY_ALGO?.trim() || "ed25519").toLowerCase();
  if (algorithm !== "ed25519" && algorithm !== "secp256k1") throw new CliError('CASCET_KEY_ALGO must be "ed25519" or "secp256k1"');
  try {
    return { pem: readFileSync(path, "utf8"), algorithm };
  } catch (err) {
    throw new CliError(`cannot read the key file ${path}: ${(err as NodeJS.ErrnoException).code ?? String(err)}`);
  }
}

async function join(args: ParsedArgs, env: NodeJS.ProcessEnv, cwd: string, print: (line: string) => void): Promise<void> {
  const rawUrl = args.positionals[1];
  const team = args.flags.get("--team")?.trim();
  const invite = args.flags.get("--invite")?.trim();
  const label = args.flags.get("--label")?.trim();
  if (!rawUrl || !team || !invite) throw new CliError(`missing <panel-url>, --team or --invite\n${TEAM_USAGE}`);
  if (!/^[A-Za-z0-9_-]{1,64}$/.test(team)) throw new CliError("--team must be 1-64 letters, digits, '-' or '_'");
  if (label !== undefined && label.length > 100) throw new CliError("--label is at most 100 characters");
  const url = checkGatewayUrl(rawUrl);
  const { pem, algorithm } = agentKey(env, cwd);
  const publicKey = publicKeyFromPem(pem, algorithm);
  const panel = new PanelClient({ url, team, pem: () => pem, algorithm });
  let response;
  try {
    response = await panel.join(invite, label || undefined);
  } catch (err) {
    throw new CliError(err instanceof Error ? err.message : String(err));
  }
  if (response.status !== 200 && response.status !== 201) throw new CliError(`join refused: ${panelErrorMessage(response)}`);
  print(`joined team ${team} as agent ${publicKey}`);
  print(`account hash: ${accountHashFromPublicKey(publicKey)}`);
  print("compare this account hash with the one the team panel shows for the new agent before you fund it.");
  print("then run cascet connect with CASCET_TEAM_URL, CASCET_TEAM_ID and CASCET_TEAM_KEYS (the admin keys you trust).");
}

async function status(env: NodeJS.ProcessEnv, cwd: string, home: string, print: (line: string) => void): Promise<void> {
  if (!env.CASCET_TEAM_URL?.trim()) throw new CliError("CASCET_TEAM_URL, CASCET_TEAM_ID and CASCET_TEAM_KEYS are required (as for cascet connect)");
  // Read the settings exactly as cascet connect does; the panel URL stands in for the gateway URL.
  const cfg = resolveConnectConfig({ url: env.CASCET_TEAM_URL.trim(), env, flags: new Map(), cwd, home });
  const gate = cfg.paying.gates?.[0] as TeamGate | undefined;
  if (!gate) throw new CliError("team mode is not configured");
  try {
    const s = await gate.status();
    print(`team ${s.team} | agent ${s.agentKey} | account hash ${s.accountHash}`);
    if (s.policyVersion !== undefined) print(`policy version ${s.policyVersion}, expires ${s.expiresAt}`);
    else print("policy: none accepted");
    if (s.state !== undefined) print(`status: ${s.state}${s.frozen ? " (team frozen)" : ""}, fetched ${s.statusAgeSeconds ?? "?"} s ago`);
    print(s.unavailable ? `payments: REFUSED (${s.unavailable})` : "payments: allowed within the limits below");
    for (const t of s.totals) {
      print(
        `${t.network} ${t.asset.slice(0, 12)}…: today ${t.day}${t.dayCap !== undefined ? ` / ${t.dayCap}` : ""}, ` +
          `this month ${t.month}${t.monthCap !== undefined ? ` / ${t.monthCap}` : ""} raw units`,
      );
    }
    print(`queued reports: ${s.queuedReports}`);
  } finally {
    gate.close();
  }
}

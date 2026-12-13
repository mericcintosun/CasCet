import { readFileSync } from "node:fs";
import { accountHashFromPublicKey, publicKeyFromPem } from "@cascet/client";
import { checkArgs, CliError, type ParsedArgs } from "../args.js";
import { cachedSession, cloudEnv, cloudFetch, CLOUD_COMMON_FLAGS, dropSession, login } from "./http.js";

/**
 * `cascet cloud <command>`: login, logout and whoami live here; the other
 * commands go to their modules. Each module exports `run(args)`, where
 * `args.command` is the cloud subcommand ("buy", "gateway", ...) and
 * `args.positionals` the words after it.
 */

export const CLOUD_USAGE = `usage: cascet cloud <command> [--url=<origin>] [--key=<pem>] [--algorithm=ed25519|secp256k1] [--network=testnet]
  login | logout | whoami [--key=<pem>]
  plans | buy <sku> | status
  gateway ...  team ...  support ...  admin ...
env: CASCET_CLOUD_URL, CASCET_CLOUD_KEY_PATH, CASCET_CLOUD_KEY_ALGO, CASCET_CLOUD_NETWORK, CASCET_CLOUD_PAYTO`;

type Runner = (args: ParsedArgs) => Promise<void>;

const ROUTES: Record<string, () => Promise<Runner>> = {
  plans: async () => (await import("./billing.js")).run,
  buy: async () => (await import("./billing.js")).run,
  status: async () => (await import("./billing.js")).run,
  gateway: async () => (await import("./hosted.js")).run,
  team: async () => (await import("./team-admin.js")).run,
  support: async () => (await import("./support.js")).run,
  admin: async () => (await import("./admin.js")).run,
};

export async function runCloud(args: ParsedArgs): Promise<void> {
  const [sub, ...rest] = args.positionals;
  if (sub === undefined || sub === "help") {
    console.log(CLOUD_USAGE);
    return;
  }
  const subArgs: ParsedArgs = { ...args, command: sub, positionals: rest };
  switch (sub) {
    case "login": {
      checkArgs({ ...subArgs, command: "cloud login" }, CLOUD_COMMON_FLAGS, 0);
      const env = cloudEnv(subArgs);
      const session = await login(env, { force: true });
      console.log(`✅ signed in to ${env.url} as ${session.publicKey} (session until ${session.expiresAt})`);
      return;
    }
    case "logout": {
      checkArgs({ ...subArgs, command: "cloud logout" }, CLOUD_COMMON_FLAGS, 0);
      const env = cloudEnv(subArgs);
      const session = cachedSession(env);
      if (session) {
        await cloudFetch(env, "POST", "/v1/auth/logout", {}).catch(() => undefined);
        dropSession(env);
      }
      console.log("signed out");
      return;
    }
    case "whoami":
      checkArgs({ ...subArgs, command: "cloud whoami" }, CLOUD_COMMON_FLAGS, 0);
      await whoami(subArgs);
      return;
    default: {
      const route = ROUTES[sub];
      if (!route) throw new CliError(`unknown cloud command "${sub}"\n${CLOUD_USAGE}`);
      await (await route())(subArgs);
    }
  }
}

/** Offline: the key's public key and account hash. Then the server's view if a session is cached. */
async function whoami(args: ParsedArgs): Promise<void> {
  const keyPath = args.flags.get("--key") ?? process.env.CASCET_CLOUD_KEY_PATH;
  if (!keyPath) throw new CliError("usage: cascet cloud whoami --key=<pem> (or CASCET_CLOUD_KEY_PATH)");
  const algorithm = (args.flags.get("--algorithm") ?? process.env.CASCET_CLOUD_KEY_ALGO ?? "ed25519").toLowerCase();
  if (algorithm !== "ed25519" && algorithm !== "secp256k1") throw new CliError("--algorithm must be ed25519 or secp256k1");
  let pem: string;
  try {
    pem = readFileSync(keyPath, "utf8");
  } catch (err) {
    throw new CliError(`cannot read the key file ${keyPath}: ${(err as NodeJS.ErrnoException).code ?? String(err)}`);
  }
  const publicKey = publicKeyFromPem(pem, algorithm);
  console.log(`public key:   ${publicKey}`);
  console.log(`account hash: ${accountHashFromPublicKey(publicKey)}`);
  if (!(args.flags.get("--url") ?? process.env.CASCET_CLOUD_URL)) return;
  const env = cloudEnv(args);
  if (!cachedSession(env)) {
    console.log(`not signed in to ${env.url} (cascet cloud login)`);
    return;
  }
  const me = await cloudFetch<{ accountId?: string; admin?: boolean; network?: string }>(env, "GET", "/v1/me");
  console.log(`account:      ${String(me.accountId)} on ${String(me.network)}${me.admin ? " (admin)" : ""}`);
}

#!/usr/bin/env node
import { join } from "node:path";
import { loadConfig } from "./config.js";
import { logSafe } from "./context.js";
import { openDb } from "./db.js";
import { kekInit } from "./kek.js";
import { createLedger } from "./ledger.js";
import { startCloud } from "./server.js";

const USAGE = `cascet-cloud <command>
  serve [--config=path]        run the service (default config: $CASCET_CLOUD_CONFIG)
  kek-init <path>              write a new 32-byte KEK file (0600); never overwrites
  ledger-verify [--config=path] recompute the ledger hash chain
  backup ...                   sealed backup (see ops/backup)
  dev-upstream ...             loopback MCP server for tests and the e2e (testnet only)`;

function configPath(argv: string[]): string {
  const flag = argv.find(arg => arg.startsWith("--config="));
  const path = flag ? flag.slice("--config=".length) : process.env.CASCET_CLOUD_CONFIG;
  if (!path) throw new Error("no config: pass --config=<path> or set CASCET_CLOUD_CONFIG");
  return path;
}

async function main(argv: string[]): Promise<number> {
  const [command, ...rest] = argv;
  switch (command) {
    case "serve": {
      const config = loadConfig(configPath(rest), process.env);
      const cloud = await startCloud(config, process.env);
      console.log(`[cloud] CasCet Cloud listening on ${cloud.url} (${config.network}, public origin ${config.publicOrigin})`);
      let stopping = false;
      const stop = (signal: string) => {
        if (stopping) return;
        stopping = true;
        console.log(`[cloud] ${signal}: closing`);
        void cloud.close().then(
          () => process.exit(0),
          err => {
            console.error(`[cloud] close failed: ${logSafe(err)}`);
            process.exit(1);
          },
        );
      };
      process.on("SIGTERM", () => stop("SIGTERM"));
      process.on("SIGINT", () => stop("SIGINT"));
      return -1;
    }
    case "kek-init": {
      const path = rest[0];
      if (!path) throw new Error("usage: cascet-cloud kek-init <path>");
      kekInit(path);
      console.log(`wrote a new KEK to ${path} (mode 0600)`);
      return 0;
    }
    case "ledger-verify": {
      const config = loadConfig(configPath(rest), process.env);
      const db = openDb(join(config.dataDir, "cloud.db"));
      try {
        const result = createLedger(db, { graceDays: config.lapse.graceDays, suspendDays: config.lapse.suspendDays }).verifyChain();
        console.log(result.ok ? `ledger ok: ${result.entries} entries` : `LEDGER BROKEN at seq ${result.badSeq}${result.reason ? `: ${result.reason}` : ""}`);
        return result.ok ? 0 : 2;
      } finally {
        db.close();
      }
    }
    case "backup":
      await (await import("./ops/backup.js")).runBackup(rest);
      return 0;
    case "dev-upstream":
      await (await import("./hosted/dev-upstream.js")).runDevUpstream(rest);
      return -1;
    default:
      console.log(USAGE);
      return command === undefined || command === "help" || command === "--help" ? 0 : 1;
  }
}

main(process.argv.slice(2)).then(
  code => {
    if (code >= 0) process.exitCode = code;
  },
  err => {
    console.error(`cascet-cloud: ${logSafe(err, 1000)}`);
    process.exitCode = 1;
  },
);

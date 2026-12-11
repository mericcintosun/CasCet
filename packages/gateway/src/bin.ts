import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { cascetConfigSchema } from "@cascet/core";
import { startGateway } from "./server.js";
import { log, logSafe } from "./log.js";
import { gatewayProcessHooks } from "./process-hooks.js";

const configPath = resolve(process.argv[2] ?? "cascet.config.json");
const raw: unknown = JSON.parse(readFileSync(configPath, "utf8"));
const cfg = cascetConfigSchema.parse(raw);

// SIGINT/SIGTERM drain calls in flight (a second one exits at once); a lost upstream exits 1 so a supervisor restarts us.
const hooks = gatewayProcessHooks();
try {
  hooks.attach(await startGateway(cfg, { onFatal: hooks.onFatal }));
} catch (err) {
  log.error(`[gateway] failed to start: ${logSafe(err)}`);
  process.exit(1);
}

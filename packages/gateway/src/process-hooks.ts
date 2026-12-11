import { log, logSafe } from "./log.js";
import type { RunningGateway } from "./server.js";

/** The signals that stop a gateway process. */
export const STOP_SIGNALS = ["SIGINT", "SIGTERM"] as const;
export type StopSignal = (typeof STOP_SIGNALS)[number];

/** The parts of `process` that {@link gatewayProcessHooks} uses (tests pass a fake). */
export interface GatewayProcess {
  on(signal: StopSignal, listener: () => void): unknown;
  exit(code: number): void;
}

export interface GatewayProcessHooks {
  /** Pass as GatewayOptions.onFatal: the upstream is gone for good. */
  onFatal: (error: Error) => void;
  /** Call once startGateway resolved: from then on the signals stop the gateway. */
  attach: (gateway: Pick<RunningGateway, "close" | "drainTimeoutMs">) => void;
}

/**
 * Process handling for a gateway that is the process's main job (the gateway's
 * own bin and `cascet wrap`):
 *
 * - the first SIGINT or SIGTERM lets calls in flight finish, for at most the
 *   gateway's drain bound (a paid call may be settling, and cutting it would
 *   leave a settled payment without its receipt), then exits 0;
 * - a fatal upstream error (reconnects exhausted) closes the gateway the same
 *   way and exits 1, so a process supervisor restarts it;
 * - a signal while the gateway is already stopping exits 1 at once, without
 *   waiting for calls in flight.
 *
 * A fatal error that arrives before {@link GatewayProcessHooks.attach} is
 * acted on when attach runs.
 */
export function gatewayProcessHooks(proc: GatewayProcess = process): GatewayProcessHooks {
  let gateway: Pick<RunningGateway, "close" | "drainTimeoutMs"> | undefined;
  let stopping = false;
  let closing = false;
  let exitCode = 0;

  const closeThenExit = (): void => {
    if (closing || gateway === undefined) return;
    closing = true;
    // Read the code when close() is done: a fatal error while draining turns a clean stop into exit 1.
    void gateway
      .close()
      .catch(error => log.error(`[gateway] closing failed: ${logSafe(error)}`))
      .finally(() => proc.exit(exitCode));
  };

  return {
    onFatal: error => {
      log.error(`[gateway] ${logSafe(error)}; stopping (exit code 1)`);
      exitCode = 1;
      stopping = true;
      closeThenExit();
    },
    attach: running => {
      if (gateway !== undefined) throw new Error("gatewayProcessHooks: attach() takes one gateway, once");
      gateway = running;
      const bound = Math.ceil(running.drainTimeoutMs / 1_000);
      for (const signal of STOP_SIGNALS) {
        proc.on(signal, () => {
          if (stopping) {
            log.warn(`[gateway] ${signal} while stopping: exiting now, without waiting for calls in flight`);
            proc.exit(1);
            return;
          }
          stopping = true;
          log.info(`[gateway] ${signal}: letting calls in flight finish (at most ${bound} s), then exiting; send SIGINT or SIGTERM again to exit now`);
          closeThenExit();
        });
      }
      if (stopping) closeThenExit();
    },
  };
}

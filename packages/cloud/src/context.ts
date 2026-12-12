import type { EnvSource } from "@cascet/core";
import type { Response, Router } from "express";
import type { Auth } from "./auth.js";
import type { CloudConfig, FeatureFlags } from "./config.js";
import type { CloudDb } from "./db.js";
import type { Ledger } from "./ledger.js";

/** The signed-in account of a bearer request (set by requireSession). */
export interface SessionInfo {
  accountId: string;
  publicKey: string;
  sessionCreatedAt: string;
}

/** The verified agent of an agent-signed request (set by requireAgent). */
export interface AgentInfo {
  publicKey: string;
  accountHash: string;
  team: string;
}

declare global {
  // eslint-disable-next-line @typescript-eslint/no-namespace
  namespace Express {
    interface Request {
      cloud?: SessionInfo;
      agent?: AgentInfo;
      /** The exact JSON body bytes (set by the front's JSON parser). */
      rawBody?: Buffer;
    }
  }
}

export interface CloudLog {
  info(message: string): void;
  warn(message: string): void;
  error(message: string): void;
}

export interface CloudContext {
  config: CloudConfig;
  flags: FeatureFlags;
  /** The process environment the cloud was started with (KEK path, facilitator keys, flags). */
  env: EnvSource;
  db: CloudDb;
  ledger: Ledger;
  auth: Auth;
  now(): Date;
  log: CloudLog;
  /** Append to audit_log. `detail` is stored as JSON; never put secrets in it. */
  audit(actor: string, action: string, target?: string, detail?: unknown): void;
}

export interface CloudModule {
  routes(ctx: CloudContext): Router;
  start?(ctx: CloudContext): Promise<{ close(): Promise<void> }>;
}

/** Make untrusted text safe for one log line: control characters replaced, length capped. */
export function logSafe(value: unknown, max = 300): string {
  const text = value instanceof Error ? value.message : typeof value === "string" ? value : String(value);
  // Control characters and the Unicode line/paragraph separators (U+2028, U+2029).
  const clean = text.replace(new RegExp("[\\x00-\\x1f\\x7f-\\x9f\\u2028\\u2029]", "g"), " ");
  return clean.length > max ? `${clean.slice(0, max)}…` : clean;
}

export const cloudLog: CloudLog = {
  info: message => console.log(`[cloud] ${logSafe(message, 2000)}`),
  warn: message => console.warn(`[cloud] ${logSafe(message, 2000)}`),
  error: message => console.error(`[cloud] ${logSafe(message, 2000)}`),
};

/** An error with an HTTP status and a stable code; the front answers `{error: {code, message}}`. */
export class CloudHttpError extends Error {
  constructor(
    readonly status: number,
    readonly code: string,
    message: string,
  ) {
    super(message);
    this.name = "CloudHttpError";
  }
}

export function sendError(res: Response, status: number, code: string, message: string): void {
  res.status(status).json({ error: { code, message } });
}

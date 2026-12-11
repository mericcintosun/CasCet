import { appendFileSync, chmodSync, existsSync, mkdirSync, readFileSync, statSync } from "node:fs";
import { dirname } from "node:path";
import { isLoopbackHostname, shellQuote, type CascetEvent, type PaymentReceipt } from "@cascet/core";
import { log, logSafe } from "./log.js";

/**
 * The receipt log holds every buyer's account, tool, amount, time and nonce:
 * only its owner may read it. The folder it creates is 0700 and the file 0600
 * (the mode applies when the file is created).
 */
const RECEIPT_DIR_MODE = 0o700;
const RECEIPT_FILE_MODE = 0o600;

/** Options of a ReceiptStore other than the clock. */
export interface ReceiptStoreOptions {
  /** The platform, for tests. On Windows there are no mode bits to check. */
  platform?: NodeJS.Platform;
}

/**
 * Restrict an existing receipt log that group or others can read or write to
 * its owner (gateways before 0.1.2 created it 0644). Logs what it did, or
 * what to run when it could not.
 */
function restrictExistingLog(filePath: string, platform: NodeJS.Platform): void {
  if (platform === "win32") return;
  let mode: number;
  try {
    mode = statSync(filePath).mode & 0o777;
  } catch {
    return;
  }
  if ((mode & 0o077) === 0) return;
  const was = mode.toString(8).padStart(4, "0");
  try {
    chmodSync(filePath, RECEIPT_FILE_MODE);
    log.warn(
      `[gateway] the receipt log ${logSafe(filePath)} was open to other users of this machine (mode ${was}): ` +
        "it is now 0600, open to its owner only",
    );
  } catch {
    log.warn(
      `[gateway] the receipt log ${logSafe(filePath)} is open to other users of this machine (mode ${was}) ` +
        `and holds every buyer's account, tool and amount: run chmod 600 ${logSafe(shellQuote(filePath))}`,
    );
  }
}

/**
 * Write-ahead record of a paid call that is about to run. It is appended after
 * the facilitator verified the authorization and before the tool runs or the
 * payment settles, so a restarted gateway still refuses that authorization
 * even if the process died before the call's receipt was written.
 */
export interface AuthorizationRecord {
  kind: "authorization";
  /** Payer account: "00" + account hash, as the gateway parsed it from the authorization. */
  payer: string;
  /** Authorization nonce, 64 lowercase hex. */
  nonce: string;
  /** Unix seconds; after this the token refuses the authorization anyway. */
  validBefore: number;
  /**
   * Token the authorization pays in (bare package hash). Absent in records of
   * gateways that sold one token only. Informational: replays are refused per
   * (payer, nonce) across every token, whatever this says.
   */
  asset?: string;
  /**
   * Amount the authorization pays, in raw token units. Absent in older records.
   * A restarted gateway keeps counting it in flight if the process died before
   * the call's receipt was written.
   */
  amountRaw?: string;
  /** Payment id of the call (its receipt carries the same id). */
  paymentId: string;
  tool: string;
  createdAt: string;
}

/** Loaded authorization records older than this past their validBefore are dropped. */
const AUTHORIZATION_RETENTION_SECONDS = 3_600;

function isAuthorizationRecord(value: unknown): value is AuthorizationRecord {
  if (typeof value !== "object" || value === null) return false;
  const r = value as Record<string, unknown>;
  return (
    r.kind === "authorization" &&
    typeof r.payer === "string" &&
    typeof r.nonce === "string" &&
    typeof r.validBefore === "number" &&
    Number.isFinite(r.validBefore)
  );
}

/**
 * Append-only JSONL receipt store with an in-memory index.
 *
 * A receipt can be written more than once (for example when its on-chain
 * anchor lands after the payment settled); the log keeps every version and the
 * last line for an id wins when the file is loaded again. The same log holds
 * the write-ahead authorization records (lines with `kind: "authorization"`
 * and no `id`, which older loaders skip).
 */
export class ReceiptStore {
  private readonly receipts = new Map<string, PaymentReceipt>();
  private readonly loadedAuthorizations: AuthorizationRecord[] = [];

  constructor(
    private readonly filePath: string,
    now: () => number = Date.now,
    options: ReceiptStoreOptions = {},
  ) {
    if (existsSync(filePath)) {
      restrictExistingLog(filePath, options.platform ?? process.platform);
      const oldest = Math.floor(now() / 1_000) - AUTHORIZATION_RETENTION_SECONDS;
      for (const line of readFileSync(filePath, "utf8").split("\n")) {
        if (!line.trim()) continue;
        let value: unknown;
        try {
          value = JSON.parse(line);
        } catch {
          continue; // skip a corrupt line
        }
        if (isAuthorizationRecord(value)) {
          if (value.validBefore >= oldest) this.loadedAuthorizations.push(value);
        } else if (typeof value === "object" && value !== null && typeof (value as PaymentReceipt).id === "string") {
          const receipt = value as PaymentReceipt;
          this.receipts.set(receipt.id, receipt);
        }
      }
    } else {
      mkdirSync(dirname(filePath), { recursive: true, mode: RECEIPT_DIR_MODE });
    }
  }

  /** Add a receipt. It is indexed in memory even when writing the log throws. */
  add(receipt: PaymentReceipt): void {
    this.receipts.set(receipt.id, receipt);
    appendFileSync(this.filePath, `${JSON.stringify(receipt)}\n`, { mode: RECEIPT_FILE_MODE });
  }

  /** Persist a new version of a receipt that was already added. */
  update(receipt: PaymentReceipt): void {
    this.add(receipt);
  }

  /** Append a write-ahead authorization record. Throws when the log cannot be written. */
  appendAuthorization(record: AuthorizationRecord): void {
    appendFileSync(this.filePath, `${JSON.stringify(record)}\n`, { mode: RECEIPT_FILE_MODE });
  }

  list(): PaymentReceipt[] {
    return [...this.receipts.values()];
  }

  /** Authorization records found in the log at startup (recent ones only). */
  authorizations(): AuthorizationRecord[] {
    return [...this.loadedAuthorizations];
  }
}

/** Whether a URL hostname names this machine (now in @cascet/core, which the config schema shares). */
export { isLoopbackHostname };

/** Headers of an ingest push: the bearer token only over https or to this machine. */
export function ingestHeaders(url: URL, token: string | undefined): Record<string, string> {
  const headers: Record<string, string> = { "content-type": "application/json" };
  if (token && (url.protocol === "https:" || isLoopbackHostname(url.hostname))) {
    headers.authorization = `Bearer ${token}`;
  }
  return headers;
}

/**
 * Fire-and-forget event push to the dashboard ingest endpoint. The ingest
 * bearer token (CASCET_INGEST_TOKEN) is only sent over https or to this
 * machine, never in clear text across a network.
 */
export function makeEventPusher(
  eventsUrl?: string,
  token: string | undefined = process.env.CASCET_INGEST_TOKEN,
): (event: CascetEvent) => void {
  if (!eventsUrl) return () => {};
  const url = new URL(eventsUrl);
  const headers = ingestHeaders(url, token);
  if (token && !headers.authorization) {
    log.warn(`[events] not sending CASCET_INGEST_TOKEN to ${logSafe(url.origin)} over plain http; use https for a remote dashboard`);
  }
  return event => {
    fetch(url, {
      method: "POST",
      headers,
      body: JSON.stringify(event),
      signal: AbortSignal.timeout(5_000),
    }).catch(() => {
      // dashboard being down must never break payments
    });
  };
}

import { closeSync, mkdirSync, openSync, readFileSync, renameSync, statSync, unlinkSync, writeFileSync, chmodSync } from "node:fs";
import { join } from "node:path";

/**
 * Per-agent spend totals per UTC day and month, per (network, asset), in
 * `<dir>/ledger-<accountHash>.json`, shared by every bridge of the same agent
 * on this machine. Each read-modify-write holds a lock file (created with
 * "wx", stale after 30 s), writes synchronously to a temp file and renames it
 * over the ledger. File mode 0600, directory 0700.
 */

const LOCK_STALE_MS = 30_000;
const LOCK_WAIT_MS = 5_000;
const KEEP_DAYS = 40;

interface LedgerFile {
  v: 1;
  days: Record<string, Record<string, string>>;
  months: Record<string, Record<string, string>>;
}

export interface LedgerCaps {
  day?: bigint;
  month?: bigint;
}

export type LedgerReserveResult = { ok: true; release(): void } | { ok: false; reason: string };

export function ensurePrivateDir(dir: string): void {
  mkdirSync(dir, { recursive: true, mode: 0o700 });
  try {
    chmodSync(dir, 0o700);
  } catch {
    // not ours to change; the files stay 0600
  }
}

function sleepSync(ms: number): void {
  Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, ms);
}

/** Run `fn` holding `<lockPath>` (created with "wx"); a lock older than 30 s is taken over. */
export function withFileLock<T>(lockPath: string, fn: () => T): T {
  const start = Date.now();
  for (;;) {
    try {
      closeSync(openSync(lockPath, "wx", 0o600));
      break;
    } catch (err) {
      if ((err as NodeJS.ErrnoException).code !== "EEXIST") throw err;
      try {
        if (Date.now() - statSync(lockPath).mtimeMs > LOCK_STALE_MS) unlinkSync(lockPath);
      } catch {
        // gone in between: retry
      }
      if (Date.now() - start > LOCK_WAIT_MS) throw new Error(`could not lock ${lockPath}`);
      sleepSync(5 + Math.floor(Math.random() * 10));
    }
  }
  try {
    return fn();
  } finally {
    try {
      unlinkSync(lockPath);
    } catch {
      // already removed
    }
  }
}

/** Write `text` to `path` atomically (temp file + rename), mode 0600. */
export function writeFileAtomic(path: string, text: string): void {
  const tmp = `${path}.${process.pid}.${Math.random().toString(16).slice(2)}.tmp`;
  writeFileSync(tmp, text, { mode: 0o600 });
  renameSync(tmp, path);
}

function key(network: string, asset: string): string {
  return `${network}|${asset.toLowerCase()}`;
}

export class TeamLedger {
  readonly path: string;
  private readonly lockPath: string;

  constructor(
    private readonly dir: string,
    accountHash: string,
    private readonly now: () => Date = () => new Date(),
  ) {
    if (!/^[0-9a-f]{2,80}$/i.test(accountHash)) throw new Error("ledger: invalid account hash");
    this.path = join(dir, `ledger-${accountHash.toLowerCase()}.json`);
    this.lockPath = `${this.path}.lock`;
  }

  private read(): LedgerFile {
    try {
      const parsed = JSON.parse(readFileSync(this.path, "utf8")) as LedgerFile;
      if (parsed && parsed.v === 1 && typeof parsed.days === "object" && typeof parsed.months === "object") return parsed;
    } catch (err) {
      if ((err as NodeJS.ErrnoException).code !== "ENOENT") throw new Error(`ledger ${this.path} is unreadable`);
    }
    return { v: 1, days: {}, months: {} };
  }

  private write(file: LedgerFile, at: Date): void {
    const cutoff = new Date(at.getTime() - KEEP_DAYS * 86_400_000).toISOString().slice(0, 10);
    for (const day of Object.keys(file.days)) if (day < cutoff) delete file.days[day];
    const monthCutoff = cutoff.slice(0, 7);
    for (const month of Object.keys(file.months)) if (month < monthCutoff) delete file.months[month];
    writeFileAtomic(this.path, `${JSON.stringify(file)}\n`);
  }

  private locked<T>(fn: () => T): T {
    ensurePrivateDir(this.dir);
    return withFileLock(this.lockPath, fn);
  }

  /** Today's and this month's totals (UTC) for one network and asset. */
  totals(network: string, asset: string, at = this.now()): { day: bigint; month: bigint } {
    const file = this.read();
    const k = key(network, asset);
    const iso = at.toISOString();
    return { day: BigInt(file.days[iso.slice(0, 10)]?.[k] ?? "0"), month: BigInt(file.months[iso.slice(0, 7)]?.[k] ?? "0") };
  }

  /**
   * Under the lock: refuse when `amount` would take today's or this month's
   * total above its cap, else add it. `release()` takes it back (only before
   * the payment is signed).
   */
  reserve(network: string, asset: string, amount: bigint, caps: LedgerCaps): LedgerReserveResult {
    const at = this.now();
    const day = at.toISOString().slice(0, 10);
    const month = at.toISOString().slice(0, 7);
    const k = key(network, asset);
    const refusal = this.locked(() => {
      const file = this.read();
      const dayTotal = BigInt(file.days[day]?.[k] ?? "0");
      const monthTotal = BigInt(file.months[month]?.[k] ?? "0");
      if (caps.day !== undefined && dayTotal + amount > caps.day) {
        return `the team day cap would be exceeded (${dayTotal} of ${caps.day} raw units used today, this call ${amount})`;
      }
      if (caps.month !== undefined && monthTotal + amount > caps.month) {
        return `the team month cap would be exceeded (${monthTotal} of ${caps.month} raw units used this month, this call ${amount})`;
      }
      (file.days[day] ??= {})[k] = (dayTotal + amount).toString();
      (file.months[month] ??= {})[k] = (monthTotal + amount).toString();
      this.write(file, at);
      return undefined;
    });
    if (refusal !== undefined) return { ok: false, reason: refusal };
    let released = false;
    return {
      ok: true,
      release: () => {
        if (released) return;
        released = true;
        this.locked(() => {
          const file = this.read();
          for (const [bucket, id] of [[file.days, day], [file.months, month]] as const) {
            const current = BigInt(bucket[id]?.[k] ?? "0");
            const next = current > amount ? current - amount : 0n;
            (bucket[id] ??= {})[k] = next.toString();
          }
          this.write(file, at);
        });
      },
    };
  }
}

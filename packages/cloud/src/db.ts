import { chmodSync, existsSync, mkdirSync } from "node:fs";
import { dirname } from "node:path";
import { backup, DatabaseSync } from "node:sqlite";

/** Schema v1 (design §2). All money rows cite a settle tx; the ledger is append-only. */
export const MIGRATION_V1 = `
CREATE TABLE meta(key TEXT PRIMARY KEY, value TEXT NOT NULL) STRICT;
CREATE TABLE accounts(id TEXT PRIMARY KEY, created_at TEXT NOT NULL, label TEXT) STRICT;
CREATE TABLE account_keys(account_hash TEXT PRIMARY KEY, public_key TEXT UNIQUE, account_id TEXT NOT NULL REFERENCES accounts(id),
  added_at TEXT NOT NULL) STRICT;
CREATE TABLE auth_challenges(nonce TEXT PRIMARY KEY, public_key TEXT NOT NULL, issued_at TEXT NOT NULL, expires_at TEXT NOT NULL,
  used_at TEXT, ip TEXT, net TEXT) STRICT;
CREATE INDEX auth_challenges_open ON auth_challenges(public_key, ip, expires_at);
CREATE INDEX auth_challenges_by_net ON auth_challenges(net, expires_at);
CREATE INDEX auth_challenges_unused ON auth_challenges(expires_at) WHERE used_at IS NULL;
CREATE TABLE agent_nonces(agent TEXT NOT NULL, nonce TEXT NOT NULL, expires_at INTEGER NOT NULL, PRIMARY KEY(agent, nonce)) STRICT;
CREATE INDEX agent_nonces_expiry ON agent_nonces(expires_at);
CREATE TABLE sessions(token_sha256 TEXT PRIMARY KEY, account_id TEXT NOT NULL, public_key TEXT NOT NULL, created_at TEXT NOT NULL,
  expires_at TEXT NOT NULL, revoked_at TEXT) STRICT;
CREATE TABLE payments(payment_id TEXT PRIMARY KEY, account_id TEXT NOT NULL, sku TEXT NOT NULL, network TEXT NOT NULL,
  payer TEXT NOT NULL, pay_to TEXT NOT NULL, asset TEXT NOT NULL, amount_raw TEXT NOT NULL, price_usd TEXT NOT NULL,
  usd_nano INTEGER NOT NULL, tx_hash TEXT NOT NULL, nonce TEXT NOT NULL, settled_at TEXT NOT NULL, receipt_json TEXT NOT NULL) STRICT;
CREATE TABLE entitlements(id INTEGER PRIMARY KEY, account_id TEXT NOT NULL, product TEXT NOT NULL CHECK(product IN
  ('hosted_gateway','team','support')), source TEXT NOT NULL CHECK(source IN ('paid','pilot','admin')), starts_at TEXT NOT NULL,
  ends_at TEXT NOT NULL, ref TEXT NOT NULL UNIQUE, created_at TEXT NOT NULL) STRICT;
CREATE TABLE orders(id TEXT PRIMARY KEY, account_id TEXT NOT NULL, sku TEXT NOT NULL, payment_id TEXT UNIQUE, status TEXT NOT NULL
  CHECK(status IN ('awaiting_intake','intake_received','in_progress','delivered','closed','refunded')), hours_total INTEGER NOT NULL
  DEFAULT 0, hours_used INTEGER NOT NULL DEFAULT 0, intake_json TEXT, admin_note TEXT, created_at TEXT NOT NULL, updated_at TEXT NOT NULL) STRICT;
CREATE TABLE ledger_entries(seq INTEGER PRIMARY KEY, created_at TEXT NOT NULL, account_id TEXT, kind TEXT NOT NULL CHECK(kind IN
  ('payment','credit_topup','usage_fee','refund','adjustment','entitlement')), ref TEXT NOT NULL, sku TEXT, network TEXT, asset TEXT,
  amount_raw TEXT NOT NULL DEFAULT '0', usd_nano INTEGER NOT NULL DEFAULT 0, credit_delta_nano INTEGER NOT NULL DEFAULT 0,
  tx_hash TEXT, ref_tx_hash TEXT, note TEXT, prev_hash TEXT NOT NULL, entry_hash TEXT NOT NULL UNIQUE, UNIQUE(kind, ref)) STRICT;
CREATE TRIGGER ledger_no_update BEFORE UPDATE ON ledger_entries BEGIN SELECT RAISE(ABORT,'ledger is append-only'); END;
CREATE TRIGGER ledger_no_delete BEFORE DELETE ON ledger_entries BEGIN SELECT RAISE(ABORT,'ledger is append-only'); END;
CREATE TABLE gateways(id TEXT PRIMARY KEY, account_id TEXT NOT NULL, slug TEXT NOT NULL UNIQUE, name TEXT NOT NULL,
  network TEXT NOT NULL, upstream_url TEXT NOT NULL, upstream_headers_json TEXT NOT NULL DEFAULT '{}', pay_to TEXT NOT NULL,
  tools_json TEXT NOT NULL DEFAULT '{}', free_tools_json TEXT NOT NULL DEFAULT '[]', status TEXT NOT NULL CHECK(status IN
  ('draft','approved','active','paused','deleted')), approved_by TEXT, last_error TEXT, created_at TEXT NOT NULL, updated_at TEXT NOT NULL) STRICT;
-- A payTo belongs to one live gateway; drafts do not reserve it (so a draft cannot block anyone).
CREATE UNIQUE INDEX gateways_payto_live ON gateways(pay_to) WHERE status IN ('approved','active','paused');
CREATE TABLE gateway_secrets(gateway_id TEXT NOT NULL, name TEXT NOT NULL, version INTEGER NOT NULL, dek_wrapped BLOB NOT NULL,
  iv BLOB NOT NULL, tag BLOB NOT NULL, ciphertext BLOB NOT NULL, fingerprint TEXT NOT NULL, set_at TEXT NOT NULL,
  PRIMARY KEY(gateway_id, name)) STRICT;
CREATE TABLE usage_events(receipt_id TEXT PRIMARY KEY, gateway_id TEXT NOT NULL, tool TEXT NOT NULL, status TEXT NOT NULL,
  payer TEXT NOT NULL, amount_raw TEXT NOT NULL, asset TEXT NOT NULL, price_usd TEXT NOT NULL, usd_nano INTEGER NOT NULL,
  tx_hash TEXT, created_at TEXT NOT NULL, updated_at TEXT NOT NULL, fee_nano INTEGER NOT NULL DEFAULT 0) STRICT;
CREATE INDEX usage_by_gateway_day ON usage_events(gateway_id, created_at);
CREATE TABLE teams(id TEXT PRIMARY KEY, account_id TEXT NOT NULL, name TEXT NOT NULL, frozen INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL) STRICT;
CREATE TABLE team_members(team_id TEXT NOT NULL, public_key TEXT NOT NULL, role TEXT NOT NULL CHECK(role IN ('admin','approver','viewer')),
  added_at TEXT NOT NULL, PRIMARY KEY(team_id, public_key)) STRICT;
CREATE TABLE team_invites(code_sha256 TEXT PRIMARY KEY, team_id TEXT NOT NULL, label TEXT, expires_at TEXT NOT NULL, used_at TEXT) STRICT;
CREATE TABLE team_agents(team_id TEXT NOT NULL, public_key TEXT NOT NULL, account_hash TEXT NOT NULL, label TEXT,
  state TEXT NOT NULL CHECK(state IN ('active','revoked')), joined_at TEXT NOT NULL, last_seen_at TEXT, revoked_at TEXT,
  PRIMARY KEY(team_id, public_key)) STRICT;
CREATE TABLE team_policies(team_id TEXT NOT NULL, version INTEGER NOT NULL, policy_json TEXT NOT NULL, signer_key TEXT NOT NULL,
  signature TEXT NOT NULL, expires_at TEXT NOT NULL, created_at TEXT NOT NULL, PRIMARY KEY(team_id, version)) STRICT;
CREATE TABLE approvals(id TEXT PRIMARY KEY, team_id TEXT NOT NULL, agent_key TEXT NOT NULL, request_json TEXT NOT NULL,
  request_sha256 TEXT NOT NULL, status TEXT NOT NULL CHECK(status IN ('pending','granted','denied','expired')), reason TEXT,
  created_at TEXT NOT NULL, expires_at TEXT NOT NULL) STRICT;
CREATE TABLE grants(id TEXT PRIMARY KEY, approval_id TEXT NOT NULL UNIQUE, team_id TEXT NOT NULL, grant_json TEXT NOT NULL,
  signer_key TEXT NOT NULL, signature TEXT NOT NULL, max_uses INTEGER NOT NULL, uses INTEGER NOT NULL DEFAULT 0,
  valid_until TEXT NOT NULL, created_at TEXT NOT NULL) STRICT;
CREATE TABLE spend_reports(team_id TEXT NOT NULL, agent_key TEXT NOT NULL, nonce TEXT NOT NULL, payer TEXT NOT NULL, pay_to TEXT NOT NULL,
  asset TEXT NOT NULL, network TEXT NOT NULL, amount_raw TEXT NOT NULL, valid_before TEXT, tool TEXT, gateway_origin TEXT,
  payment_id TEXT, tx_hash TEXT, created_at TEXT NOT NULL, PRIMARY KEY(team_id, nonce)) STRICT;
CREATE INDEX spend_reports_by_agent ON spend_reports(team_id, agent_key, created_at);
CREATE INDEX spend_reports_by_age ON spend_reports(created_at);
CREATE INDEX approvals_pending ON approvals(team_id, agent_key, status);
CREATE TABLE audit_log(id INTEGER PRIMARY KEY, at TEXT NOT NULL, actor TEXT NOT NULL, action TEXT NOT NULL, target TEXT,
  detail_json TEXT) STRICT;
CREATE INDEX audit_by_actor ON audit_log(actor, action, at);
`;

export const SCHEMA_VERSION = 1;

export interface CloudDb {
  /** The raw connection (prepared statements). */
  sql: DatabaseSync;
  path: string;
  /** Run `fn` in one BEGIN IMMEDIATE transaction (nested calls join the outer one). */
  tx<T>(fn: () => T): T;
  /** Online backup into `file` (node:sqlite backup). */
  backupTo(file: string): Promise<void>;
  /** PRAGMA integrity_check: "ok" when healthy. */
  integrityCheck(): string;
  close(): void;
}

/** Open (and migrate) the cloud database; the file is 0600 in a 0700 directory. ":memory:" works for tests. */
export function openDb(path: string): CloudDb {
  if (path !== ":memory:") {
    const dir = dirname(path);
    if (!existsSync(dir)) mkdirSync(dir, { recursive: true, mode: 0o700 });
  }
  const sql = new DatabaseSync(path);
  if (path !== ":memory:") chmodSync(path, 0o600);
  sql.exec("PRAGMA journal_mode = WAL");
  sql.exec("PRAGMA synchronous = FULL");
  sql.exec("PRAGMA foreign_keys = ON");
  sql.exec("PRAGMA busy_timeout = 5000");

  let depth = 0;
  const tx = <T>(fn: () => T): T => {
    if (depth > 0) return fn();
    sql.exec("BEGIN IMMEDIATE");
    depth++;
    try {
      const result = fn();
      sql.exec("COMMIT");
      return result;
    } catch (err) {
      try {
        sql.exec("ROLLBACK");
      } catch {
        // already rolled back
      }
      throw err;
    } finally {
      depth--;
    }
  };

  const hasMeta = sql.prepare("SELECT name FROM sqlite_master WHERE type='table' AND name='meta'").get();
  if (!hasMeta) {
    tx(() => {
      sql.exec(MIGRATION_V1);
      const now = new Date().toISOString();
      sql.prepare("INSERT INTO meta(key, value) VALUES ('schema_version', ?), ('created_at', ?)").run(String(SCHEMA_VERSION), now);
    });
  } else {
    const row = sql.prepare("SELECT value FROM meta WHERE key='schema_version'").get() as { value: string } | undefined;
    if (row?.value !== String(SCHEMA_VERSION)) throw new Error(`cloud database ${path} has schema version ${row?.value ?? "?"}, expected ${SCHEMA_VERSION}`);
  }

  return {
    sql,
    path,
    tx,
    backupTo: async (file: string) => {
      await backup(sql, file);
      chmodSync(file, 0o600);
    },
    integrityCheck: () => {
      const rows = sql.prepare("PRAGMA integrity_check").all() as Array<{ integrity_check: string }>;
      return rows.map(row => row.integrity_check).join("; ");
    },
    close: () => sql.close(),
  };
}

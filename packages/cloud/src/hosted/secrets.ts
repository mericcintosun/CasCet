import { createCipheriv, createDecipheriv, createHmac, hkdfSync, randomBytes } from "node:crypto";
import type { CloudDb } from "../db.js";

/**
 * Hosted-gateway secrets (design §7.5): one data key (DEK) per gateway, wrapped
 * with AES-256-GCM under the KEK; each secret AES-256-GCM under the DEK with
 * AAD "gatewayId|name|version". Write-only: reads give a fingerprint, never a
 * value. Values are decrypted only into the env object of the tenant gateway.
 * Deleting the rows destroys the DEK (crypto-shred).
 */

export const SECRET_NAME = /^[A-Z][A-Z0-9_]{0,63}$/;
export const MAX_SECRET_BYTES = 4096;
export const MAX_SECRETS_PER_GATEWAY = 8;
/** Names the platform uses in a tenant's env; sellers cannot take them. */
export const RESERVED_SECRET_PREFIX = "CASCET_";

export interface SecretMeta {
  name: string;
  fingerprint: string;
  setAt: string;
  version: number;
}

export interface Secrets {
  set(gatewayId: string, name: string, value: string): SecretMeta;
  delete(gatewayId: string, name: string): boolean;
  list(gatewayId: string): SecretMeta[];
  names(gatewayId: string): string[];
  decryptAll(gatewayId: string): Record<string, string>;
  shred(gatewayId: string): void;
}

export class SecretError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "SecretError";
  }
}

interface Row {
  name: string;
  version: number;
  dek_wrapped: Uint8Array;
  iv: Uint8Array;
  tag: Uint8Array;
  ciphertext: Uint8Array;
  fingerprint: string;
  set_at: string;
}

function seal(key: Buffer, plain: Buffer, aad: string): { iv: Buffer; tag: Buffer; ct: Buffer } {
  const iv = randomBytes(12);
  const cipher = createCipheriv("aes-256-gcm", key, iv);
  cipher.setAAD(Buffer.from(aad, "utf8"));
  const ct = Buffer.concat([cipher.update(plain), cipher.final()]);
  return { iv, tag: cipher.getAuthTag(), ct };
}

function open(key: Buffer, iv: Uint8Array, tag: Uint8Array, ct: Uint8Array, aad: string): Buffer {
  const decipher = createDecipheriv("aes-256-gcm", key, iv);
  decipher.setAAD(Buffer.from(aad, "utf8"));
  decipher.setAuthTag(tag);
  return Buffer.concat([decipher.update(ct), decipher.final()]);
}

/** dek_wrapped = iv(12) | tag(16) | ciphertext(32), AAD "dek|<gatewayId>". */
function wrapDek(kek: Buffer, gatewayId: string, dek: Buffer): Buffer {
  const { iv, tag, ct } = seal(kek, dek, `dek|${gatewayId}`);
  return Buffer.concat([iv, tag, ct]);
}

function unwrapDek(kek: Buffer, gatewayId: string, wrapped: Uint8Array): Buffer {
  const buf = Buffer.from(wrapped);
  return open(kek, buf.subarray(0, 12), buf.subarray(12, 28), buf.subarray(28), `dek|${gatewayId}`);
}

/**
 * A keyed fingerprint (HMAC-SHA256 under a key derived from the KEK), so a
 * database or backup copy alone cannot be used to guess a short secret.
 */
export function fingerprintOf(kek: Buffer, gatewayId: string, name: string, value: string): string {
  const key = Buffer.from(hkdfSync("sha256", kek, Buffer.alloc(0), Buffer.from("cascet-secret-fp"), 32));
  return createHmac("sha256", key).update(`${gatewayId}|${name}|${value}`, "utf8").digest("hex").slice(0, 12);
}

export function createSecrets(db: CloudDb, kek: () => Buffer): Secrets {
  const sql = db.sql;
  // Deleted rows are overwritten in the file, so a shredded DEK does not linger in free pages.
  sql.exec("PRAGMA secure_delete = ON");

  const rows = (gatewayId: string) =>
    sql.prepare("SELECT * FROM gateway_secrets WHERE gateway_id = ? ORDER BY name").all(gatewayId) as unknown as Row[];

  function dekFor(gatewayId: string, existing: Row[]): { dek: Buffer; wrapped: Buffer } {
    const first = existing[0];
    if (first) return { dek: unwrapDek(kek(), gatewayId, first.dek_wrapped), wrapped: Buffer.from(first.dek_wrapped) };
    const dek = randomBytes(32);
    return { dek, wrapped: wrapDek(kek(), gatewayId, dek) };
  }

  return {
    set(gatewayId, name, value) {
      if (!SECRET_NAME.test(name)) throw new SecretError("a secret name is 1-64 characters: an upper-case letter, then A-Z, 0-9 or _");
      if (name.startsWith(RESERVED_SECRET_PREFIX)) throw new SecretError(`secret names starting with ${RESERVED_SECRET_PREFIX} are reserved`);
      if (typeof value !== "string" || value.length === 0) throw new SecretError("a secret value must be a non-empty string");
      if (Buffer.byteLength(value, "utf8") > MAX_SECRET_BYTES) throw new SecretError(`a secret value is at most ${MAX_SECRET_BYTES} bytes`);
      if (/[\u0000-\u0008\u000a-\u001f\u007f]/.test(value)) throw new SecretError("a secret value cannot hold line breaks or control characters");
      return db.tx(() => {
        const existing = rows(gatewayId);
        const prior = existing.find(r => r.name === name);
        if (!prior && existing.length >= MAX_SECRETS_PER_GATEWAY) throw new SecretError(`at most ${MAX_SECRETS_PER_GATEWAY} secrets per gateway`);
        const { dek, wrapped } = dekFor(gatewayId, existing);
        const version = (prior?.version ?? 0) + 1;
        const { iv, tag, ct } = seal(dek, Buffer.from(value, "utf8"), `${gatewayId}|${name}|${version}`);
        const meta: SecretMeta = { name, version, fingerprint: fingerprintOf(kek(), gatewayId, name, value), setAt: new Date().toISOString() };
        sql
          .prepare(
            `INSERT INTO gateway_secrets(gateway_id, name, version, dek_wrapped, iv, tag, ciphertext, fingerprint, set_at)
             VALUES (?,?,?,?,?,?,?,?,?)
             ON CONFLICT(gateway_id, name) DO UPDATE SET version=excluded.version, dek_wrapped=excluded.dek_wrapped, iv=excluded.iv,
               tag=excluded.tag, ciphertext=excluded.ciphertext, fingerprint=excluded.fingerprint, set_at=excluded.set_at`,
          )
          .run(gatewayId, name, version, wrapped, iv, tag, ct, meta.fingerprint, meta.setAt);
        return meta;
      });
    },
    delete(gatewayId, name) {
      return Number(sql.prepare("DELETE FROM gateway_secrets WHERE gateway_id = ? AND name = ?").run(gatewayId, name).changes) > 0;
    },
    list(gatewayId) {
      return rows(gatewayId).map(r => ({ name: r.name, version: Number(r.version), fingerprint: r.fingerprint, setAt: r.set_at }));
    },
    names(gatewayId) {
      return (sql.prepare("SELECT name FROM gateway_secrets WHERE gateway_id = ?").all(gatewayId) as Array<{ name: string }>).map(r => r.name);
    },
    decryptAll(gatewayId) {
      const existing = rows(gatewayId);
      const out: Record<string, string> = {};
      if (existing.length === 0) return out;
      const key = kek();
      for (const r of existing) {
        const dek = unwrapDek(key, gatewayId, r.dek_wrapped);
        out[r.name] = open(dek, r.iv, r.tag, r.ciphertext, `${gatewayId}|${r.name}|${Number(r.version)}`).toString("utf8");
      }
      return out;
    },
    shred(gatewayId) {
      sql.prepare("DELETE FROM gateway_secrets WHERE gateway_id = ?").run(gatewayId);
    },
  };
}

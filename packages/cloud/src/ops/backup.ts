import {
  createCipheriv,
  createDecipheriv,
  createHash,
  createPrivateKey,
  createPublicKey,
  diffieHellman,
  generateKeyPairSync,
  hkdfSync,
  randomBytes,
  type KeyObject,
} from "node:crypto";
import {
  chmodSync,
  closeSync,
  copyFileSync,
  existsSync,
  fstatSync,
  mkdirSync,
  mkdtempSync,
  openSync,
  readdirSync,
  readFileSync,
  rmSync,
  statSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, relative, sep } from "node:path";
import { loadConfig } from "../config.js";
import { openDb } from "../db.js";
import { createLedger } from "../ledger.js";

/**
 * Sealed backups (design §12). `backup --out=<empty dir>` copies the database
 * with SQLite's online backup, checks the copy (integrity + ledger chain),
 * copies the billing and tenant receipts, writes a manifest with sha256s and,
 * with a recipient, seals every file to the owner's X25519 public key
 * (ephemeral X25519 + HKDF-SHA256 + AES-256-GCM, AAD = file name) and deletes
 * the plaintext. Only cloud.db and *.jsonl receipts are ever copied: never the
 * KEK, a PEM or any other key file.
 */

export const BACKUP_FORMAT = "cascet-cloud-backup/1";
export const MANIFEST = "manifest.json";
export const DB_FILE = "cloud.db";
const SEALED_SUFFIX = ".sealed";
const SEAL_VERSION = 1;
const HKDF_INFO = Buffer.from("cascet-cloud-backup-v1");
const X25519_SPKI_PREFIX = Buffer.from("302a300506032b656e032100", "hex");
const SAFE_NAME = /^[A-Za-z0-9._-]+(\/[A-Za-z0-9._-]+)*$/;

export interface ManifestFile {
  name: string;
  bytes: number;
  sha256: string;
}

export interface BackupManifest {
  format: typeof BACKUP_FORMAT;
  createdAt: string;
  integrity: string;
  ledgerEntries: number;
  /** The last ledger entry: a later backup must contain it unchanged (restore-check --previous). */
  ledgerHead?: { seq: number; entryHash: string } | null;
  sealedTo: string | null;
  files: ManifestFile[];
}

// --- sealing (port of lean-checks/seal-check.mjs) ---

function rawPublic(key: KeyObject): Buffer {
  return Buffer.from(key.export({ format: "der", type: "spki" })).subarray(-32);
}

function publicFromRaw(raw: Buffer): KeyObject {
  return createPublicKey({ key: Buffer.concat([X25519_SPKI_PREFIX, raw]), format: "der", type: "spki" });
}

function aadFor(name: string): Buffer {
  return Buffer.from(`${BACKUP_FORMAT}|${name}`);
}

export function parseRecipient(hex: string): Buffer {
  const clean = hex.trim().toLowerCase();
  if (!/^[0-9a-f]{64}$/.test(clean)) throw new Error("the backup recipient must be a 32-byte X25519 public key in hex (64 characters)");
  return Buffer.from(clean, "hex");
}

/** Seal `plaintext` to `recipientRaw`: [1][ephemeral pub 32][iv 12][tag 16][ciphertext]. */
export function seal(recipientRaw: Buffer, plaintext: Buffer, name: string): Buffer {
  const eph = generateKeyPairSync("x25519");
  const shared = diffieHellman({ privateKey: eph.privateKey, publicKey: publicFromRaw(recipientRaw) });
  const ephRaw = rawPublic(eph.publicKey);
  const key = Buffer.from(hkdfSync("sha256", shared, Buffer.concat([ephRaw, recipientRaw]), HKDF_INFO, 32));
  const iv = randomBytes(12);
  const cipher = createCipheriv("aes-256-gcm", key, iv);
  cipher.setAAD(aadFor(name));
  const ct = Buffer.concat([cipher.update(plaintext), cipher.final()]);
  return Buffer.concat([Buffer.from([SEAL_VERSION]), ephRaw, iv, cipher.getAuthTag(), ct]);
}

/** Open a sealed file with the owner's X25519 private key; throws on any tamper, wrong key or moved name. */
export function unseal(identity: KeyObject, sealed: Buffer, name: string): Buffer {
  if (sealed.length < 61 || sealed[0] !== SEAL_VERSION) throw new Error(`${name}: not a sealed backup file`);
  const ephRaw = sealed.subarray(1, 33);
  const iv = sealed.subarray(33, 45);
  const tag = sealed.subarray(45, 61);
  const ct = sealed.subarray(61);
  const recipientRaw = rawPublic(createPublicKey(identity));
  const shared = diffieHellman({ privateKey: identity, publicKey: publicFromRaw(Buffer.from(ephRaw)) });
  const key = Buffer.from(hkdfSync("sha256", shared, Buffer.concat([ephRaw, recipientRaw]), HKDF_INFO, 32));
  const decipher = createDecipheriv("aes-256-gcm", key, iv);
  decipher.setAAD(aadFor(name));
  decipher.setAuthTag(tag);
  try {
    return Buffer.concat([decipher.update(ct), decipher.final()]);
  } catch {
    throw new Error(`${name}: cannot open (wrong identity, or the file was changed)`);
  }
}

/** Write a new X25519 identity (PKCS#8 PEM, 0600, never overwrites) and return its public key hex. Run on the owner's machine, not the VPS. */
export function backupKeygen(identityPath: string): string {
  const pair = generateKeyPairSync("x25519");
  mkdirSync(dirname(identityPath), { recursive: true, mode: 0o700 });
  writeFileSync(identityPath, pair.privateKey.export({ format: "pem", type: "pkcs8" }), { mode: 0o600, flag: "wx" });
  return rawPublic(pair.publicKey).toString("hex");
}

function loadIdentity(path: string): KeyObject {
  // One open file for the mode check and the read: a file swapped in at the path meanwhile is never used.
  const fd = openSync(path, "r");
  let pem: Buffer;
  try {
    const mode = fstatSync(fd).mode & 0o777;
    if ((mode & 0o077) !== 0) throw new Error(`identity file ${path} is readable by others (mode ${mode.toString(8)}); chmod 600 it`);
    pem = readFileSync(fd);
  } finally {
    closeSync(fd);
  }
  const key = createPrivateKey(pem);
  if (key.asymmetricKeyType !== "x25519") throw new Error("the identity must be an X25519 private key (cascet-cloud backup --keygen)");
  return key;
}

// --- helpers ---

const sha256 = (data: Buffer) => createHash("sha256").update(data).digest("hex");

function prepareEmptyDir(dir: string, flag: string): void {
  if (existsSync(dir)) {
    if (!statSync(dir).isDirectory()) throw new Error(`${flag} ${dir} is not a directory`);
    if (readdirSync(dir).length > 0) throw new Error(`${flag} ${dir} is not empty; use a new, empty directory`);
    chmodSync(dir, 0o700);
  } else {
    mkdirSync(dir, { recursive: true, mode: 0o700 });
  }
}

function walk(root: string, dir: string, out: string[]): void {
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const full = join(dir, entry.name);
    if (entry.isDirectory()) walk(root, full, out);
    else if (entry.isFile()) out.push(relative(root, full).split(sep).join("/"));
  }
}

/** Receipt files to back up: billing/**.jsonl and tenants/<slug>/**.jsonl. Nothing else. */
function receiptFiles(dataDir: string): string[] {
  const found: string[] = [];
  for (const top of ["billing", "tenants"]) {
    const dir = join(dataDir, top);
    if (existsSync(dir) && statSync(dir).isDirectory()) walk(dataDir, dir, found);
  }
  return found.filter(name => name.endsWith(".jsonl") && SAFE_NAME.test(name)).sort();
}

function checkDbFile(
  path: string,
  previousHead?: { seq: number; entryHash: string } | null,
): { integrity: string; entries: number; head: { seq: number; entryHash: string } | null } {
  const db = openDb(path);
  try {
    const integrity = db.integrityCheck();
    const chain = createLedger(db, { graceDays: 7, suspendDays: 30 }).verifyChain();
    if (integrity !== "ok") throw new Error(`integrity check failed: ${integrity.slice(0, 300)}`);
    if (!chain.ok) throw new Error(`ledger chain broken at seq ${chain.badSeq}${chain.reason ? `: ${chain.reason}` : ""}`);
    if (previousHead) {
      // The chain is unkeyed: only an older copy of its head shows that it was not rewritten.
      const row = db.sql.prepare("SELECT entry_hash FROM ledger_entries WHERE seq = ?").get(previousHead.seq) as { entry_hash: string } | undefined;
      if (row?.entry_hash !== previousHead.entryHash) {
        throw new Error(`the ledger was rewritten: entry ${previousHead.seq} of the previous backup is ${row ? "different" : "missing"} here`);
      }
    }
    return { integrity, entries: chain.entries, head: chain.head ?? null };
  } finally {
    db.close();
    for (const extra of ["-wal", "-shm"]) rmSync(`${path}${extra}`, { force: true });
  }
}

// --- backup ---

export interface BackupResult {
  out: string;
  manifest: BackupManifest;
  /** Files in `out` (sealed names when sealed). */
  written: string[];
}

export async function createBackup(opts: { dataDir: string; out: string; recipientHex?: string; now?: Date }): Promise<BackupResult> {
  const recipient = opts.recipientHex ? parseRecipient(opts.recipientHex) : undefined;
  const dbPath = join(opts.dataDir, DB_FILE);
  if (!existsSync(dbPath)) throw new Error(`no ${DB_FILE} in ${opts.dataDir}`);
  prepareEmptyDir(opts.out, "--out");

  const live = openDb(dbPath);
  try {
    // The live chain first: never back up a broken ledger silently.
    const chain = createLedger(live, { graceDays: 7, suspendDays: 30 }).verifyChain();
    if (!chain.ok) throw new Error(`ledger chain broken at seq ${chain.badSeq}${chain.reason ? ` (${chain.reason})` : ""}; not backing up`);
    await live.backupTo(join(opts.out, DB_FILE));
  } finally {
    live.close();
  }
  const check = checkDbFile(join(opts.out, DB_FILE));

  const names = [DB_FILE];
  for (const name of receiptFiles(opts.dataDir)) {
    const target = join(opts.out, ...name.split("/"));
    mkdirSync(dirname(target), { recursive: true, mode: 0o700 });
    copyFileSync(join(opts.dataDir, ...name.split("/")), target);
    chmodSync(target, 0o600);
    names.push(name);
  }

  const files: ManifestFile[] = names.map(name => {
    const data = readFileSync(join(opts.out, ...name.split("/")));
    return { name, bytes: data.length, sha256: sha256(data) };
  });
  const manifest: BackupManifest = {
    format: BACKUP_FORMAT,
    createdAt: (opts.now ?? new Date()).toISOString(),
    integrity: check.integrity,
    ledgerEntries: check.entries,
    ledgerHead: check.head,
    sealedTo: recipient ? recipient.toString("hex") : null,
    files,
  };
  writeFileSync(join(opts.out, MANIFEST), `${JSON.stringify(manifest, null, 2)}\n`, { mode: 0o600 });

  const written: string[] = [];
  for (const name of [...names, MANIFEST]) {
    const path = join(opts.out, ...name.split("/"));
    if (recipient) {
      writeFileSync(`${path}${SEALED_SUFFIX}`, seal(recipient, readFileSync(path), name), { mode: 0o600 });
      rmSync(path);
      written.push(`${name}${SEALED_SUFFIX}`);
    } else {
      written.push(name);
    }
  }
  return { out: opts.out, manifest, written };
}

// --- restore check ---

export interface RestoreCheckResult {
  manifest: BackupManifest;
  integrity: string;
  ledgerEntries: number;
}

/**
 * Decrypt a backup into an empty directory (a temp dir removed afterwards when
 * `out` is not given), check every sha256, the database integrity and the
 * ledger chain.
 */
export function restoreCheck(opts: { inDir: string; identityPath?: string; out?: string; previousManifest?: string }): RestoreCheckResult {
  const present: string[] = [];
  walk(opts.inDir, opts.inDir, present);
  const sealed = present.some(name => name.endsWith(SEALED_SUFFIX));
  const identity = sealed ? (opts.identityPath ? loadIdentity(opts.identityPath) : undefined) : undefined;
  if (sealed && !identity) throw new Error("this backup is sealed: pass --identity=<owner X25519 key file>");

  const work = opts.out ?? mkdtempSync(join(tmpdir(), "cascet-cloud-restore-"));
  try {
    prepareEmptyDir(work, "--out");
    const readPlain = (name: string): Buffer => {
      if (!SAFE_NAME.test(name) || name.split("/").includes("..")) throw new Error(`unsafe file name in the backup: ${name.slice(0, 100)}`);
      const source = join(opts.inDir, ...name.split("/"));
      return identity ? unseal(identity, readFileSync(`${source}${SEALED_SUFFIX}`), name) : readFileSync(source);
    };
    const manifest = JSON.parse(readPlain(MANIFEST).toString("utf8")) as BackupManifest;
    if (manifest.format !== BACKUP_FORMAT || !Array.isArray(manifest.files)) throw new Error("not a CasCet Cloud backup manifest");
    const expected = new Set([MANIFEST, ...manifest.files.map(f => f.name)].map(n => (identity ? `${n}${SEALED_SUFFIX}` : n)));
    const extra = present.filter(name => !expected.has(name));
    if (extra.length > 0) throw new Error(`unexpected file in the backup: ${extra[0]!.slice(0, 100)}`);
    if (!manifest.files.some(f => f.name === DB_FILE)) throw new Error(`the manifest lists no ${DB_FILE}`);
    for (const file of manifest.files) {
      const data = readPlain(file.name);
      if (data.length !== file.bytes || sha256(data) !== file.sha256) throw new Error(`${file.name}: sha256 does not match the manifest`);
      const target = join(work, ...file.name.split("/"));
      mkdirSync(dirname(target), { recursive: true, mode: 0o700 });
      writeFileSync(target, data, { mode: 0o600 });
    }
    let previousHead: BackupManifest["ledgerHead"] = null;
    if (opts.previousManifest) {
      const raw = readFileSync(opts.previousManifest);
      const text = opts.previousManifest.endsWith(SEALED_SUFFIX)
        ? (() => {
            if (!identity) throw new Error("--previous is sealed: pass --identity too");
            return unseal(identity, raw, MANIFEST).toString("utf8");
          })()
        : raw.toString("utf8");
      const previous = JSON.parse(text) as BackupManifest;
      if (previous.format !== BACKUP_FORMAT) throw new Error("--previous is not a CasCet Cloud backup manifest");
      previousHead = previous.ledgerHead ?? null;
      if (previous.ledgerEntries > 0 && !previousHead) throw new Error("--previous has no ledgerHead (made by an older version)");
    }
    const check = checkDbFile(join(work, DB_FILE), previousHead);
    if (manifest.ledgerHead !== undefined && JSON.stringify(manifest.ledgerHead) !== JSON.stringify(check.head)) {
      throw new Error("the ledger head does not match the manifest");
    }
    if (check.entries !== manifest.ledgerEntries) {
      throw new Error(`ledger has ${check.entries} entries, the manifest says ${manifest.ledgerEntries}`);
    }
    return { manifest, integrity: check.integrity, ledgerEntries: check.entries };
  } finally {
    if (opts.out === undefined) rmSync(work, { recursive: true, force: true });
  }
}

// --- CLI entry ---

export const BACKUP_USAGE = `cascet-cloud backup --out=<empty dir> (--data-dir=<dir> | --config=<path>) [--recipient=<x25519 public key hex>]
cascet-cloud backup --restore-check --in=<dir> [--identity=<x25519 key file>] [--out=<empty dir>] [--previous=<older manifest.json[.sealed]>]
cascet-cloud backup --keygen --identity=<new file>     (on the owner's machine; prints the public key)
env: CASCET_CLOUD_BACKUP_RECIPIENT (same as --recipient), CASCET_CLOUD_CONFIG`;

function flags(argv: string[]): Map<string, string | undefined> {
  const map = new Map<string, string | undefined>();
  const known = new Set(["--out", "--in", "--data-dir", "--config", "--recipient", "--identity", "--restore-check", "--keygen", "--previous"]);
  for (const arg of argv) {
    const eq = arg.indexOf("=");
    const name = eq === -1 ? arg : arg.slice(0, eq);
    if (!known.has(name)) throw new Error(`unknown backup option ${name.slice(0, 40)}\n${BACKUP_USAGE}`);
    map.set(name, eq === -1 ? undefined : arg.slice(eq + 1));
  }
  return map;
}

export async function runBackup(argv: string[], env: NodeJS.ProcessEnv = process.env, print: (line: string) => void = console.log): Promise<void> {
  const f = flags(argv);
  const need = (name: string) => {
    const value = f.get(name);
    if (!value) throw new Error(`${name}=<value> is required\n${BACKUP_USAGE}`);
    return value;
  };
  if (f.has("--keygen")) {
    const publicHex = backupKeygen(need("--identity"));
    print(`wrote a new X25519 identity to ${need("--identity")} (0600). Keep it off the VPS.`);
    print(`recipient (public key, put this in the backup unit): ${publicHex}`);
    return;
  }
  if (f.has("--restore-check")) {
    const result = restoreCheck({ inDir: need("--in"), identityPath: f.get("--identity"), out: f.get("--out"), previousManifest: f.get("--previous") });
    print(
      `restore check ok: ${result.manifest.files.length} files, integrity ${result.integrity}, ledger ${result.ledgerEntries} entries (backup of ${result.manifest.createdAt})`,
    );
    return;
  }
  const dataDir = f.get("--data-dir") ?? (() => {
    const path = f.get("--config") ?? env.CASCET_CLOUD_CONFIG;
    if (!path) throw new Error(`pass --data-dir=<dir> or --config=<path>\n${BACKUP_USAGE}`);
    return loadConfig(path, env).dataDir;
  })();
  const recipientHex = f.get("--recipient") ?? env.CASCET_CLOUD_BACKUP_RECIPIENT;
  const result = await createBackup({ dataDir, out: need("--out"), recipientHex: recipientHex || undefined });
  print(
    `backup ok: ${result.manifest.files.length} files, ledger ${result.manifest.ledgerEntries} entries, ${result.manifest.sealedTo ? "sealed" : "NOT SEALED (no --recipient)"} in ${result.out}`,
  );
}

import { randomBytes } from "node:crypto";
import { closeSync, fstatSync, openSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import type { EnvSource } from "@cascet/core";

/**
 * The key-encryption key for hosted-gateway secrets (design §7.5): 32 random
 * bytes in a file outside the database, normally a systemd credential.
 */

export const KEK_BYTES = 32;

export function kekFilePath(env: EnvSource): string | undefined {
  if (env.CASCET_CLOUD_KEK_FILE) return env.CASCET_CLOUD_KEK_FILE;
  if (env.CREDENTIALS_DIRECTORY) return join(env.CREDENTIALS_DIRECTORY, "kek");
  return undefined;
}

/**
 * Load the KEK; refuses a missing file, a wrong size, or a file group or others can read.
 * The file is opened once: its mode, size and bytes all come from that one open file,
 * so a file swapped in at the path between the check and the read is never used.
 */
export function loadKek(env: EnvSource): Buffer {
  const path = kekFilePath(env);
  if (!path) throw new Error("no KEK: set CASCET_CLOUD_KEK_FILE (or run under systemd with LoadCredentialEncrypted=kek:...)");
  const fd = openSync(path, "r");
  try {
    const stat = fstatSync(fd);
    if (!stat.isFile()) throw new Error(`the KEK file ${path} is not a regular file`);
    if (process.platform !== "win32" && (stat.mode & 0o077) !== 0) {
      throw new Error(`the KEK file ${path} is readable by group or others: chmod 600 it`);
    }
    if (stat.size !== KEK_BYTES) throw new Error(`the KEK file ${path} must hold exactly ${KEK_BYTES} bytes`);
    const kek = readFileSync(fd);
    if (kek.length !== KEK_BYTES) throw new Error(`the KEK file ${path} must hold exactly ${KEK_BYTES} bytes`);
    return kek;
  } finally {
    closeSync(fd);
  }
}

/** Write a new KEK file (mode 0600). Never overwrites an existing file. */
export function kekInit(path: string): void {
  try {
    writeFileSync(path, randomBytes(KEK_BYTES), { mode: 0o600, flag: "wx" });
  } catch (err) {
    if ((err as NodeJS.ErrnoException).code === "EEXIST") throw new Error(`${path} already exists; refusing to overwrite a KEK`);
    throw err;
  }
}

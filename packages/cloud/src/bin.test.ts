import assert from "node:assert/strict";
import { spawn, spawnSync } from "node:child_process";
import { closeSync, fstatSync, mkdirSync, mkdtempSync, openSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { after, describe, it } from "node:test";
import { fileURLToPath } from "node:url";
import { loadKek } from "./kek.js";
import { testCloudConfigInput } from "./testing.js";

const here = dirname(fileURLToPath(import.meta.url));
const BIN = join(here, "bin.ts");
const dir = mkdtempSync(join(tmpdir(), "cascet-cloud-bin-test-"));
after(() => rmSync(dir, { recursive: true, force: true }));

function tsx(args: string[], env: NodeJS.ProcessEnv = {}) {
  return spawnSync(process.execPath, ["--import", "tsx", BIN, ...args], { encoding: "utf8", env: { ...process.env, ...env }, timeout: 60_000 });
}

/** A file's permission bits and bytes, both from one open file. */
function readWithMode(path: string): { mode: number; bytes: Buffer } {
  const fd = openSync(path, "r");
  try {
    return { mode: fstatSync(fd).mode & 0o777, bytes: readFileSync(fd) };
  } finally {
    closeSync(fd);
  }
}

describe("cascet-cloud bin", () => {
  it("kek-init writes a 0600 KEK and refuses to overwrite it", () => {
    const path = join(dir, "kek");
    const first = tsx(["kek-init", path]);
    assert.equal(first.status, 0, first.stderr);
    const written = readWithMode(path);
    assert.equal(written.mode, 0o600);
    assert.equal(written.bytes.length, 32);
    assert.deepEqual(loadKek({ CASCET_CLOUD_KEK_FILE: path }), written.bytes);
    const second = tsx(["kek-init", path]);
    assert.notEqual(second.status, 0);
    assert.match(second.stderr, /refusing to overwrite/);
    assert.deepEqual(readWithMode(path), written);
  });

  it("serve starts with the stubs and /health answers ok; ledger-verify passes", async () => {
    const configPath = join(dir, "cloud.json");
    const dataDir = join(dir, "data");
    writeFileSync(configPath, JSON.stringify(testCloudConfigInput(dataDir)));
    const child = spawn(process.execPath, ["--import", "tsx", BIN, "serve", `--config=${configPath}`], { stdio: ["ignore", "pipe", "pipe"] });
    try {
      const url = await new Promise<string>((resolve, reject) => {
        let out = "";
        const timer = setTimeout(() => reject(new Error(`no listening line: ${out}`)), 30_000);
        child.stdout.on("data", chunk => {
          out += String(chunk);
          const match = /listening on (http:\/\/\S+)/.exec(out);
          if (match?.[1]) {
            clearTimeout(timer);
            resolve(match[1]);
          }
        });
        child.on("exit", code => reject(new Error(`exited ${code}: ${out}`)));
      });
      const health = (await (await fetch(`${url}/health`)).json()) as { ok: boolean };
      assert.equal(health.ok, true);
    } finally {
      const exited = new Promise(resolve => child.once("exit", resolve));
      child.kill("SIGTERM");
      await exited;
    }
    assert.ok(readdirSync(dataDir).includes("cloud.db"));
    const verify = tsx(["ledger-verify", `--config=${configPath}`]);
    assert.equal(verify.status, 0, verify.stderr);
    assert.match(verify.stdout, /ledger ok: 0 entries/);
  });

  it("refuses a group-readable KEK", () => {
    const path = join(dir, "kek-open");
    writeFileSync(path, Buffer.alloc(32), { mode: 0o644 });
    assert.throws(() => loadKek({ CASCET_CLOUD_KEK_FILE: path }), /group or others/);
  });

  it("refuses a KEK of the wrong size, a directory and a missing file", () => {
    const short = join(dir, "kek-short");
    writeFileSync(short, Buffer.alloc(31), { mode: 0o600 });
    assert.throws(() => loadKek({ CASCET_CLOUD_KEK_FILE: short }), /exactly 32 bytes/);
    const folder = join(dir, "kek-dir");
    mkdirSync(folder, { mode: 0o700 });
    assert.throws(() => loadKek({ CASCET_CLOUD_KEK_FILE: folder }), /not a regular file|EISDIR/);
    assert.throws(() => loadKek({ CASCET_CLOUD_KEK_FILE: join(dir, "kek-missing") }), /ENOENT/);
  });
});

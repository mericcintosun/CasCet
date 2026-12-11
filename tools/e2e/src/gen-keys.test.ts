import assert from "node:assert/strict";
import { closeSync, fstatSync, mkdirSync, mkdtempSync, openSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { after, describe, test } from "node:test";
import casperSdk from "casper-js-sdk";
import { DEMO_KEY_NAMES, generateDemoKeys } from "./gen-keys.js";

const { PrivateKey, KeyAlgorithm } = casperSdk;

/** Mode bits and contents of a file, read through one open file so both describe the same file. */
function readWithMode(path: string): { mode: number; text: string } {
  const fd = openSync(path, "r");
  try {
    return { mode: fstatSync(fd).mode & 0o777, text: readFileSync(fd, "utf8") };
  } finally {
    closeSync(fd);
  }
}

describe("gen-keys (throwaway demo keys)", () => {
  const base = mkdtempSync(join(tmpdir(), "cascet-gen-keys-"));
  after(() => rmSync(base, { recursive: true, force: true }));

  test("creates one ed25519 key per demo role: secret key file mode 600, public key hex next to it", () => {
    const dir = join(base, "fresh");
    const results = generateDemoKeys(dir);
    assert.deepEqual(results.map(r => r.name), [...DEMO_KEY_NAMES]);
    const publicKeys = new Set<string>();
    for (const { name, publicKeyHex } of results) {
      assert.ok(publicKeyHex, `${name} is a new key`);
      const pem = readWithMode(join(dir, `${name}.pem`));
      assert.equal(pem.mode, 0o600);
      assert.equal(PrivateKey.fromPem(pem.text, KeyAlgorithm.ED25519).publicKey.toHex(), publicKeyHex);
      assert.equal(readFileSync(join(dir, `${name}.pub`), "utf8"), publicKeyHex);
      publicKeys.add(publicKeyHex);
    }
    assert.equal(publicKeys.size, DEMO_KEY_NAMES.length, "every role gets its own key");
  });

  test("never overwrites an existing secret key file, and leaves its public key file alone", () => {
    const dir = join(base, "existing");
    mkdirSync(dir, { recursive: true });
    writeFileSync(join(dir, "agent.pem"), "existing secret key, keep me", { mode: 0o600 });
    writeFileSync(join(dir, "agent.pub"), "existing public key, keep me");

    const results = generateDemoKeys(dir);
    assert.deepEqual(results[0], { name: "agent" }, "the existing key is reported as kept");
    assert.equal(readFileSync(join(dir, "agent.pem"), "utf8"), "existing secret key, keep me");
    assert.equal(readFileSync(join(dir, "agent.pub"), "utf8"), "existing public key, keep me");
    assert.ok(results.slice(1).every(r => r.publicKeyHex), "the missing keys are still created");

    // A second run finds every key in place and changes nothing.
    const before = DEMO_KEY_NAMES.map(name => readFileSync(join(dir, `${name}.pem`), "utf8"));
    assert.deepEqual(generateDemoKeys(dir), DEMO_KEY_NAMES.map(name => ({ name })));
    assert.deepEqual(DEMO_KEY_NAMES.map(name => readFileSync(join(dir, `${name}.pem`), "utf8")), before);
  });

  test("replaces a leftover public key file that has no secret key, so the pair matches", () => {
    const dir = join(base, "leftover-pub");
    mkdirSync(dir, { recursive: true });
    writeFileSync(join(dir, "analyst.pub"), "stale public key");

    const [result] = generateDemoKeys(dir, ["analyst"]);
    assert.ok(result?.publicKeyHex);
    assert.equal(readFileSync(join(dir, "analyst.pub"), "utf8"), result.publicKeyHex);
  });
});

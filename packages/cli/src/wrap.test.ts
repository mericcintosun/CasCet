import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { chmodSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { after, before, describe, it } from "node:test";
import { fileURLToPath } from "node:url";

const CLI = fileURLToPath(new URL("./cli.ts", import.meta.url));
const SECRET = "literal-secret-5d1f";

/** Run `cascet <args>` in a child process (through tsx) with only PATH and HOME plus `env`. */
function run(args: string[], env: Record<string, string> = {}) {
  const result = spawnSync(process.execPath, ["--import", "tsx", CLI, ...args], {
    encoding: "utf8",
    env: { PATH: process.env.PATH ?? "", HOME: process.env.HOME ?? "", ...env },
    timeout: 60_000,
  });
  return { status: result.status, stdout: result.stdout, stderr: result.stderr };
}

describe("cascet --help: wrap", () => {
  it("names the receipts token and the ${NAME} references wrap reads from the environment", () => {
    const help = run(["--help"]);
    assert.equal(help.status, 0);
    assert.match(help.stdout, /wrap env vars:\n {2}CASCET_RECEIPTS_TOKEN +bearer token of GET \/receipts when the config sets receipts\.expose to "token"/);
    assert.match(help.stdout, /any variable the config refers to as \$\{NAME\}/);
  });
});

describe("cascet wrap: secrets", () => {
  let dir: string;
  before(() => {
    dir = mkdtempSync(join(tmpdir(), "cascet-wrap-test-"));
  });
  after(() => rmSync(dir, { recursive: true, force: true }));

  /** Write a config whose facilitator key is written out and whose upstream header refers to UPSTREAM_TOKEN. */
  function writeConfig(name: string, mode: number): string {
    const path = join(dir, name);
    writeFileSync(
      path,
      JSON.stringify({
        name: "wrap-secrets",
        upstream: { type: "http", url: "https://mcp.example/mcp", headers: { Authorization: "Bearer ${UPSTREAM_TOKEN}" } },
        payTo: `00${"11".repeat(32)}`,
        asset: { packageHash: "22".repeat(32), name: "Token", symbol: "TKN" },
        facilitator: { url: "http://127.0.0.1:9", apiKey: SECRET },
        pricing: { tools: { a: { price: "$0.01" } } },
        port: 0,
      }),
    );
    chmodSync(path, mode);
    return path;
  }

  it("warns about a secret written out in a readable file, and stops on an unset reference naming it", { skip: process.platform === "win32" }, () => {
    const path = writeConfig("readable.json", 0o644);
    const result = run(["wrap", path]);
    assert.equal(result.status, 1);
    assert.match(result.stderr, /\[cascet\] WARNING: .*readable\.json is readable by group or others \(mode 644\) and holds facilitator\.apiKey written out/);
    assert.match(
      result.stderr,
      /❌ environment variable UPSTREAM_TOKEN is not set or is empty: upstream\.headers\.Authorization refers to it, so set it in the gateway's environment/,
    );
    assert.ok(!result.stderr.includes(SECRET) && !result.stdout.includes(SECRET), "the secret never appears in the output");
  });

  it("does not warn when only the owner can read the file", { skip: process.platform === "win32" }, () => {
    const result = run(["wrap", writeConfig("private.json", 0o600)]);
    assert.equal(result.status, 1);
    assert.doesNotMatch(result.stderr, /readable by group or others/);
    assert.match(result.stderr, /environment variable UPSTREAM_TOKEN is not set/);
  });
});

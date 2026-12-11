import assert from "node:assert/strict";
import { spawn, spawnSync } from "node:child_process";
import { chmodSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import http from "node:http";
import type { AddressInfo } from "node:net";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { after, before, describe, it } from "node:test";
import { fileURLToPath } from "node:url";
import { REPEAT_SIGNAL_WINDOW_MS } from "@cascet/gateway";

const CLI = fileURLToPath(new URL("./cli.ts", import.meta.url));
// Absolute, so a child started in a temporary directory still finds the TypeScript loader.
const TSX = import.meta.resolve("tsx");
const WAIT_UPSTREAM = fileURLToPath(new URL("./testing/wait-upstream.mjs", import.meta.url));
const SECRET = "literal-secret-5d1f";
const WCSPR_TESTNET = "3d80df21ba4ee4d66a2a1f60c32570dd5685e4b279f6538162a5fd1314847c1e";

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

describe("cascet wrap: prices (PRODUCT-3, CHAIN-5)", () => {
  let dir: string;
  before(() => {
    dir = mkdtempSync(join(tmpdir(), "cascet-wrap-prices-"));
  });
  after(() => rmSync(dir, { recursive: true, force: true }));

  it("prints each tool's price in tokens and warns about a price below the settle gas, before it starts", () => {
    const path = join(dir, "prices.json");
    writeFileSync(
      path,
      JSON.stringify({
        name: "wrap-prices",
        // The start stops at this unset reference, after the price lines.
        upstream: { type: "http", url: "https://mcp.example/mcp", headers: { Authorization: "Bearer ${UPSTREAM_TOKEN}" } },
        payTo: `00${"11".repeat(32)}`,
        asset: { packageHash: WCSPR_TESTNET, name: "Wrapped CSPR", symbol: "WCSPR", tokensPerUsd: 585 },
        facilitator: { url: "http://127.0.0.1:9" },
        pricing: { tools: { echo: { price: "$0.001" }, "get-sum": { price: "$0.01" } } },
        port: 0,
      }),
    );
    chmodSync(path, 0o600);
    const result = run(["wrap", path]);
    assert.equal(result.status, 1);
    assert.ok(
      result.stdout.includes(
        "[cascet] tool prices, converted at each asset's tokensPerUsd (a fixed rate you keep by hand):\n" +
          "[cascet]   echo: $0.001 = 0.585 WCSPR (585000000 raw) at 585 tokens/USD\n" +
          "[cascet]   get-sum: $0.01 = 5.85 WCSPR (5850000000 raw) at 585 tokens/USD\n",
      ),
      result.stdout,
    );
    assert.ok(
      result.stderr.includes(
        '[cascet] WARNING: echo ($0.001) costs less than settling a payment in asset "wcspr" costs in gas: about 1.46 CSPR ($0.0025 at 585 WCSPR per USD)',
      ),
      result.stderr,
    );
    assert.doesNotMatch(result.stderr, /get-sum \(/, "$0.01 is 5.85 CSPR, more than the gas");
    assert.match(result.stderr, /environment variable UPSTREAM_TOKEN is not set/);
  });
});

/** A facilitator stand-in that only answers GET /supported, which is all a gateway asks at start-up. */
async function startSupportedOnly(network: string): Promise<{ url: string; close(): Promise<void> }> {
  const server = http.createServer((req, res) => {
    if (req.method === "GET" && req.url === "/supported") {
      res.writeHead(200, { "content-type": "application/json" });
      res.end(JSON.stringify({ kinds: [{ x402Version: 2, scheme: "exact", network }], extensions: [], signers: {} }));
      return;
    }
    res.writeHead(404).end();
  });
  await new Promise<void>(resolve => server.listen(0, "127.0.0.1", () => resolve()));
  const { port } = server.address() as AddressInfo;
  return {
    url: `http://127.0.0.1:${port}`,
    close: () =>
      new Promise<void>(resolve => {
        server.closeAllConnections();
        server.close(() => resolve());
      }),
  };
}

/** `cascet wrap <config>` running in a child process in `cwd`, with its output so far. */
function startWrap(configPath: string, cwd: string) {
  const child = spawn(process.execPath, ["--import", TSX, CLI, "wrap", configPath], {
    cwd,
    env: { PATH: process.env.PATH ?? "", HOME: process.env.HOME ?? "" },
    stdio: ["ignore", "pipe", "pipe"],
  });
  let stdout = "";
  let stderr = "";
  child.stdout.setEncoding("utf8").on("data", (chunk: string) => (stdout += chunk));
  child.stderr.setEncoding("utf8").on("data", (chunk: string) => (stderr += chunk));
  const exit = new Promise<{ code: number | null; signal: NodeJS.Signals | null }>(resolve =>
    child.once("exit", (code, signal) => resolve({ code, signal })),
  );
  const running = () => child.exitCode === null && child.signalCode === null;
  const until = async (check: () => boolean, what: string, timeoutMs = 30_000): Promise<void> => {
    const deadline = Date.now() + timeoutMs;
    while (!check()) {
      if (!running()) throw new Error(`cascet wrap exited before ${what}:\n${stdout}\n${stderr}`);
      if (Date.now() > deadline) throw new Error(`timed out waiting for ${what}:\n${stdout}\n${stderr}`);
      await new Promise(resolve => setTimeout(resolve, 25));
    }
  };
  const LISTENING = /listening on (http:\/\/127\.0\.0\.1:\d+)\/mcp/;
  return {
    child,
    stdout: () => stdout,
    stderr: () => stderr,
    until,
    /** The gateway's base URL, once it listens and has logged its whole start-up block. */
    listening: async (): Promise<string> => {
      await until(() => LISTENING.test(stdout) && stdout.includes("    GET /receipts: "), "the gateway to start");
      // wrap attaches its signal handlers right after the last start-up line: give it a moment.
      await new Promise(resolve => setTimeout(resolve, 100));
      return LISTENING.exec(stdout)?.[1] ?? "";
    },
    exited: (timeoutMs: number) =>
      Promise.race([
        exit,
        new Promise<never>((_, reject) => {
          setTimeout(() => reject(new Error(`cascet wrap did not exit within ${timeoutMs} ms:\n${stdout}\n${stderr}`)), timeoutMs).unref();
        }),
      ]),
    /** Kill it if it still runs (a failed test). */
    kill: () => {
      if (running()) child.kill("SIGKILL");
    },
  };
}

describe("cascet wrap: stopping (ENG-5)", { skip: process.platform === "win32" }, () => {
  let dir: string;
  let facilitator: { url: string; close(): Promise<void> };
  before(async () => {
    dir = mkdtempSync(join(tmpdir(), "cascet-wrap-stop-"));
    facilitator = await startSupportedOnly("casper:casper-test");
  });
  after(async () => {
    await facilitator.close();
    rmSync(dir, { recursive: true, force: true });
  });

  /** A free-only gateway in front of the wait upstream. */
  function writeConfig(name: string): string {
    const path = join(dir, `${name}.json`);
    writeFileSync(
      path,
      JSON.stringify({
        name,
        upstream: { type: "stdio", command: process.execPath, args: [WAIT_UPSTREAM] },
        payTo: `00${"11".repeat(32)}`,
        asset: { packageHash: "22".repeat(32), name: "Token", symbol: "TKN", tokensPerUsd: 50 },
        facilitator: { url: facilitator.url },
        pricing: { tools: {}, freeTools: ["wait"] },
        port: 0,
      }),
    );
    chmodSync(path, 0o600);
    return path;
  }

  /** Call the wait tool, which never answers: a call in flight until the gateway stops. */
  function callWait(base: string): Promise<unknown> {
    return fetch(`${base}/mcp`, {
      method: "POST",
      headers: { "content-type": "application/json", accept: "application/json, text/event-stream" },
      body: JSON.stringify({ jsonrpc: "2.0", id: 1, method: "tools/call", params: { name: "wait", arguments: {} } }),
    }).catch(() => undefined);
  }

  const DRAIN_STARTED = /\[gateway\] SIGTERM: letting calls in flight finish \(at most \d+ s\), then exiting; send SIGINT or SIGTERM again, at least 2 s later, to exit now/;
  const sleep = (ms: number) => new Promise(resolve => setTimeout(resolve, ms));

  it("logs the drain bound, drains on the first signal and exits at once on a second one after the repeat window", async () => {
    const wrap = startWrap(writeConfig("stop-twice"), dir);
    try {
      const base = await wrap.listening();
      assert.match(wrap.stdout(), /on shutdown, calls in flight get up to \d+ s to finish: give the process supervisor a stop timeout at least that long/);
      const call = callWait(base);
      await wrap.until(() => wrap.stderr().includes("wait-upstream: call started"), "the call to reach the upstream");
      wrap.child.kill("SIGTERM");
      await wrap.until(() => DRAIN_STARTED.test(wrap.stdout()), "the drain to start");
      await sleep(REPEAT_SIGNAL_WINDOW_MS + 200);
      wrap.child.kill("SIGTERM");
      assert.deepEqual(await wrap.exited(10_000), { code: 1, signal: null });
      assert.match(wrap.stderr(), /\[gateway\] SIGTERM while stopping: exiting now, without waiting for calls in flight/);
      await call;
    } finally {
      wrap.kill();
    }
  });

  it("takes one signal delivered twice at once (as under npx) as one stop, and keeps draining the call in flight", async () => {
    const wrap = startWrap(writeConfig("stop-duplicate"), dir);
    try {
      const base = await wrap.listening();
      const call = callWait(base);
      await wrap.until(() => wrap.stderr().includes("wait-upstream: call started"), "the call to reach the upstream");
      // npm exec forwards the signal its process group already delivered: the gateway gets it twice.
      wrap.child.kill("SIGTERM");
      wrap.child.kill("SIGTERM");
      await wrap.until(() => DRAIN_STARTED.test(wrap.stdout()), "the drain to start");
      await sleep(500);
      assert.equal(wrap.child.exitCode, null, "still draining the call in flight");
      assert.doesNotMatch(wrap.stderr(), /while stopping/);
      assert.equal(wrap.stdout().match(/letting calls in flight finish/g)?.length, 1, "one stop");
      await sleep(REPEAT_SIGNAL_WINDOW_MS);
      wrap.child.kill("SIGTERM");
      assert.deepEqual(await wrap.exited(10_000), { code: 1, signal: null }, "a later signal still exits at once");
      await call;
    } finally {
      wrap.kill();
    }
  });

  it("exits 0 on one signal when no call is in flight", async () => {
    const wrap = startWrap(writeConfig("stop-once"), dir);
    try {
      await wrap.listening();
      wrap.child.kill("SIGINT");
      assert.deepEqual(await wrap.exited(10_000), { code: 0, signal: null });
      assert.match(wrap.stdout(), /\[gateway\] SIGINT: letting calls in flight finish/);
    } finally {
      wrap.kill();
    }
  });
});

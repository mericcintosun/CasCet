import assert from "node:assert/strict";
import { mkdtempSync, rmSync } from "node:fs";
import http from "node:http";
import type { AddressInfo } from "node:net";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { after, before, describe, it, mock } from "node:test";
import { startGateway, type GatewayOptions } from "./server.js";
import { ENV_UPSTREAM_FIXTURE } from "./testing/env.js";
import { startFakeFacilitator, type FakeFacilitator } from "./testing/fake-facilitator.js";
import { rpcCall, testConfig } from "./testing/harness.js";
import { startHttpUpstream, type HttpUpstream } from "./testing/http-upstream.js";
import { createUpstreamTransport } from "./upstream.js";

const UPSTREAM_SECRET = "upstream-secret-7f3a9c";
const FACILITATOR_SECRET = "facilitator-secret-1b2d4e";

/** Every line the gateway prints while `run` runs (console.log, warn and error). */
async function capturingLogs<T>(run: () => Promise<T>): Promise<{ value: T; lines: string[] }> {
  const lines: string[] = [];
  const record = (format: unknown, ...rest: unknown[]) => {
    lines.push(format === "%s" ? String(rest[0]) : [format, ...rest].map(String).join(" "));
  };
  const spies = [mock.method(console, "log", record), mock.method(console, "warn", record), mock.method(console, "error", record)];
  try {
    return { value: await run(), lines };
  } finally {
    for (const spy of spies) spy.mock.restore();
  }
}

describe("upstream.headers and ${NAME} references", () => {
  let upstream: HttpUpstream;
  let facilitator: FakeFacilitator;
  let dir: string;

  before(async () => {
    upstream = await startHttpUpstream();
    facilitator = await startFakeFacilitator();
    dir = mkdtempSync(join(tmpdir(), "cascet-headers-test-"));
  });
  after(async () => {
    await upstream.close();
    await facilitator.close();
    rmSync(dir, { recursive: true, force: true });
  });

  const httpConfig = (headers: Record<string, string>, apiKey = "${FACILITATOR_KEY}") =>
    testConfig({
      facilitator: { url: facilitator.url, apiKey },
      upstream: { type: "http", url: upstream.url, headers },
      pricing: { tools: {}, freeTools: ["whoami"] },
    });
  const options = (env: GatewayOptions["env"]): GatewayOptions => ({ receiptsPath: join(dir, "receipts.jsonl"), preemptionChecker: null, env });

  it("sends the headers, resolved from the environment, with every request to the http upstream, and never logs them", async () => {
    const cfg = httpConfig({ Authorization: "Bearer ${UPSTREAM_TOKEN}", "X-Client": "cascet-test", "X-Literal": "$${NOT_A_REF}" });
    upstream.requests.length = 0;
    facilitator.calls.length = 0;
    const { lines } = await capturingLogs(async () => {
      const gateway = await startGateway(cfg, options({ UPSTREAM_TOKEN: UPSTREAM_SECRET, FACILITATOR_KEY: FACILITATOR_SECRET }));
      try {
        const res = await rpcCall(gateway.url, "tools/call", { name: "whoami", arguments: {} });
        assert.equal(res.body.result?.content?.[0]?.text, "ok");
      } finally {
        await gateway.close();
      }
    });
    assert.ok(upstream.requests.length >= 2, "initialize, tools/list and the call reached the upstream");
    for (const request of upstream.requests) {
      assert.equal(request.headers.authorization, `Bearer ${UPSTREAM_SECRET}`, `${request.method} ${request.url}`);
      assert.equal(request.headers["x-client"], "cascet-test");
      assert.equal(request.headers["x-literal"], "${NOT_A_REF}");
    }
    // The facilitator's key came from the environment too.
    assert.ok(facilitator.calls.length > 0);
    for (const call of facilitator.calls) assert.equal(call.authorization, FACILITATOR_SECRET);
    // The parsed config keeps the references; no line the gateway printed holds a resolved value.
    assert.equal(cfg.upstream.type === "http" && cfg.upstream.headers?.["Authorization"], "Bearer ${UPSTREAM_TOKEN}");
    assert.ok(lines.some(line => line.includes("listening on")), "the start-up lines were captured");
    for (const line of lines) {
      assert.ok(!line.includes(UPSTREAM_SECRET) && !line.includes(FACILITATOR_SECRET), `a line shows a secret: ${line}`);
    }
  });

  it("refuses to start when a referenced variable is unset, naming it and the field, before anything is contacted", async () => {
    upstream.requests.length = 0;
    facilitator.calls.length = 0;
    await assert.rejects(
      startGateway(httpConfig({ Authorization: "Bearer ${UPSTREAM_TOKEN}" }), options({ FACILITATOR_KEY: FACILITATOR_SECRET })),
      (err: Error) => {
        assert.equal(err.name, "EnvReferenceError");
        assert.equal(
          err.message,
          "environment variable UPSTREAM_TOKEN is not set or is empty: upstream.headers.Authorization refers to it, so set it in the gateway's environment",
        );
        return true;
      },
    );
    await assert.rejects(
      startGateway(httpConfig({}), options({ UPSTREAM_TOKEN: UPSTREAM_SECRET, FACILITATOR_KEY: "" })),
      /environment variable FACILITATOR_KEY is not set or is empty: facilitator\.apiKey refers to it/,
    );
    assert.equal(upstream.requests.length, 0);
    assert.equal(facilitator.calls.length, 0);
  });

  it("resolves upstream.env references of a stdio upstream from the gateway's environment, and only those", async () => {
    const cfg = testConfig({
      facilitator: { url: facilitator.url },
      upstream: { type: "stdio", command: process.execPath, args: [ENV_UPSTREAM_FIXTURE], env: { ALLOWED_VAR: "${GATEWAY_ONLY_VAR}" } },
      pricing: { tools: {}, freeTools: ["env"] },
    });
    const gateway = await startGateway(cfg, options({ GATEWAY_ONLY_VAR: "from the gateway", OTHER_SECRET: UPSTREAM_SECRET }));
    try {
      const res = await rpcCall(gateway.url, "tools/call", { name: "env", arguments: {} });
      const env = JSON.parse(res.body.result?.content?.[0]?.text ?? "{}") as { names: string[]; allowed: string | null };
      assert.equal(env.allowed, "from the gateway");
      assert.ok(!env.names.includes("GATEWAY_ONLY_VAR") && !env.names.includes("OTHER_SECRET"));
    } finally {
      await gateway.close();
    }
  });

  it("never sends headers over plain http to another host, even from a config built by hand", () => {
    const remote = { type: "http" as const, url: "http://mcp.example/mcp", headers: { Authorization: "Bearer x" } };
    assert.throws(() => createUpstreamTransport(remote), /upstream\.headers are only sent over https or to this machine/);
    assert.doesNotThrow(() => createUpstreamTransport({ ...remote, url: "https://mcp.example/mcp" }));
    assert.doesNotThrow(() => createUpstreamTransport({ ...remote, url: "http://127.0.0.1:1/mcp" }));
    assert.doesNotThrow(() => createUpstreamTransport({ type: "http", url: "http://mcp.example/mcp" }));
  });

  it("follows no redirect to another origin, so the headers never leave the configured upstream", async () => {
    // Another port of this machine is another origin: an upstream that redirects there must not get the headers sent on.
    const elsewhere = await startHttpUpstream();
    const redirected: Array<string | undefined> = [];
    const redirector = http.createServer((req, res) => {
      redirected.push(req.headers.authorization);
      res.writeHead(307, { location: elsewhere.url }).end();
    });
    await new Promise<void>(resolve => redirector.listen(0, "127.0.0.1", resolve));
    const { port } = redirector.address() as AddressInfo;
    try {
      const cfg = testConfig({
        facilitator: { url: facilitator.url },
        upstream: { type: "http", url: `http://127.0.0.1:${port}/mcp`, headers: { Authorization: "Bearer ${UPSTREAM_TOKEN}" } },
        pricing: { tools: {}, freeTools: ["whoami"] },
      });
      await assert.rejects(startGateway(cfg, options({ UPSTREAM_TOKEN: UPSTREAM_SECRET })));
      assert.ok(redirected.length > 0, "the configured upstream was asked");
      assert.ok(redirected.every(value => value === `Bearer ${UPSTREAM_SECRET}`));
      assert.equal(elsewhere.requests.length, 0, "the redirect target got no request, so no header");
    } finally {
      redirector.closeAllConnections();
      await new Promise<void>(resolve => redirector.close(() => resolve()));
      await elsewhere.close();
    }
  });
});

import assert from "node:assert/strict";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, it, mock } from "node:test";
import type { PaymentReceipt } from "@cascet/core";
import { startGateway, type AdmissionDecision } from "./server.js";
import { SETTLE_TX, startFakeFacilitator } from "./testing/fake-facilitator.js";
import { callPaid, challengeOf, PAYER, payFor, rpcCall, startHarness, testConfig } from "./testing/harness.js";
import { startHttpUpstream } from "./testing/http-upstream.js";

function quiet(): () => void {
  const spies = [mock.method(console, "log", () => {}), mock.method(console, "warn", () => {}), mock.method(console, "error", () => {})];
  return () => spies.forEach(spy => spy.mock.restore());
}

describe("gateway hooks", () => {
  it("onReceipt fires once with 'add' for a settled paid call, with payer and txHash", async () => {
    const seen: Array<{ receipt: PaymentReceipt; change: string }> = [];
    const h = await startHarness({ gateway: { onReceipt: (receipt, change) => seen.push({ receipt: { ...receipt }, change }) } });
    try {
      const { header } = await payFor(h, "paid_tool");
      const paid = await callPaid(h, "paid_tool", header);
      assert.equal(paid.status, 200);
      const adds = seen.filter(s => s.change === "add");
      assert.equal(adds.length, 1);
      assert.equal(adds[0]?.receipt.status, "settled");
      assert.equal(adds[0]?.receipt.payer, PAYER);
      assert.equal(adds[0]?.receipt.txHash, SETTLE_TX);
    } finally {
      await h.close();
    }
  });

  it("a throwing onReceipt does not break the paid call", async () => {
    const restore = quiet();
    const h = await startHarness({
      gateway: {
        onReceipt: () => {
          throw new Error("hook exploded");
        },
      },
    });
    try {
      const { header } = await payFor(h, "paid_tool");
      const paid = await callPaid(h, "paid_tool", header);
      assert.equal(paid.status, 200);
      assert.ok(paid.body.result);
    } finally {
      await h.close();
      restore();
    }
  });

  it("an admission refusal on a paid tool answers 503 / -32003 without PAYMENT-REQUIRED and without the facilitator", async () => {
    const calls: Array<{ tool: string; kind: string }> = [];
    const h = await startHarness({
      gateway: {
        admission: (ctx): AdmissionDecision => {
          calls.push(ctx);
          return ctx.kind === "paid"
            ? { ok: false, httpStatus: 503, message: "plan not active; nothing was charged", retryAfterS: 60, status: "paused" }
            : { ok: true };
        },
      },
    });
    try {
      const refused = await h.rpc("tools/call", { name: "paid_tool", arguments: {} });
      assert.equal(refused.status, 503);
      assert.equal(refused.body.error?.code, -32003);
      assert.deepEqual(refused.body.error?.data, { cascet: "admission", status: "paused" });
      assert.equal(refused.headers.get("payment-required"), null);
      assert.equal(refused.headers.get("retry-after"), "60");
      assert.equal(h.facilitator.count("verify"), 0);
      assert.equal(h.facilitator.count("settle"), 0);
      assert.ok(!h.events.includes("exec:paid_tool"));

      const free = await h.rpc("tools/call", { name: "free_tool", arguments: {} });
      assert.equal(free.status, 200);
      assert.ok(free.body.result);
      assert.deepEqual(calls, [
        { tool: "paid_tool", kind: "paid" },
        { tool: "free_tool", kind: "free" },
      ]);
    } finally {
      await h.close();
    }
  });

  it("an admission refusal on a free tool answers 429", async () => {
    const h = await startHarness({ gateway: { admission: () => ({ ok: false, httpStatus: 429, message: "slow down" }) } });
    try {
      const refused = await h.rpc("tools/call", { name: "free_tool", arguments: {} });
      assert.equal(refused.status, 429);
      assert.equal(refused.body.error?.code, -32003);
      assert.equal(refused.headers.get("payment-required"), null);
    } finally {
      await h.close();
    }
  });

  it("basePath shows in the 402 resource and in /.well-known/x402.json", async () => {
    const h = await startHarness({
      config: { publicUrl: "https://cloud.example.com" },
      gateway: { basePath: "/g/demo" },
    });
    try {
      const unpaid = await h.rpc("tools/call", { name: "paid_tool", arguments: {} });
      assert.equal(unpaid.status, 402);
      assert.equal(challengeOf(unpaid).resource.url, "https://cloud.example.com/g/demo/mcp");
      const discovery = (await (await fetch(`${h.base}/.well-known/x402.json`)).json()) as {
        items: Array<{ resource: string; metadata: { mcpEndpoint: string } }>;
      };
      assert.equal(discovery.items[0]?.resource, "https://cloud.example.com/g/demo/tools/paid_tool");
      assert.equal(discovery.items[0]?.metadata.mcpEndpoint, "https://cloud.example.com/g/demo/mcp");
    } finally {
      await h.close();
    }
  });

  it("an invalid basePath is refused at start", async () => {
    await assert.rejects(startHarness({ gateway: { basePath: "/G/Bad Path" } }), /basePath/);
  });

  it("upstreamFetch is used for an http upstream", async () => {
    const upstream = await startHttpUpstream();
    const facilitator = await startFakeFacilitator();
    const dir = mkdtempSync(join(tmpdir(), "cascet-hooks-test-"));
    let used = 0;
    const spy: typeof fetch = (input, init) => {
      used++;
      return fetch(input, init);
    };
    try {
      const cfg = testConfig({
        upstream: { type: "http", url: upstream.url },
        facilitator: { url: facilitator.url },
        pricing: { tools: { whoami: { price: "$0.01" } } },
      });
      const gateway = await startGateway(cfg, {
        receiptsPath: join(dir, "receipts.jsonl"),
        preemptionChecker: null,
        upstreamFetch: spy,
        env: {},
      });
      try {
        assert.ok(used > 0, "the upstream connection went through upstreamFetch");
        const list = await rpcCall(gateway.url, "tools/list");
        assert.deepEqual(
          list.body.result?.tools?.map(t => t.name),
          ["whoami"],
        );
      } finally {
        await gateway.close();
      }
    } finally {
      await facilitator.close();
      await upstream.close();
      rmSync(dir, { recursive: true, force: true });
    }
  });
});

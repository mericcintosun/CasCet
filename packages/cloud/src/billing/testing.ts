import { randomBytes } from "node:crypto";

/** Offline test helpers of the billing module: a fake x402 facilitator behind `facilitatorFetch`. */

export interface FakeFacilitatorCall {
  op: "supported" | "verify" | "settle";
  body?: { paymentPayload?: { payload?: { authorization?: Record<string, string> } } };
}

export interface FakeFacilitator {
  fetch: typeof fetch;
  calls: FakeFacilitatorCall[];
  count(op: FakeFacilitatorCall["op"]): number;
  /** The settle answer: "ok" (default), "fail" (a definite failure), or "unknown" (HTTP 500). */
  settleMode: "ok" | "fail" | "unknown";
  /** The tx hash of the last successful settle. */
  lastTx?: string;
}

export function fakeFacilitator(network = "casper:casper-test"): FakeFacilitator {
  const fake: FakeFacilitator = {
    calls: [],
    count: op => fake.calls.filter(c => c.op === op).length,
    settleMode: "ok",
    fetch: async (input, init) => {
      const request = new Request(input, init);
      const path = new URL(request.url).pathname;
      const text = request.method === "GET" ? "" : await request.text();
      const body = text ? (JSON.parse(text) as FakeFacilitatorCall["body"]) : undefined;
      const op = path.endsWith("/supported") ? "supported" : path.endsWith("/verify") ? "verify" : path.endsWith("/settle") ? "settle" : undefined;
      if (!op) return new Response("not found", { status: 404 });
      fake.calls.push({ op, body });
      const payer = body?.paymentPayload?.payload?.authorization?.from;
      if (op === "supported") return Response.json({ kinds: [{ x402Version: 2, scheme: "exact", network }], extensions: [], signers: {} });
      if (op === "verify") return Response.json({ isValid: true, payer });
      if (fake.settleMode === "unknown") return new Response("upstream exploded", { status: 500 });
      if (fake.settleMode === "fail") {
        return Response.json({ success: false, errorReason: "insufficient_funds", errorMessage: "balance too low", transaction: "", network, payer });
      }
      fake.lastTx = randomBytes(32).toString("hex");
      return Response.json({ success: true, transaction: fake.lastTx, network, payer });
    },
  };
  return fake;
}

/**
 * Answers the status tests share: a gateway's documents, a facilitator's GET /supported and a node's balance
 * replies, as lib/status/*.test.ts feed them to the readings and to a fake fetch. Imported by tests only.
 */
import { readFileSync } from "node:fs";
import type { Probe } from "./readings";

export const ORIGIN = "https://gateway.example";

/** The fee payer of CasCet's self-hosted facilitator: the initiator of the public test gateway's settles on chain. */
export const SELF_HOSTED_FEE_PAYER = "0126065e53ea62cb513c3d8712d0ced9a65424bbc5b277569f86dc76e3b34ab08c";
/** The hosted CSPR.cloud facilitator's signers, by account hash. */
export const TESTNET_FEE_PAYER = "81d557c9dcaadea97c34d79bf7b6af07aa9d760e5dd1aabf78a45fb39e072c3a";
export const MAINNET_FEE_PAYER = "d8af1dc245e14a56157c171c614eb099d8aa7ea69f485fe6d48719123c90b033";

/** GET https://x402-facilitator.cspr.cloud/supported, recorded 2026-12-11: one signer list for every Casper network. */
export const SUPPORTED_NOW: unknown = JSON.parse(readFileSync(new URL("../fixtures/hosted-facilitator.supported.json", import.meta.url), "utf8"));
/** The same endpoint's earlier format, recorded 2026-11-01 (tools/e2e/src/demo-matrix.test.ts): one fee payer per network. */
export const SUPPORTED_EARLIER = {
  kinds: [
    { x402Version: 2, scheme: "exact", network: "casper:casper", extra: { feePayer: MAINNET_FEE_PAYER } },
    { x402Version: 2, scheme: "exact", network: "casper:casper-test", extra: { feePayer: TESTNET_FEE_PAYER } },
  ],
  extensions: [],
  signers: { "casper:*": [MAINNET_FEE_PAYER, TESTNET_FEE_PAYER] },
};

/** A Casper 2.0 node's query_balance answer, as the repo's e2e tests record it. */
export const balanceReply = (motes: string) => ({ jsonrpc: "2.0", id: 1, result: { api_version: "2.0.0", balance: motes } });
/** A JSON-RPC error answer. The check reads any error as "no balance here", whatever its code and text. */
export const rpcError = { jsonrpc: "2.0", id: 1, error: { code: -32003, message: "Query failed" } };

export const answer = (status: number, body: unknown, headers: Record<string, string> = {}): Probe => ({
  ok: true,
  status,
  header: (name) => headers[name.toLowerCase()] ?? null,
  body: typeof body === "string" ? body : JSON.stringify(body),
  latencyMs: 12,
});

export const option = (symbol: unknown, network: unknown = "casper:casper-test") => ({
  scheme: "exact",
  network,
  amount: "1",
  extra: { symbol },
});

export const discoveryDoc = (items: unknown[]) => ({ x402Version: 2, items });
export const tool = (name: string, accepts: unknown[] = [option("WCSPR"), option("CX402")], origin = ORIGIN) => ({
  resource: `${origin}/tools/${name}`,
  accepts,
});

export const base64 = (value: unknown) => Buffer.from(JSON.stringify(value)).toString("base64");
export const paymentRequired = base64({ x402Version: 2, accepts: [option("WCSPR"), option("CX402")] });
export const initializeReply = {
  jsonrpc: "2.0",
  id: 1,
  result: { protocolVersion: "2025-06-18", serverInfo: { name: "defi (via CasCet)", version: "0.1.1" } },
};
export const healthy = { status: "ok", upstream: { state: "connected", tools: { priced: 3, free: 0 } } };

/**
 * A fake CasCet team panel for offline tests (no tests in this file): the
 * agent endpoints of design §5 over node:http, with real agent-signature
 * checks and real throwaway-key signatures on policies and grants.
 */
import http from "node:http";
import type { AddressInfo } from "node:net";
import { mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import casperSdk from "casper-js-sdk";
import {
  agentRequestText,
  AGENT_HEADERS,
  grantText,
  policySha256,
  sha256Hex,
  signCasperText,
  teamPolicyText,
  verifyCasperText,
  type GrantV1,
  type TeamPolicyV1,
} from "../cloud-protocol.js";

const { KeyAlgorithm, PrivateKey } = casperSdk;

export const TEAM = "t1";
export const NETWORK = "casper:casper-test";
export const SELLER = "00" + "a1".repeat(32);
export const OTHER_SELLER = "00" + "b2".repeat(32);
export const ASSET = "d4".repeat(32);
export const OTHER_ASSET = "e5".repeat(32);

export interface TestKey {
  pem: string;
  publicKey: string;
  pemPath: string;
}

export function testKey(): TestKey {
  const key = PrivateKey.generate(KeyAlgorithm.ED25519);
  const pem = key.toPem();
  const dir = mkdtempSync(join(tmpdir(), "cascet-team-key-"));
  const pemPath = join(dir, "agent.pem");
  writeFileSync(pemPath, pem, { mode: 0o600 });
  return { pem, publicKey: key.publicKey.toHex().toLowerCase(), pemPath };
}

export function makePolicy(origin: string, admin: TestKey, approver: TestKey, overrides: Partial<TeamPolicyV1> = {}): TeamPolicyV1 {
  const now = Date.now();
  return {
    type: "cascet.team-policy",
    v: 1,
    team: TEAM,
    origin,
    version: 1,
    issuedAt: new Date(now - 60_000).toISOString(),
    expiresAt: new Date(now + 7 * 86_400_000).toISOString(),
    statusMaxAgeSeconds: 300,
    maxStalenessSeconds: 1800,
    networks: [NETWORK],
    allowedPayTo: [SELLER],
    allowedAssets: [ASSET],
    maxPerCallRaw: { [ASSET]: "1000" },
    maxPerDayRaw: { [ASSET]: "2500" },
    admins: [admin.publicKey],
    approvers: [approver.publicKey],
    ...overrides,
  };
}

export function signPolicy(policy: TeamPolicyV1, signer: TestKey) {
  const text = teamPolicyText({ origin: policy.origin, team: policy.team, version: policy.version, expires: policy.expiresAt, policySha256: policySha256(policy) });
  return { policy, signature: signCasperText(signer.pem, "ed25519", text), signerKey: signer.publicKey };
}

interface Approval {
  id: string;
  key: string;
  request: Record<string, string>;
  agent: string;
  status: string;
  grant?: GrantV1;
  signature?: string;
  signerKey?: string;
}

export interface FakePanel {
  url: string;
  origin: string;
  /** Requests received (method + path). */
  requests: string[];
  served: { policy: unknown; signature: string; signerKey: string } | undefined;
  status: { state: string; frozen: boolean };
  /** Answer every request with this HTTP status (e.g. 503: down). */
  down: number | undefined;
  /** Refuse every grant claim (another bridge took the last use). */
  refuseClaims: boolean;
  approvals: Map<string, Approval>;
  claims: Map<string, { used: number; max: number }>;
  reports: Array<Record<string, unknown>>;
  joined: Array<{ agent: string; invite: string; label?: string }>;
  /** Grant an approval, signed by `signer`. */
  grant(approvalId: string, signer: TestKey, opts?: { uses?: number; maxAmountRaw?: string }): void;
  close(): Promise<void>;
}

export async function startFakePanel(): Promise<FakePanel> {
  let seq = 0;
  const panel: FakePanel = {
    url: "",
    origin: "",
    requests: [],
    served: undefined,
    status: { state: "active", frozen: false },
    down: undefined,
    refuseClaims: false,
    approvals: new Map(),
    claims: new Map(),
    reports: [],
    joined: [],
    grant(approvalId, signer, opts = {}) {
      const approval = panel.approvals.get(approvalId);
      if (!approval) throw new Error(`no approval ${approvalId}`);
      const grant: GrantV1 = {
        type: "cascet.grant",
        v: 1,
        origin: panel.origin,
        team: TEAM,
        grant: `G-${++seq}`,
        approval: approvalId,
        agent: approval.agent,
        gateway: approval.request.gateway!,
        tool: approval.request.tool!,
        payTo: approval.request.payTo!,
        asset: approval.request.asset!,
        network: approval.request.network!,
        maxAmountRaw: opts.maxAmountRaw ?? approval.request.amountRaw!,
        uses: opts.uses ?? 1,
        validUntil: new Date(Date.now() + 30 * 60_000).toISOString(),
      };
      approval.status = "granted";
      approval.grant = grant;
      approval.signature = signCasperText(signer.pem, "ed25519", grantText(grant));
      approval.signerKey = signer.publicKey;
      panel.claims.set(grant.grant, { used: 0, max: grant.uses });
    },
    close: () =>
      new Promise<void>(resolve => {
        server.closeAllConnections();
        server.close(() => resolve());
      }),
  };
  const server = http.createServer((req, res) => {
    const chunks: Buffer[] = [];
    req.on("data", chunk => chunks.push(chunk as Buffer));
    req.on("end", () => {
      const raw = Buffer.concat(chunks).toString("utf8");
      const path = req.url ?? "/";
      panel.requests.push(`${req.method} ${path}`);
      const send = (status: number, body: unknown) => res.writeHead(status, { "content-type": "application/json" }).end(JSON.stringify(body));
      if (panel.down !== undefined) return send(panel.down, { error: { code: "down", message: "panel down" } });
      const agent = String(req.headers[AGENT_HEADERS.agent] ?? "");
      const text = agentRequestText({
        origin: panel.origin,
        team: String(req.headers[AGENT_HEADERS.team] ?? ""),
        agent,
        method: req.method ?? "",
        path,
        bodySha256: sha256Hex(raw),
        time: String(req.headers[AGENT_HEADERS.time] ?? ""),
        nonce: String(req.headers[AGENT_HEADERS.nonce] ?? ""),
      });
      if (!agent || !verifyCasperText(agent, text, String(req.headers[AGENT_HEADERS.signature] ?? ""))) {
        return send(401, { error: { code: "agent_unauthorized", message: "bad agent signature" } });
      }
      const body = raw ? (JSON.parse(raw) as Record<string, unknown>) : {};
      const url = new URL(path, panel.url);
      if (req.method === "GET" && url.pathname === "/v1/agents/me/policy") {
        if (!panel.served) return send(404, { error: { code: "no_policy", message: "no policy" } });
        return send(200, { ...panel.served, status: { ...panel.status, policyVersion: 1, entitlement: "active", serverTime: new Date().toISOString() } });
      }
      if (req.method === "POST" && url.pathname === "/v1/agents/me/approvals") {
        const request = Object.fromEntries(
          ["gateway", "tool", "payTo", "asset", "network", "amountRaw"].map(k => [k, String(body[k] ?? "")]),
        );
        const key = JSON.stringify([agent, request]);
        for (const approval of panel.approvals.values()) {
          if (approval.key !== key) continue;
          const claim = approval.grant ? panel.claims.get(approval.grant.grant) : undefined;
          if (approval.status === "pending" || (approval.status === "granted" && claim && claim.used < claim.max)) {
            return send(200, { id: approval.id, status: approval.status, grant: approval.grant, signature: approval.signature, signerKey: approval.signerKey });
          }
        }
        const approval: Approval = { id: `A-${++seq}`, key, request, agent, status: "pending" };
        panel.approvals.set(approval.id, approval);
        return send(201, { id: approval.id, status: "pending" });
      }
      const claimMatch = /^\/v1\/agents\/me\/grants\/([^/]+)\/claim$/.exec(url.pathname);
      if (req.method === "POST" && claimMatch) {
        const claim = panel.claims.get(decodeURIComponent(claimMatch[1]!));
        if (!claim || claim.used >= claim.max || panel.refuseClaims) return send(409, { error: { code: "grant_used", message: "grant has no uses left" } });
        claim.used += 1;
        return send(200, { ok: true, usesLeft: claim.max - claim.used });
      }
      if (req.method === "POST" && url.pathname === "/v1/agents/me/reports") {
        const items = Array.isArray(body.items) ? (body.items as Array<Record<string, unknown>>) : [];
        for (const item of items) if (!panel.reports.some(r => r.nonce === item.nonce)) panel.reports.push(item);
        return send(200, { accepted: items.length });
      }
      if (req.method === "POST" && url.pathname === "/v1/agents/join") {
        if (body.invite !== "good-invite") return send(403, { error: { code: "bad_invite", message: "invite is invalid or used" } });
        panel.joined.push({ agent, invite: String(body.invite), ...(body.label ? { label: String(body.label) } : {}) });
        return send(200, { team: TEAM, agent, ok: true });
      }
      return send(404, { error: { code: "not_found", message: "no route" } });
    });
  });
  await new Promise<void>(resolve => server.listen(0, "127.0.0.1", resolve));
  const port = (server.address() as AddressInfo).port;
  panel.origin = `http://127.0.0.1:${port}`;
  panel.url = panel.origin;
  return panel;
}

import assert from "node:assert/strict";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { after, before, describe, it } from "node:test";
import { signAgentRequest } from "@cascet/client";
import { parseArgs } from "../args.js";
import { run } from "./team-admin.js";

/** The parts of @cascet/cloud's test helpers used here (imported by path: the CLI does not depend on the package). */
interface Key {
  algorithm: "ed25519" | "secp256k1";
  pemPath: string;
  pem: string;
  publicKey: string;
  accountHash: string;
}
interface Cloud {
  url: string;
  ctx: {
    ledger: {
      accountForKey(publicKey: string): string;
      grantPeriod(i: { accountId: string; product: string; source: "pilot" | "admin"; until: string; ref: string }): void;
    };
  };
  close(): Promise<void>;
}
interface CloudTesting {
  tempCloud(overrides?: Record<string, unknown>): Promise<Cloud>;
  throwawayKey(alg?: "ed25519" | "secp256k1"): Key;
  TEST_WCSPR: string;
}

const TESTING = "../../../cloud/src/testing.js";
const SELLER = `00${"cc".repeat(32)}`;

let testing: CloudTesting;
let cloud: Cloud;
let admin: Key;
let approver: Key;
let agent: Key;
const dir = mkdtempSync(join(tmpdir(), "cascet-cli-team-test-"));
const savedSessionFile = process.env.CASCET_CLOUD_SESSION_FILE;

before(async () => {
  testing = (await import(TESTING)) as CloudTesting;
  cloud = await testing.tempCloud({ teams: { enabled: true, maxAgentsPerTeam: 5, approvalTtlMinutes: 30 } });
  admin = testing.throwawayKey("ed25519");
  approver = testing.throwawayKey("secp256k1");
  agent = testing.throwawayKey("ed25519");
  cloud.ctx.ledger.grantPeriod({
    accountId: cloud.ctx.ledger.accountForKey(admin.publicKey),
    product: "team",
    source: "pilot",
    until: new Date(Date.now() + 30 * 86_400_000).toISOString(),
    ref: "cli-test",
  });
  process.env.CASCET_CLOUD_SESSION_FILE = join(dir, "session.json");
});
after(async () => {
  if (savedSessionFile === undefined) delete process.env.CASCET_CLOUD_SESSION_FILE;
  else process.env.CASCET_CLOUD_SESSION_FILE = savedSessionFile;
  await cloud.close();
  rmSync(dir, { recursive: true, force: true });
});

/** Run `cascet cloud team ...` in-process and return what it printed. */
async function team(key: Key, ...argv: string[]): Promise<string> {
  const args = parseArgs(["cloud", "team", ...argv, `--url=${cloud.url}`, `--key=${key.pemPath}`, `--algorithm=${key.algorithm}`]);
  const parsed = { ...args, command: "team", positionals: args.positionals.slice(1) };
  const out: string[] = [];
  const log = console.log;
  const write = process.stdout.write.bind(process.stdout);
  console.log = (...parts: unknown[]) => void out.push(parts.map(String).join(" "));
  process.stdout.write = ((chunk: string | Uint8Array) => (out.push(String(chunk)), true)) as typeof process.stdout.write;
  try {
    await run(parsed);
  } finally {
    console.log = log;
    process.stdout.write = write;
  }
  return out.join("\n");
}

async function agentCall(teamId: string, method: string, path: string, body?: unknown): Promise<Record<string, any>> {
  const payload = body === undefined ? "" : JSON.stringify(body);
  const headers = signAgentRequest({ pem: agent.pem, algorithm: agent.algorithm, origin: cloud.url, team: teamId, method, path, body: payload });
  const res = await fetch(`${cloud.url}${path}`, {
    method,
    headers: { ...headers, ...(body === undefined ? {} : { "content-type": "application/json" }) },
    body: body === undefined ? undefined : payload,
  });
  return (await res.json()) as Record<string, any>;
}

describe("cascet cloud team", () => {
  it("create, invite, publish, approve and report end to end", async () => {
    const created = await team(admin, "create", "CLI team");
    const teamId = /team (team_[0-9a-f]+) created/.exec(created)?.[1];
    assert.ok(teamId, created);
    assert.match(await team(admin, "member", "add", teamId, approver.publicKey, "approver"), /is now approver/);
    assert.match(await team(admin, "list"), new RegExp(teamId));

    const invited = await team(admin, "invite", teamId, "--label=bot");
    const code = /--invite=([A-Za-z0-9_-]+)/.exec(invited)?.[1];
    assert.ok(code);
    assert.equal((await agentCall(teamId, "POST", "/v1/agents/join", { team: teamId, invite: code })).state, "active");

    const file = join(dir, "policy.json");
    writeFileSync(
      file,
      JSON.stringify({
        expiresAt: new Date(Date.now() + 7 * 86_400_000).toISOString(),
        networks: ["casper:casper-test"],
        allowedPayTo: [SELLER],
        allowedAssets: [testing.TEST_WCSPR],
        maxPerCallRaw: { [testing.TEST_WCSPR]: "1000" },
        approvalAboveRaw: { [testing.TEST_WCSPR]: "10" },
        admins: [admin.publicKey],
        approvers: [approver.publicKey],
      }),
    );
    assert.match(await team(admin, "policy", "publish", teamId, file), /policy v1 published/);
    assert.match(await team(admin, "policy", "publish", teamId, file), /policy v2 published/);
    // A key not in admins is refused locally before signing.
    await assert.rejects(team(approver, "policy", "publish", teamId, file), /not listed in the policy's admins/);
    const fetched = await agentCall(teamId, "GET", `/v1/agents/me/policy?team=${teamId}`);
    assert.equal(fetched.policy.version, 2);

    const opened = await agentCall(teamId, "POST", "/v1/agents/me/approvals", {
      team: teamId,
      gateway: "https://gw.example.com/mcp",
      tool: "quote",
      payTo: SELLER,
      asset: testing.TEST_WCSPR,
      network: "casper:casper-test",
      amountRaw: "50",
    });
    assert.match(await team(approver, "approvals", teamId), new RegExp(opened.id));
    assert.match(await team(approver, "approve", teamId, opened.id, "--uses=2", "--minutes=10"), /granted/);
    const seen = await agentCall(teamId, "GET", `/v1/agents/me/approvals/${opened.id}?team=${teamId}`);
    assert.equal(seen.status, "granted");
    assert.equal(seen.grant.uses, 2);
    assert.equal(seen.signerKey, approver.publicKey);
    await assert.rejects(team(approver, "approve", teamId, opened.id), /not pending/);

    await agentCall(teamId, "POST", "/v1/agents/me/reports", {
      team: teamId,
      items: [{ nonce: "ab".repeat(32), payer: agent.accountHash, payTo: SELLER, asset: testing.TEST_WCSPR, network: "casper:casper-test", amountRaw: "50" }],
    });
    assert.match(await team(admin, "report", teamId), /total 50 of/);
    const csv = await team(admin, "report", teamId, "--csv");
    assert.match(csv.split("\r\n")[0]!, /^created_at,day,agent_key,/);
    assert.match(await team(admin, "freeze", teamId), /frozen/);
    assert.match(await team(admin, "revoke", teamId, agent.publicKey), /revoked/);
  });

  it("refuses unknown flags and commands", async () => {
    await assert.rejects(team(admin, "list", "--nope"), /unknown option/);
    await assert.rejects(team(admin, "explode"), /unknown team command/);
  });
});

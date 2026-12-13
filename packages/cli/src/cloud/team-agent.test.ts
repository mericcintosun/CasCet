import assert from "node:assert/strict";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { after, before, describe, it } from "node:test";
import { parseArgs } from "../args.js";
import { runTeam } from "./team-agent.js";

/** The parts of the client's fake team panel used here (imported by path: it is a test helper, not part of @cascet/client). */
interface TestKey {
  pem: string;
  publicKey: string;
  pemPath: string;
}
interface FakePanel {
  url: string;
  origin: string;
  served: unknown;
  joined: Array<{ agent: string; invite: string; label?: string }>;
  close(): Promise<void>;
}
interface FakePanelModule {
  TEAM: string;
  SELLER: string;
  ASSET: string;
  testKey(): TestKey;
  startFakePanel(): Promise<FakePanel>;
  makePolicy(origin: string, admin: TestKey, approver: TestKey): unknown;
  signPolicy(policy: unknown, signer: TestKey): unknown;
}

const FAKE_PANEL = "../../../client/src/team/fake-panel.test.js";

let kit: FakePanelModule;
let panel: FakePanel;
let admin: TestKey;
let agent: TestKey;
const dir = mkdtempSync(join(tmpdir(), "cascet-cli-team-"));

before(async () => {
  kit = (await import(FAKE_PANEL)) as FakePanelModule;
  panel = await kit.startFakePanel();
  admin = kit.testKey();
  agent = kit.testKey();
  panel.served = kit.signPolicy(kit.makePolicy(panel.origin, admin, kit.testKey()), admin);
});
after(async () => {
  await panel.close();
  rmSync(dir, { recursive: true, force: true });
});

async function run(argv: string[], env: Record<string, string> = {}): Promise<string[]> {
  const lines: string[] = [];
  await runTeam(parseArgs(argv), { env: { CASCET_KEY_PATH: agent.pemPath, ...env }, cwd: dir, home: dir, print: line => lines.push(line) });
  return lines;
}

describe("cascet team", () => {
  it("join enrolls the agent key with an agent-signed request and prints the account hash", async () => {
    const lines = await run(["team", "join", panel.url, `--team=${kit.TEAM}`, "--invite=good-invite", "--label=laptop"]);
    assert.equal(panel.joined.at(-1)?.agent, agent.publicKey);
    assert.equal(panel.joined.at(-1)?.label, "laptop");
    assert.match(lines.join("\n"), /account hash: 00[0-9a-f]{64}/);
  });

  it("join reports a refused invite and refuses bad input", async () => {
    await assert.rejects(run(["team", "join", panel.url, `--team=${kit.TEAM}`, "--invite=used"]), /join refused: 403 invite is invalid or used/);
    await assert.rejects(run(["team", "join", panel.url, "--invite=x"]), /missing <panel-url>, --team or --invite/);
    await assert.rejects(run(["team", "join", "http://example.com", "--team=t1", "--invite=x"]), /refusing insecure http/);
    await assert.rejects(run(["team", "nope"]), /unknown team command "nope"/);
  });

  it("status shows the policy, the status age and today's totals against the caps", async () => {
    const lines = await run(["team", "status"], {
      CASCET_TEAM_URL: panel.url,
      CASCET_TEAM_ID: kit.TEAM,
      CASCET_TEAM_KEYS: admin.publicKey,
      CASCET_TEAM_DIR: join(dir, "team"),
      CASCET_ALLOWED_PAYTO: kit.SELLER,
      CASCET_ALLOWED_ASSETS: kit.ASSET,
      CASCET_MAX_PER_CALL: "1000",
      CASCET_MAX_SESSION: "5000",
    });
    const text = lines.join("\n");
    assert.match(text, /policy version 1, expires /);
    assert.match(text, /status: active, fetched \d+ s ago/);
    assert.match(text, /payments: allowed/);
    assert.match(text, /today 0 \/ 2500, this month 0 raw units/);
    assert.match(text, /queued reports: 0/);
  });

  it("status refuses to run without team settings", async () => {
    await assert.rejects(run(["team", "status"]), /CASCET_TEAM_URL, CASCET_TEAM_ID and CASCET_TEAM_KEYS are required/);
  });
});

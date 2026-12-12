import { test } from "node:test";
import assert from "node:assert/strict";
import { connectWarnings } from "./warnings";
import { connectEnv, type ConnectSettings } from "./config";

const SELLER = `00${"ab".repeat(32)}`;
const ASSET = "cd".repeat(32);

const base: ConnectSettings = {
  gatewayUrl: "https://gw.example.com/mcp",
  network: "testnet",
  keyPath: "/home/me/keys/agent.pem",
  keyAlgorithm: "ed25519",
  allowedPayTo: [SELLER],
  allowedAssets: [ASSET],
  maxPerCallRaw: "50000000",
  maxSessionRaw: "5000000000",
  allowAnySeller: false,
  allowUnlimitedBudget: false,
  toolPinsPath: null,
  serverName: "My Gateway!",
};

test("empty safety fields warn and add NO opt-out unless the user explicitly chose it", () => {
  const open = { ...base, allowedPayTo: [], allowedAssets: [], maxPerCallRaw: null, maxSessionRaw: null };
  const env = new Map(connectEnv(open));
  assert.equal(env.has("CASCET_ALLOW_ANY_SELLER"), false);
  assert.equal(env.has("CASCET_ALLOW_UNLIMITED_BUDGET"), false);
  const fields = connectWarnings(open).map((w) => `${w.level}:${w.field}`);
  assert.deepEqual(fields, ["danger:sellers", "danger:assets", "danger:budget"]);
  assert.match(connectWarnings(open)[0]!.message, /refuses to start/);

  const optedOut = { ...open, allowAnySeller: true, allowUnlimitedBudget: true };
  const env2 = new Map(connectEnv(optedOut));
  assert.equal(env2.get("CASCET_ALLOW_ANY_SELLER"), "1");
  assert.equal(env2.get("CASCET_ALLOW_UNLIMITED_BUDGET"), "1");
  assert.match(connectWarnings(optedOut)[0]!.message, /CASCET_ALLOW_ANY_SELLER=1/);
});

test("other warnings: per-call above session, mainnet, local gateway, relative key and pin paths", () => {
  const w = connectWarnings(
    { ...base, maxPerCallRaw: "10", maxSessionRaw: "5", network: "mainnet", keyPath: "./agent.pem", toolPinsPath: "pins.json" },
    true,
  );
  assert.deepEqual(
    w.map((x) => `${x.level}:${x.field}`),
    ["warning:budget", "warning:network", "info:gateway", "info:key", "info:key"],
  );
  assert.deepEqual(connectWarnings({ ...base, keyPath: "C:\\keys\\agent.pem", toolPinsPath: "/home/me/pins.json" }), []);
  // The CLI expands ~/ in CASCET_TOOL_PINS itself (not in CASCET_KEY_PATH), so only the key path warns, for the JSON only.
  assert.deepEqual(
    connectWarnings({ ...base, keyPath: "~/agent.pem", toolPinsPath: "~/.cascet/pins.json" }).map((x) => [x.level, x.output, x.message]),
    [
      [
        "warning",
        "json",
        'Cursor, Claude Desktop and other MCP hosts do not expand ~, so the JSON needs the full path. Run echo "$HOME/agent.pem" in a terminal and paste what it prints into Key file.',
      ],
    ],
  );
});

test("the session cap is per token: several allowlisted tokens, or any token, multiply what one bridge can pay", () => {
  const OTHER = "ef".repeat(32);
  const two = connectWarnings({ ...base, allowedAssets: [ASSET, OTHER] });
  assert.deepEqual(
    two.map((w) => `${w.level}:${w.field}`),
    ["warning:budget"],
  );
  assert.match(two[0]!.message, /applies to each token on its own/);
  assert.match(two[0]!.message, /as 5000000000 raw units: with 2 tokens allowlisted, one running bridge can pay up to that in every one of them/);
  assert.match(two[0]!.message, /fewer decimals it is more whole tokens/);
  // Any token (explicit opt-out): the cap bounds no total at all.
  const any = connectWarnings({ ...base, allowedAssets: [], allowAnySeller: true });
  assert.ok(any.some((w) => w.field === "budget" && /bounds no total/.test(w.message)));
  // One token, or no session cap: nothing to add.
  assert.deepEqual(connectWarnings(base), []);
  assert.equal(
    connectWarnings({ ...base, allowedAssets: [ASSET, OTHER], maxSessionRaw: null, allowUnlimitedBudget: true }).some((w) => /each token/.test(w.message)),
    false,
  );
});

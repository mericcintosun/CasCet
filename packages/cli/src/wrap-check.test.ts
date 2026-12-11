import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { cascetConfigSchema, DEFAULT_SELF_HOSTED_FACILITATOR_URL, type CascetConfig } from "@cascet/core";
import { literalSecretWarnings } from "./wrap-check.js";

const SECRET = "literal-secret-0c9e";

function config(input: Record<string, unknown>): CascetConfig {
  return cascetConfigSchema.parse({
    name: "wrap-check",
    upstream: { type: "stdio", command: "node" },
    payTo: `00${"11".repeat(32)}`,
    asset: { packageHash: "22".repeat(32), name: "Token", symbol: "TKN" },
    pricing: { tools: { a: { price: "$0.01" } } },
    ...input,
  });
}

describe("literalSecretWarnings (PRODUCT-M3)", () => {
  const file = (mode: number) => ({ path: "/srv/cascet.config.json", mode: 0o100000 | mode });
  const literal = config({
    facilitator: { apiKey: SECRET },
    facilitators: { self: { url: DEFAULT_SELF_HOSTED_FACILITATOR_URL, apiKey: SECRET } },
    upstream: { type: "http", url: "https://mcp.example/mcp", headers: { Authorization: `Bearer ${SECRET}`, "X-Ref": "Bearer ${TOKEN}" } },
  });

  it("names every value written out where a secret goes, never the value, when group or others can read the file", () => {
    for (const mode of [0o644, 0o640, 0o604, 0o666]) {
      const warnings = literalSecretWarnings(literal, file(mode), "linux");
      assert.equal(warnings.length, 1, mode.toString(8));
      const [warning = ""] = warnings;
      assert.match(warning, new RegExp(`^WARNING: /srv/cascet\\.config\\.json is readable by group or others \\(mode ${mode.toString(8)}\\)`));
      assert.match(warning, /holds facilitator\.apiKey, facilitators\.self\.apiKey, upstream\.headers\.Authorization written out/);
      assert.doesNotMatch(warning, /X-Ref/, "a header that refers to the environment is fine");
      assert.match(warning, /"apiKey": "\$\{CSPR_CLOUD_TOKEN\}"/);
      assert.match(warning, /chmod 600 \/srv\/cascet\.config\.json/);
      assert.ok(!warning.includes(SECRET));
    }
  });

  it("stays quiet for a private file, for references only, without secrets, and on Windows", () => {
    assert.deepEqual(literalSecretWarnings(literal, file(0o600), "linux"), []);
    assert.deepEqual(literalSecretWarnings(literal, file(0o700), "darwin"), []);
    assert.deepEqual(literalSecretWarnings(literal, file(0o644), "win32"), []);
    const referenced = config({
      facilitator: { apiKey: "${CSPR_CLOUD_TOKEN}" },
      upstream: { type: "http", url: "https://mcp.example/mcp", headers: { Authorization: "Bearer ${ALLIUM_API_KEY}" } },
    });
    assert.deepEqual(literalSecretWarnings(referenced, file(0o644), "linux"), []);
    assert.deepEqual(literalSecretWarnings(config({}), file(0o644), "linux"), [], "no apiKey, no headers");
    // A stdio upstream's env may hold anything: only apiKeys and headers count.
    const stdio = config({ upstream: { type: "stdio", command: "node", env: { LOG_LEVEL: "debug" } } });
    assert.deepEqual(literalSecretWarnings(stdio, file(0o644), "linux"), []);
  });
});

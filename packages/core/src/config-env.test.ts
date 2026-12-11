import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  cascetConfigSchema,
  EnvReferenceError,
  envReferences,
  hasEnvReference,
  isLoopbackHostname,
  isValidEnvTemplate,
  resolveConfigEnv,
  resolveEnvTemplate,
  type CascetConfig,
} from "./config.js";
import { DEFAULT_SELF_HOSTED_FACILITATOR_URL } from "./constants.js";

const SECRET = "s3cret-value-never-logged";

const base = {
  name: "env",
  upstream: { type: "stdio", command: "node" },
  payTo: `00${"11".repeat(32)}`,
  asset: { packageHash: "22".repeat(32), name: "Token", symbol: "TKN" },
  pricing: { tools: { a: { price: "$0.01" } } },
};

const parse = (input: Record<string, unknown>) => cascetConfigSchema.safeParse({ ...base, ...input });
const config = (input: Record<string, unknown>): CascetConfig => cascetConfigSchema.parse({ ...base, ...input });

/** The issues of a failed parse as "path: message" lines. */
function issuesOf(input: Record<string, unknown>): string[] {
  const result = parse(input);
  assert.equal(result.success, false, "expected the config to be rejected");
  return (result.error?.issues ?? []).map(issue => `${issue.path.map(String).join(".")}: ${issue.message}`);
}

/** The message of the EnvReferenceError `run` throws. */
function envError(run: () => unknown): string {
  try {
    run();
  } catch (err) {
    assert.ok(err instanceof EnvReferenceError, `expected an EnvReferenceError, got ${String(err)}`);
    return err.message;
  }
  assert.fail("expected an EnvReferenceError");
}

describe("environment references: the ${NAME} grammar", () => {
  it("finds references anywhere in a value, and $${ writes a literal ${", () => {
    assert.deepEqual(envReferences("${A}"), ["A"]);
    assert.deepEqual(envReferences("Bearer ${API_KEY_2}"), ["API_KEY_2"]);
    assert.deepEqual(envReferences("${_A}-${B}-${_A}"), ["_A", "B"]);
    assert.deepEqual(envReferences("plain"), []);
    assert.deepEqual(envReferences("$${NOT_A_REF}"), []);
    assert.deepEqual(envReferences("$A and $ and {B}"), []);
    assert.equal(hasEnvReference("x${Y}"), true);
    assert.equal(hasEnvReference("x$${Y}"), false);
    assert.equal(resolveEnvTemplate("$${A}", "f", {}), "${A}");
    assert.equal(resolveEnvTemplate("a$${A}b", "f", { A: "v" }), "a${A}b");
    // "$${" always reads as the escape: a "$" before it stays a "$".
    assert.equal(resolveEnvTemplate("$$${A}", "f", { A: "v" }), "$${A}");
  });

  it("refuses a ${ that starts no well-formed reference", () => {
    for (const bad of ["${", "${A", "${}", "${1A}", "${A B}", "${A-B}", "x${A}${", "${A}}${"]) {
      assert.equal(isValidEnvTemplate(bad), false, bad);
    }
    for (const good of ["", "${A}", "${a_1}", "$", "$$", "}{$", "${A}}", "$${", "a$${b}c"]) {
      assert.equal(isValidEnvTemplate(good), true, good);
    }
  });

  it("resolves every reference, and refuses an unset or empty variable by naming it and the field", () => {
    assert.equal(resolveEnvTemplate("Bearer ${T}", "upstream.headers.Authorization", { T: SECRET }), `Bearer ${SECRET}`);
    assert.equal(resolveEnvTemplate("${A}:${B}", "f", { A: "1", B: "2" }), "1:2");
    for (const env of [{}, { T: "" }, { T: undefined }]) {
      const message = envError(() => resolveEnvTemplate("Bearer ${T}", "upstream.headers.Authorization", env));
      assert.equal(
        message,
        "environment variable T is not set or is empty: upstream.headers.Authorization refers to it, so set it in the gateway's environment",
      );
    }
    // Only own variables count, never inherited object properties.
    assert.match(envError(() => resolveEnvTemplate("${toString}", "f", {})), /variable toString is not set/);
  });
});

describe("environment references in the config", () => {
  it("accepts references in apiKey, upstream.env and upstream.headers, and keeps them unresolved when parsing", () => {
    const cfg = config({
      upstream: { type: "stdio", command: "node", env: { KEY: "${CHAINGPT_API_KEY}", PLAIN: "x" } },
      facilitator: { apiKey: "${CSPR_CLOUD_TOKEN}" },
      facilitators: { self: { url: DEFAULT_SELF_HOSTED_FACILITATOR_URL, apiKey: "${SELF_TOKEN}", authScheme: "bearer" } },
    });
    assert.equal(cfg.facilitator.apiKey, "${CSPR_CLOUD_TOKEN}");
    assert.equal(cfg.upstream.type === "stdio" && cfg.upstream.env?.["KEY"], "${CHAINGPT_API_KEY}");
    const http = config({ upstream: { type: "http", url: "https://mcp.example/mcp", headers: { Authorization: "Bearer ${ALLIUM_API_KEY}" } } });
    assert.deepEqual(http.upstream.type === "http" && http.upstream.headers, { Authorization: "Bearer ${ALLIUM_API_KEY}" });
  });

  it("refuses a malformed reference at parse time, naming the field and never echoing the value", () => {
    const issues = [
      ...issuesOf({ facilitator: { apiKey: "${CSPR CLOUD}" } }),
      ...issuesOf({ facilitators: { self: { url: DEFAULT_SELF_HOSTED_FACILITATOR_URL, apiKey: "${1}" } } }),
      ...issuesOf({ upstream: { type: "stdio", command: "node", env: { KEY: `${SECRET}\${` } } }),
      ...issuesOf({ upstream: { type: "http", url: "https://mcp.example/mcp", headers: { "X-Key": "${" } } }),
    ];
    assert.deepEqual(
      issues.map(issue => issue.split(": ")[0]),
      ["facilitator.apiKey", "facilitators.self.apiKey", "upstream.env.KEY", "upstream.headers.X-Key"],
    );
    for (const issue of issues) {
      assert.match(issue, /"\$\{" must start a reference such as \$\{NAME\}.*write "\$\$\{" for a literal "\$\{"/);
      assert.ok(!issue.includes(SECRET), "the value never appears in an issue");
    }
  });

  it("resolves every reference from the environment, without changing the parsed config", () => {
    const cfg = config({
      upstream: { type: "stdio", command: "node", env: { KEY: "${UP_KEY}", PLAIN: "literal", ESCAPED: "$${HOME}" } },
      facilitator: { apiKey: "${CSPR_CLOUD_TOKEN}" },
      facilitators: { self: { url: DEFAULT_SELF_HOSTED_FACILITATOR_URL, apiKey: "literal-key" } },
      asset: { ...base.asset, facilitator: "self" },
    });
    const resolved = resolveConfigEnv(cfg, { UP_KEY: "up", CSPR_CLOUD_TOKEN: SECRET, HOME: "/home/x" });
    assert.equal(resolved.facilitator.apiKey, SECRET);
    assert.equal(resolved.facilitators["default"], resolved.facilitator, "the top-level facilitator stays facilitators.default");
    assert.equal(resolved.facilitators["self"]?.apiKey, "literal-key");
    assert.deepEqual(resolved.upstream.type === "stdio" && resolved.upstream.env, { KEY: "up", PLAIN: "literal", ESCAPED: "${HOME}" });
    assert.equal(resolved.assets, cfg.assets);
    // The parsed config still holds the references.
    assert.equal(cfg.facilitator.apiKey, "${CSPR_CLOUD_TOKEN}");
    assert.equal(cfg.upstream.type === "stdio" && cfg.upstream.env?.["KEY"], "${UP_KEY}");
    // Nothing to resolve: the same objects come back.
    const plain = config({});
    const same = resolveConfigEnv(plain, {});
    assert.equal(same.upstream, plain.upstream);
    assert.equal(same.facilitator, plain.facilitator);
  });

  it("names the field and the variable of an unset reference, for every field that takes one", () => {
    const cases: Array<[Record<string, unknown>, string]> = [
      [{ facilitator: { apiKey: "${CSPR_CLOUD_TOKEN}" } }, "variable CSPR_CLOUD_TOKEN is not set or is empty: facilitator.apiKey refers to it"],
      [
        { facilitators: { self: { url: DEFAULT_SELF_HOSTED_FACILITATOR_URL, apiKey: "${SELF_TOKEN}" } } },
        "variable SELF_TOKEN is not set or is empty: facilitators.self.apiKey refers to it",
      ],
      [{ upstream: { type: "stdio", command: "node", env: { KEY: "${UP_KEY}" } } }, "variable UP_KEY is not set or is empty: upstream.env.KEY refers to it"],
      [
        { upstream: { type: "http", url: "https://mcp.example/mcp", headers: { Authorization: "Bearer ${ALLIUM_API_KEY}" } } },
        "variable ALLIUM_API_KEY is not set or is empty: upstream.headers.Authorization refers to it",
      ],
    ];
    for (const [input, expected] of cases) {
      const message = envError(() => resolveConfigEnv(config(input), { OTHER: SECRET }));
      assert.ok(message.includes(expected), message);
    }
  });

  it("refuses a resolved header value an HTTP header cannot carry, without echoing it", () => {
    const aboveLatin1 = [`${SECRET}€`, `${SECRET}\u0100`, `${SECRET}\uffff`, `${SECRET}\u{1f600}`];
    for (const bad of [`${SECRET}\r\nX-Injected: 1`, `${SECRET}\n`, `${SECRET}\u0000`, `${SECRET}\u007f`, ...aboveLatin1]) {
      const apiKey = envError(() => resolveConfigEnv(config({ facilitator: { apiKey: "${CSPR_CLOUD_TOKEN}" } }), { CSPR_CLOUD_TOKEN: bad }));
      assert.match(apiKey, /^facilitator\.apiKey cannot be sent as an HTTP header: the value of CSPR_CLOUD_TOKEN holds a line break/);
      assert.ok(!apiKey.includes(SECRET));
      const header = envError(() =>
        resolveConfigEnv(config({ upstream: { type: "http", url: "https://mcp.example/mcp", headers: { "X-Key": "${K}" } } }), { K: bad }),
      );
      assert.match(header, /^upstream\.headers\.X-Key cannot be sent as an HTTP header: the value of K holds/);
      assert.ok(!header.includes(SECRET));
    }
    const literal = envError(() => resolveConfigEnv(config({ facilitator: { apiKey: `${SECRET}\n` } }), {}));
    assert.match(literal, /^facilitator\.apiKey cannot be sent as an HTTP header: its value in the config holds/);
    assert.ok(!literal.includes(SECRET));
    // A tab and Latin-1 are fine, up to its last character (U+00FF).
    const ok = resolveConfigEnv(config({ facilitator: { apiKey: "${K}" } }), { K: "a\tbé\u00ff" });
    assert.equal(ok.facilitator.apiKey, "a\tbé\u00ff");
    // An upstream.env value may hold anything a process environment can.
    const env = resolveConfigEnv(config({ upstream: { type: "stdio", command: "node", env: { M: "${M}" } } }), { M: "line 1\nline 2" });
    assert.deepEqual(env.upstream.type === "stdio" && env.upstream.env, { M: "line 1\nline 2" });
    assert.match(
      envError(() => resolveConfigEnv(config({ upstream: { type: "stdio", command: "node", env: { M: `${SECRET}\u0000` } } }), {})),
      /^upstream\.env\.M cannot be passed to the upstream process: its value in the config holds a NUL character/,
    );
  });
});

describe("upstream.headers", () => {
  const http = (url: string, headers: Record<string, string>) => ({ upstream: { type: "http", url, headers } });

  it("accepts headers to an https upstream, or plain http to this machine", () => {
    for (const url of ["https://mcp.example/mcp", "http://localhost:3000/mcp", "http://127.0.0.1:3000/mcp", "http://127.9.8.7/mcp", "http://[::1]:3000/mcp"]) {
      assert.equal(parse(http(url, { Authorization: "Bearer ${K}" })).success, true, url);
    }
    assert.equal(parse(http("http://mcp.example/mcp", {})).success, true, "no headers, nothing to protect");
    assert.equal(parse({ upstream: { type: "http", url: "http://mcp.example/mcp" } }).success, true);
  });

  it("refuses to send headers over plain http to another host", () => {
    for (const url of ["http://mcp.example/mcp", "http://10.0.0.5:3000/mcp", "http://localhost.example/mcp", "ws://localhost.example/mcp"]) {
      const issues = issuesOf(http(url, { Authorization: "Bearer ${K}" }));
      assert.equal(issues.length, 1, url);
      assert.match(issues[0] ?? "", /^upstream\.headers: upstream\.headers would cross the network unencrypted to .*: use an https:\/\/ upstream\.url/);
    }
  });

  it("refuses names that are not header names, headers the transport sets, and a name listed twice", () => {
    const url = "https://mcp.example/mcp";
    assert.match(issuesOf(http(url, { "Bad Name": "x" })).join("\n"), /^upstream\.headers\.Bad Name: "Bad Name" is not an HTTP header name/m);
    assert.match(issuesOf(http(url, { "": "x" })).join("\n"), /is not an HTTP header name/);
    for (const name of ["Content-Type", "accept", "Mcp-Session-Id", "MCP-PROTOCOL-VERSION", "Host", "Transfer-Encoding", "Last-Event-ID"]) {
      assert.match(issuesOf(http(url, { [name]: "x" })).join("\n"), new RegExp(`header "${name}" is set by the MCP transport or by HTTP itself`), name);
    }
    assert.match(
      issuesOf(http(url, { Authorization: "a", authorization: "b" })).join("\n"),
      /^upstream\.headers\.authorization: header "authorization" is listed twice \(header names ignore case\)/m,
    );
    assert.equal(parse(http(url, { Authorization: "a", "X-Api-Key": "b", "x-custom_header.v2": "c" })).success, true);
  });

  it("knows which hostnames are this machine", () => {
    for (const host of ["localhost", "LOCALHOST", "127.0.0.1", "127.1.2.3", "[::1]", "::1"]) assert.equal(isLoopbackHostname(host), true, host);
    for (const host of ["example.com", "10.0.0.1", "127.example.com", "localhost.example", "[::ffff:7f00:1]", "0.0.0.0"]) {
      assert.equal(isLoopbackHostname(host), false, host);
    }
  });
});

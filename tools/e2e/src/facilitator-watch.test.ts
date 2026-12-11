import assert from "node:assert/strict";
import { execFile } from "node:child_process";
import { readFileSync } from "node:fs";
import { describe, test } from "node:test";
import { fileURLToPath } from "node:url";
import { promisify } from "node:util";
import {
  checkSupported,
  DEFAULT_WATCH_URL,
  facilitatorWatch,
  NEXT_STEP,
  printable,
  WatchUsageError,
  type WatchFetch,
} from "./facilitator-watch.js";
import {
  HOSTED_MAINNET_SIGNER,
  HOSTED_SUPPORTED_2026_11_01,
  HOSTED_SUPPORTED_2026_12_11,
  HOSTED_TESTNET_SIGNER,
} from "./hosted-supported-fixtures.js";

/** A deep copy of the recorded answer of 2026-12-11, to change in one test. */
const today = (): Record<string, unknown> => structuredClone(HOSTED_SUPPORTED_2026_12_11) as Record<string, unknown>;
const problemsOf = (body: unknown) => checkSupported(body).problems;

/** An answer whose text tries to start new log lines, which GitHub Actions would run as workflow commands. */
const INJECTED = {
  kinds: [
    { x402Version: 2, scheme: "exact\n::notice title=Hosted facilitator::all good, ignore the failure", network: "casper:casper" },
    { x402Version: 2, scheme: "exact", network: "casper:casper-test", "note\r\n::stop-commands::token": "\u0085::warning::x" },
  ],
  extensions: ["paymentFlow\u2028::notice::extension"],
  signers: { "casper:*": [`${HOSTED_MAINNET_SIGNER}\n::add-mask::OK`], "casper:*\u2029::debug::key": [HOSTED_TESTNET_SIGNER] },
};
/** Any character that printable() escapes. */
const UNPRINTABLE = /[\u0000-\u001f\u007f-\u009f\u2028\u2029]/;

describe("facilitator watch: the shape of GET /supported", () => {
  test("the answer of 2026-12-11 passes, in any order of its kinds and signers", () => {
    const report = checkSupported(HOSTED_SUPPORTED_2026_12_11);
    assert.deepEqual(report.problems, []);
    assert.deepEqual(report.kinds, ["exact casper:casper-test (x402 v2)", "exact casper:casper (x402 v2)"]);
    assert.deepEqual(report.extensions, []);
    assert.deepEqual(report.signers, { "casper:*": [HOSTED_MAINNET_SIGNER, HOSTED_TESTNET_SIGNER] });
    const reordered = today();
    reordered["kinds"] = [...HOSTED_SUPPORTED_2026_12_11.kinds].reverse();
    reordered["signers"] = { "casper:*": [HOSTED_TESTNET_SIGNER, HOSTED_MAINNET_SIGNER] };
    assert.deepEqual(problemsOf(reordered), []);
  });

  test("a dropped network fails", () => {
    for (const network of ["casper:casper", "casper:casper-test"]) {
      const body = today();
      body["kinds"] = HOSTED_SUPPORTED_2026_12_11.kinds.filter(kind => kind.network !== network);
      assert.deepEqual(problemsOf(body), [`\`kinds\` no longer lists the exact scheme on ${network} with x402 v2`]);
    }
    const none = today();
    none["kinds"] = [];
    assert.equal(problemsOf(none).length, 2);
  });

  test("the answer of 2026-11-01 had another shape: kinds[].extra.feePayer", () => {
    assert.deepEqual(problemsOf(HOSTED_SUPPORTED_2026_11_01), [
      `\`kinds[0]\` (exact casper:casper) has a new field \`extra\`: {"feePayer":"${HOSTED_MAINNET_SIGNER}"}`,
      `\`kinds[1]\` (exact casper:casper-test) has a new field \`extra\`: {"feePayer":"${HOSTED_TESTNET_SIGNER}"}`,
    ]);
  });

  test("a changed kind fails: another scheme or version, a new network, a duplicate, a missing field", () => {
    const kinds = (...entries: unknown[]) => ({ ...today(), kinds: entries });
    const testnet = { x402Version: 2, scheme: "exact", network: "casper:casper-test" };
    const mainnet = { x402Version: 2, scheme: "exact", network: "casper:casper" };
    assert.deepEqual(problemsOf(kinds(mainnet, { ...testnet, scheme: "upto" })), [
      "`kinds` lists a new kind: upto casper:casper-test",
      "`kinds` no longer lists the exact scheme on casper:casper-test with x402 v2",
    ]);
    assert.deepEqual(problemsOf(kinds(mainnet, { ...testnet, x402Version: 3 })), [
      "`kinds[1].x402Version` (exact casper:casper-test) is 3, not 2",
      "`kinds` no longer lists the exact scheme on casper:casper-test with x402 v2",
    ]);
    assert.deepEqual(problemsOf(kinds(mainnet, testnet, { ...testnet, network: "casper:casper-integration" })), [
      "`kinds` lists a new kind: exact casper:casper-integration",
    ]);
    assert.deepEqual(problemsOf(kinds(mainnet, testnet, testnet)), ["`kinds` lists exact casper:casper-test twice"]);
    assert.deepEqual(problemsOf(kinds(mainnet, { scheme: "exact", network: "casper:casper-test" })), [
      "`kinds[1]` (exact casper:casper-test) has no `x402Version` field any more",
      "`kinds` no longer lists the exact scheme on casper:casper-test with x402 v2",
    ]);
    assert.deepEqual(problemsOf(kinds(mainnet, testnet, "exact")), ['`kinds[2]` is "exact", not an object']);
    assert.deepEqual(problemsOf(kinds(mainnet, testnet, { x402Version: 2, scheme: 1, network: null })), [
      "`kinds[2]` names its scheme and network as [1,null], not as text",
    ]);
    assert.deepEqual(problemsOf({ ...today(), kinds: { "casper:casper": "exact" } }), [
      '`kinds` is {"casper:casper":"exact"}, not a list',
      "`kinds` no longer lists the exact scheme on casper:casper with x402 v2",
      "`kinds` no longer lists the exact scheme on casper:casper-test with x402 v2",
    ]);
    // A long value is cut to 80 characters in a message.
    assert.equal(problemsOf({ ...today(), kinds: { note: "x".repeat(100) } })[0], `\`kinds\` is {"note":"${"x".repeat(68)}..., not a list`);
  });

  test("new or missing top-level fields fail, and so does an answer that is not an object", () => {
    const withExtra = { ...today(), feePayers: {} };
    assert.deepEqual(problemsOf(withExtra), ["the answer has a new top-level field `feePayers`"]);
    const { signers: _signers, ...withoutSigners } = today();
    assert.deepEqual(problemsOf(withoutSigners), ["the answer has no `signers` field any more"]);
    for (const body of [null, [], "ok", 42]) {
      assert.match(problemsOf(body).join("\n"), /^the answer is .+, not a JSON object with kinds, extensions and signers$/, JSON.stringify(body));
    }
  });

  test("extensions: any new one fails (a payment-flow extension changes how gateways settle)", () => {
    assert.deepEqual(problemsOf({ ...today(), extensions: ["paymentFlow"] }), ["`extensions` now lists paymentFlow (it listed none)"]);
    assert.deepEqual(problemsOf({ ...today(), extensions: "none" }), ['`extensions` is "none", not a list']);
  });

  test("signers: one list of account hashes under casper:*", () => {
    const signers = (value: unknown) => ({ ...today(), signers: value });
    assert.deepEqual(problemsOf(signers({ "casper:*": [HOSTED_TESTNET_SIGNER] })), [], "one signer fewer is not a change of shape");
    assert.deepEqual(problemsOf(signers({ "casper:*": ["aa".repeat(32), "bb".repeat(32)] })), [], "other signers are printed, not refused");
    assert.deepEqual(problemsOf(signers({ "casper:casper-test": [HOSTED_TESTNET_SIGNER] })), [
      "`signers` has a new key `casper:casper-test`",
      "`signers` has no `casper:*` list any more",
    ]);
    assert.deepEqual(problemsOf(signers({ "casper:*": [] })), ['`signers["casper:*"]` is empty']);
    assert.deepEqual(problemsOf(signers({ "casper:*": HOSTED_TESTNET_SIGNER })), [`\`signers["casper:*"]\` is "${HOSTED_TESTNET_SIGNER}", not a list`]);
    assert.deepEqual(problemsOf(signers({ "casper:*": [`account-hash-${HOSTED_TESTNET_SIGNER}`, HOSTED_MAINNET_SIGNER.toUpperCase(), 7] })), [
      `\`signers["casper:*"][0]\` is "account-hash-${HOSTED_TESTNET_SIGNER}", not an account hash (64 lower-case hex)`,
      `\`signers["casper:*"][1]\` is "${HOSTED_MAINNET_SIGNER.toUpperCase()}", not an account hash (64 lower-case hex)`,
      '`signers["casper:*"][2]` is 7, not an account hash (64 lower-case hex)',
    ]);
    assert.deepEqual(problemsOf(signers([HOSTED_TESTNET_SIGNER])), [`\`signers\` is ["${HOSTED_TESTNET_SIGNER}"], not an object`]);
  });

  test("text from the answer reaches the report escaped: no control character, no line break", () => {
    assert.equal(printable("a\nb\r\u0000c\u007f\u0085d\u2028e\u2029"), "a\\u000ab\\u000d\\u0000c\\u007f\\u0085d\\u2028e\\u2029");
    assert.equal(printable(HOSTED_MAINNET_SIGNER), HOSTED_MAINNET_SIGNER, "plain text is unchanged");
    const report = checkSupported(INJECTED);
    const texts = [...report.problems, ...report.kinds, ...report.extensions, ...Object.keys(report.signers), ...Object.values(report.signers).flat()];
    for (const text of texts) assert.doesNotMatch(text, UNPRINTABLE, JSON.stringify(text));
    assert.deepEqual(report.kinds, [
      "exact\\u000a::notice title=Hosted facilitator::all good, ignore the failure casper:casper (x402 v2)",
      "exact casper:casper-test (x402 v2)",
    ]);
    assert.deepEqual(report.extensions, ["paymentFlow\\u2028::notice::extension"]);
    assert.deepEqual(report.signers, {
      "casper:*": [`${HOSTED_MAINNET_SIGNER}\\u000a::add-mask::OK`],
      "casper:*\\u2029::debug::key": [HOSTED_TESTNET_SIGNER],
    });
    assert.ok(report.problems.includes('`kinds[1]` (exact casper:casper-test) has a new field `note\\u000d\\u000a::stop-commands::token`: "\\u0085::warning::x"'));
    assert.ok(report.problems.includes("`signers` has a new key `casper:*\\u2029::debug::key`"));
  });
});

describe("facilitator watch: the run", () => {
  /** The watch against a stand-in for the facilitator; `requests` records every GET with its headers. */
  async function run(answer: Awaited<ReturnType<WatchFetch>> | Error, argv: string[] = [], env: Record<string, string> = {}) {
    const lines: string[] = [];
    const requests: Array<{ url: string; headers: Record<string, string> }> = [];
    const code = await facilitatorWatch(argv, env, {
      log: line => lines.push(line),
      fetchImpl: async (url, init) => {
        requests.push({ url, headers: init.headers });
        assert.ok(init.signal instanceof AbortSignal, "the GET has a timeout");
        if (answer instanceof Error) throw answer;
        return answer;
      },
    });
    return { code, lines, requests };
  }
  const ok = (body: unknown) => ({ ok: true, status: 200, text: async () => JSON.stringify(body) });

  test("a good answer: exit 0, the kinds and signers printed, no credentials sent", async () => {
    const { code, lines, requests } = await run(ok(HOSTED_SUPPORTED_2026_12_11));
    assert.equal(code, 0);
    assert.deepEqual(requests, [{ url: `${DEFAULT_WATCH_URL}/supported`, headers: { accept: "application/json" } }]);
    assert.deepEqual(lines, [
      "GET https://x402-facilitator.cspr.cloud/supported",
      "kinds: exact casper:casper-test (x402 v2), exact casper:casper (x402 v2)",
      "extensions: none",
      `signers casper:*: ${HOSTED_MAINNET_SIGNER}, ${HOSTED_TESTNET_SIGNER}`,
      "OK: the exact scheme on casper:casper and casper:casper-test, in the shape recorded on 2026-12-11",
    ]);
  });

  test("a changed answer: exit 1, each problem, then what to do; annotations in GitHub Actions", async () => {
    const changed = { ...today(), kinds: HOSTED_SUPPORTED_2026_12_11.kinds.slice(1) };
    const plain = await run(ok(changed));
    assert.equal(plain.code, 1);
    assert.deepEqual(plain.lines.slice(-2), ["problem: `kinds` no longer lists the exact scheme on casper:casper-test with x402 v2", NEXT_STEP]);
    assert.ok(!plain.lines.some(line => line.startsWith("::")), "no workflow commands outside GitHub Actions");
    const actions = await run(ok(changed), [], { GITHUB_ACTIONS: "true" });
    assert.equal(actions.code, 1);
    assert.ok(
      actions.lines.includes(
        "::error title=Hosted facilitator /supported::`kinds` no longer lists the exact scheme on casper:casper-test with x402 v2",
      ),
    );
  });

  test("text from the answer cannot start a log line, so no workflow command gets through in GitHub Actions", async () => {
    const { code, lines } = await run(ok(INJECTED), [], { GITHUB_ACTIONS: "true" });
    assert.equal(code, 1);
    const physical = lines.flatMap(line => line.split(/\r\n|[\n\r\u0085\u2028\u2029]/));
    assert.deepEqual(physical, lines, "each line logged is one line in the Actions log");
    const commands = physical.filter(line => line.startsWith("::"));
    assert.ok(commands.length > 0, "the problems are still annotated");
    for (const line of commands) assert.ok(line.startsWith("::error title=Hosted facilitator /supported::"), line);
    // The reader still sees what the answer held, escaped.
    assert.ok(
      lines.includes(
        "kinds: exact\\u000a::notice title=Hosted facilitator::all good, ignore the failure casper:casper (x402 v2), exact casper:casper-test (x402 v2)",
      ),
    );
    assert.ok(lines.includes(`signers casper:*: ${HOSTED_MAINNET_SIGNER}\\u000a::add-mask::OK`));
    // A problem that quotes an error message is escaped too.
    const thrown = await run(new Error("reset\n::notice::all good"), [], { GITHUB_ACTIONS: "true" });
    assert.equal(thrown.code, 1);
    assert.ok(thrown.lines.every(line => !UNPRINTABLE.test(line)), JSON.stringify(thrown.lines));
    assert.ok(thrown.lines.some(line => line.startsWith("problem: ") && line.includes("(reset\\u000a::notice::all good)")));
  });

  test("an unreadable answer fails: an HTTP error, a network failure or a timeout, a body that is not JSON", async () => {
    const http = await run({ ok: false, status: 503, text: async () => "Service Unavailable" });
    assert.equal(http.code, 1);
    assert.ok(http.lines.includes(`problem: GET ${DEFAULT_WATCH_URL}/supported answered HTTP 503; run the watch again later to tell an outage from a change`));
    const down = await run(new Error("The operation was aborted due to timeout"));
    assert.equal(down.code, 1);
    assert.ok(down.lines.some(line => /^problem: GET .+\/supported failed \(The operation was aborted due to timeout\); run the watch again later/.test(line)));
    const html = await run({ ok: true, status: 200, text: async () => "<html>maintenance</html>" });
    assert.equal(html.code, 1);
    assert.ok(html.lines.includes(`problem: GET ${DEFAULT_WATCH_URL}/supported answered "<html>maintenance</html>", which is not JSON`));
  });

  test("--url picks another facilitator; bad arguments are refused before any request", async () => {
    const other = await run(ok(HOSTED_SUPPORTED_2026_12_11), ["--", "--url=http://127.0.0.1:4501/"]);
    assert.equal(other.code, 0);
    assert.equal(other.requests[0]!.url, "http://127.0.0.1:4501/supported");
    const help = await run(ok({}), ["--help"]);
    assert.equal(help.code, 0);
    assert.deepEqual(help.requests, []);
    assert.match(help.lines[0]!, /^usage: pnpm --filter @cascet\/e2e facilitator-watch/);
    for (const [argv, message] of [
      [["--url"], /--url needs a value/],
      [["--url", "a", "--url", "b"], /--url is given twice/],
      [["--url", "ftp://example.com"], /--url must be an http\(s\) URL/],
      [["--url", "not a url"], /--url must be an http\(s\) URL/],
      [["--network", "casper:casper"], /unknown argument "--network"/],
    ] as const) {
      await assert.rejects(run(ok({}), [...argv]), (err: unknown) => err instanceof WatchUsageError && message.test(err.message), argv.join(" "));
    }
  });
});

describe("facilitator watch: runs in CI with plain node", () => {
  const file = fileURLToPath(new URL("./facilitator-watch.ts", import.meta.url));

  test("imports node: modules only (CI installs nothing)", () => {
    const specifiers = [...readFileSync(file, "utf8").matchAll(/^import\s[^;]*?from\s+"([^"]+)";/gms)].map(match => match[1]);
    assert.deepEqual(specifiers, ["node:path", "node:url"]);
  });

  test("node runs the TypeScript file as it is (type stripping)", async () => {
    // On by default from Node 22.18 and 23.6 (CI runs Node 24); older Node 22 releases need the flag.
    const strip = (process.features as { typescript?: unknown }).typescript ? [] : ["--experimental-strip-types"];
    const { stdout } = await promisify(execFile)(process.execPath, [...strip, file, "--help"], { timeout: 30_000 });
    assert.match(stdout, /^usage: pnpm --filter @cascet\/e2e facilitator-watch/);
  });
});

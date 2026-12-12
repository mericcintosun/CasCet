import assert from "node:assert/strict";
import { describe, it } from "node:test";
import casperSdk from "casper-js-sdk";
import {
  agentRequestText,
  CASPER_MESSAGE_PREFIX,
  grantText,
  policySha256,
  publicKeyFromPem,
  sha256Hex,
  signAgentRequest,
  signCasperText,
  signInText,
  teamPolicyText,
  verifyCasperText,
  AGENT_HEADERS,
  type CloudKeyAlgorithm,
  type TeamPolicyV1,
} from "./cloud-protocol.js";

const { KeyAlgorithm, PrivateKey } = casperSdk;

function throwaway(algorithm: CloudKeyAlgorithm): { pem: string; publicKey: string } {
  const key = PrivateKey.generate(algorithm === "secp256k1" ? KeyAlgorithm.SECP256K1 : KeyAlgorithm.ED25519);
  const pem = key.toPem();
  return { pem, publicKey: publicKeyFromPem(pem, algorithm) };
}

const fields = {
  origin: "https://cloud.example.com",
  network: "casper:casper-test",
  publicKey: "01" + "ab".repeat(32),
  nonce: "cd".repeat(16),
  issued: "2026-12-11T10:00:00.000Z",
  expires: "2026-12-11T10:05:00.000Z",
};

describe("cloud-protocol texts", () => {
  it("builds the sign-in text line by line", () => {
    assert.equal(
      signInText(fields),
      [
        "CasCet Cloud sign-in v1",
        "origin: https://cloud.example.com",
        "network: casper:casper-test",
        `public key: ${fields.publicKey}`,
        `nonce: ${fields.nonce}`,
        "issued: 2026-12-11T10:00:00.000Z",
        "expires: 2026-12-11T10:05:00.000Z",
        "This signature does not move funds or authorize any payment.",
      ].join("\n"),
    );
  });

  it("refuses newline injection and empty fields", () => {
    assert.throws(() => signInText({ ...fields, origin: "https://a\nnetwork: casper:casper" }), /line break/);
    assert.throws(() => signInText({ ...fields, nonce: "a\rb" }), /line break/);
    assert.throws(() => signInText({ ...fields, nonce: "" }), /empty/);
    assert.throws(
      () =>
        agentRequestText({
          origin: "o",
          team: "t",
          agent: "a",
          method: "GET",
          path: "/x\n",
          bodySha256: "b",
          time: "t",
          nonce: "n",
        }),
      /line break/,
    );
  });

  it("builds team policy and grant texts", () => {
    assert.equal(
      teamPolicyText({ origin: "o", team: "team_1", version: 3, expires: "e", policySha256: "f".repeat(64) }),
      `CasCet team policy v1\norigin: o\nteam: team_1\nversion: 3\nexpires: e\npolicy sha256: ${"f".repeat(64)}`,
    );
    const text = grantText({
      type: "cascet.grant",
      v: 1,
      origin: "o",
      team: "t",
      grant: "g",
      approval: "a",
      agent: "k",
      gateway: "https://x/mcp",
      tool: "search",
      payTo: "00" + "11".repeat(32),
      asset: "22".repeat(32),
      network: "casper:casper-test",
      maxAmountRaw: "100",
      uses: 1,
      validUntil: "v",
    });
    assert.ok(text.startsWith("CasCet approval grant v1\n"));
    assert.ok(text.endsWith("\nuses: 1\nvalid until: v"));
    assert.equal(text.split("\n").length, 14);
  });

  it("policySha256 ignores key order", () => {
    const policy = {
      type: "cascet.team-policy",
      v: 1,
      team: "t",
      origin: "o",
      version: 1,
      issuedAt: "i",
      expiresAt: "e",
      statusMaxAgeSeconds: 300,
      maxStalenessSeconds: 1800,
      networks: ["casper:casper-test"],
      allowedPayTo: [],
      allowedAssets: [],
      maxPerCallRaw: { a: "1", b: "2" },
      admins: [],
      approvers: [],
    } satisfies TeamPolicyV1;
    const reordered = { ...policy, maxPerCallRaw: { b: "2", a: "1" } };
    assert.equal(policySha256(policy), policySha256(reordered));
    assert.match(policySha256(policy), /^[0-9a-f]{64}$/);
  });
});

describe("cloud-protocol signatures", () => {
  for (const algorithm of ["ed25519", "secp256k1"] as const) {
    it(`round trip with ${algorithm}`, () => {
      const key = throwaway(algorithm);
      const text = signInText({ ...fields, publicKey: key.publicKey });
      const signature = signCasperText(key.pem, algorithm, text);
      assert.equal(signature.length, 130);
      assert.equal(verifyCasperText(key.publicKey, text, signature), true);
      // 64-byte signature (no tag) accepted
      assert.equal(verifyCasperText(key.publicKey, text, signature.slice(2)), true);
      // another text fails
      assert.equal(verifyCasperText(key.publicKey, `${text}x`, signature), false);
      // wrong key fails
      const other = throwaway(algorithm);
      assert.equal(verifyCasperText(other.publicKey, text, signature), false);
    });
  }

  it("rejects a signature over the text without the Casper Message prefix", () => {
    const key = throwaway("ed25519");
    const text = signInText({ ...fields, publicKey: key.publicKey });
    const raw = PrivateKey.fromPem(key.pem, KeyAlgorithm.ED25519).signAndAddAlgorithmBytes(new TextEncoder().encode(text));
    const signature = Buffer.from(raw).toString("hex");
    assert.equal(verifyCasperText(key.publicKey, text, signature), false);
    const prefixed = PrivateKey.fromPem(key.pem, KeyAlgorithm.ED25519).signAndAddAlgorithmBytes(
      new TextEncoder().encode(CASPER_MESSAGE_PREFIX + text),
    );
    assert.equal(verifyCasperText(key.publicKey, text, Buffer.from(prefixed).toString("hex")), true);
  });

  it("rejects garbage and a tag that does not match the key", () => {
    const key = throwaway("ed25519");
    const text = signInText({ ...fields, publicKey: key.publicKey });
    const signature = signCasperText(key.pem, "ed25519", text);
    assert.equal(verifyCasperText(key.publicKey, text, `02${signature.slice(2)}`), false);
    assert.equal(verifyCasperText(key.publicKey, text, "zz"), false);
    assert.equal(verifyCasperText("01nothex", text, signature), false);
  });

  it("signCasperText refuses non-CasCet text", () => {
    const key = throwaway("ed25519");
    assert.throws(() => signCasperText(key.pem, "ed25519", "a".repeat(64)), /only CasCet texts/);
    assert.throws(() => signCasperText(key.pem, "ed25519", "Hello\nCasCet Cloud sign-in v1"), /only CasCet texts/);
  });

  it("signAgentRequest headers verify against the rebuilt text", () => {
    const key = throwaway("secp256k1");
    const body = JSON.stringify({ team: "t" });
    const headers = signAgentRequest({ pem: key.pem, algorithm: "secp256k1", origin: "o", team: "t", method: "post", path: "/v1/x?a=1", body });
    assert.equal(headers[AGENT_HEADERS.agent], key.publicKey);
    assert.match(headers[AGENT_HEADERS.nonce] ?? "", /^[0-9a-f]{32}$/);
    const text = agentRequestText({
      origin: "o",
      team: "t",
      agent: key.publicKey,
      method: "POST",
      path: "/v1/x?a=1",
      bodySha256: sha256Hex(body),
      time: headers[AGENT_HEADERS.time] ?? "",
      nonce: headers[AGENT_HEADERS.nonce] ?? "",
    });
    assert.equal(verifyCasperText(key.publicKey, text, headers[AGENT_HEADERS.signature] ?? ""), true);
  });
});

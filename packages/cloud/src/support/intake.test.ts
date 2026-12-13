import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { IntakeError, looksSecret, parseIntake } from "./intake.js";

const ok = { contact: "@designpartner", links: ["https://github.com/example/mcp-server"], notes: "Two tools, testnet first." };

function refused(body: unknown, code: "bad_intake" | "secret_refused") {
  assert.throws(
    () => parseIntake(body),
    (err: unknown) => err instanceof IntakeError && err.code === code,
  );
}

describe("intake filters", () => {
  it("accepts a plain intake", () => {
    const intake = parseIntake(ok);
    assert.equal(intake.contact, "@designpartner");
    assert.deepEqual(intake.links, ["https://github.com/example/mcp-server"]);
  });

  it("refuses PEM blocks", () => {
    refused({ ...ok, notes: "here:\n-----BEGIN PRIVATE KEY-----\nMC4CAQ...\n-----END PRIVATE KEY-----" }, "secret_refused");
  });

  it("refuses 64+ hex strings anywhere, links included", () => {
    refused({ ...ok, notes: `key ${"ab".repeat(32)}` }, "secret_refused");
    refused({ ...ok, notes: `01${"cd".repeat(32)}` }, "secret_refused");
    refused({ ...ok, links: [`https://example.com/?k=${"ef".repeat(32)}`] }, "secret_refused");
  });

  it("refuses token-like values", () => {
    refused({ ...ok, notes: "use sk_live_abcdefghijklmnop1234" }, "secret_refused");
    refused({ ...ok, contact: "api-ABCDEFGHIJKLMNOPQRS" }, "secret_refused");
    refused({ ...ok, links: ["https://example.com/?t=pk_test_0123456789abcdefXYZ"] }, "secret_refused");
  });

  it("refuses password and seed phrase lines", () => {
    refused({ ...ok, notes: "password: hunter2" }, "secret_refused");
    refused({ ...ok, notes: "Seed phrase: apple banana ..." }, "secret_refused");
    assert.equal(looksSecret("we reset the password weekly"), undefined);
  });

  it("checks sizes, https links and unknown fields", () => {
    refused({ ...ok, contact: "x".repeat(201) }, "bad_intake");
    refused({ ...ok, contact: "" }, "bad_intake");
    refused({ ...ok, links: Array.from({ length: 11 }, (_, i) => `https://example.com/${i}`) }, "bad_intake");
    refused({ ...ok, links: ["http://example.com"] }, "bad_intake");
    refused({ ...ok, links: ["https://user:pw@example.com"] }, "secret_refused");
    refused({ ...ok, notes: "é".repeat(2100) }, "bad_intake");
    refused({ ...ok, extra: 1 }, "bad_intake");
    refused({ ...ok, contact: "a\nb" }, "bad_intake");
  });
});

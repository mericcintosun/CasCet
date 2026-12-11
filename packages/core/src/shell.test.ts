import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { describe, it } from "node:test";
import { shellQuote } from "./shell.js";

describe("shellQuote", () => {
  it("leaves a plain path as it is", () => {
    assert.equal(shellQuote("/home/seller/.cascet/buyer.pem"), "/home/seller/.cascet/buyer.pem");
    assert.equal(shellQuote("cascet.config.json"), "cascet.config.json");
  });

  it("quotes a path with a space, a quote or a shell character", () => {
    assert.equal(
      shellQuote("/Users/me/Library/Application Support/cascet/key.pem"),
      "'/Users/me/Library/Application Support/cascet/key.pem'",
    );
    assert.equal(shellQuote("it's.pem"), "'it'\\''s.pem'");
    assert.equal(shellQuote("~/key.pem"), "'~/key.pem'", "the path is literal, so ~ is not expanded");
    assert.equal(shellQuote(""), "''");
  });

  it("gives the shell back the exact value", { skip: process.platform === "win32" }, () => {
    for (const value of ["/a b/c.pem", "it's", "$HOME", "`id`", "a;b", "tab\there", "line\nbreak", "''", ""]) {
      const echoed = execFileSync("/bin/sh", ["-c", `printf '%s' ${shellQuote(value)}`], { encoding: "utf8" });
      assert.equal(echoed, value);
    }
  });
});

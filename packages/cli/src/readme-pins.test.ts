import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { describe, it } from "node:test";

/**
 * The READMEs of the CLI and the gateway pin every command to the version of
 * @cascet/cli they document. Until that version is on npm, what only a later
 * release does is marked "(<version>, not yet published)". The commit that
 * raises packages/cli/package.json raises the pins in the same commit and
 * removes the markers: this test fails until both are done.
 */

const read = (path: string) => readFileSync(new URL(path, import.meta.url), "utf8");
const CLI_VERSION = (JSON.parse(read("../package.json")) as { version: string }).version;
const READMES = ["../README.md", "../../gateway/README.md"] as const;

/** Every `@cascet/cli@<version>` spec in `text`, with its line number. */
function pins(text: string): Array<{ line: number; version: string }> {
  return text.split("\n").flatMap((line, index) =>
    [...line.matchAll(/@cascet\/cli@([^\s"'`,)\]}]+)/g)].map(match => ({ line: index + 1, version: match[1] ?? "" })),
  );
}

/** Every "(<version>, not yet published)" marker in `text`, with its line number. */
function unpublishedMarkers(text: string): Array<{ line: number; version: string }> {
  return text.split("\n").flatMap((line, index) =>
    [...line.matchAll(/\((\d+\.\d+\.\d+), not yet published\)/g)].map(match => ({ line: index + 1, version: match[1] ?? "" })),
  );
}

/** -1, 0 or 1 as `a` is below, equal to or above `b` (x.y.z only). */
function compareVersions(a: string, b: string): number {
  const [pa, pb] = [a, b].map(version => version.split("-")[0]!.split(".").map(Number));
  for (let i = 0; i < 3; i++) {
    const diff = (pa![i] ?? 0) - (pb![i] ?? 0);
    if (diff !== 0) return Math.sign(diff);
  }
  return 0;
}

describe("README pins (REL-2)", () => {
  it("compares versions", () => {
    assert.equal(compareVersions("0.1.2", "0.1.1"), 1);
    assert.equal(compareVersions("0.1.1", "0.1.1"), 0);
    assert.equal(compareVersions("0.1.10", "0.1.9"), 1);
    assert.equal(compareVersions("0.2.0", "1.0.0"), -1);
  });

  for (const readme of READMES) {
    it(`pins every @cascet/cli command in ${readme.slice(3)} to ${CLI_VERSION}, the version in packages/cli/package.json`, () => {
      const text = read(readme);
      const found = pins(text);
      if (readme === "../README.md") assert.ok(found.length >= 5, "the quick-start and connect examples are pinned");
      for (const { line, version } of found) {
        assert.equal(version, CLI_VERSION, `${readme.slice(3)}:${line} pins @cascet/cli@${version}`);
      }
      assert.doesNotMatch(text, /\bnpx\s+(?:-y\s+)?@cascet\/cli(?!@)/, "no unpinned npx command");
    });

    it(`marks only what is newer than ${CLI_VERSION} as not yet published in ${readme.slice(3)}`, () => {
      for (const { line, version } of unpublishedMarkers(read(readme))) {
        assert.equal(
          compareVersions(version, CLI_VERSION),
          1,
          `${readme.slice(3)}:${line} marks ${version} as not yet published, but packages/cli/package.json is ${CLI_VERSION}: remove the marker`,
        );
      }
    });
  }

  it("keeps the mainnet template out of the pinned quick-start until it is published", () => {
    const text = read("../README.md");
    const mainnetInit = /@cascet\/cli@\S+ init --network mainnet/;
    const marked = unpublishedMarkers(text).some(({ version }) => compareVersions(version, CLI_VERSION) === 1);
    if (marked) assert.doesNotMatch(text, mainnetInit, "a pinned command that the pinned version does not have");
  });
});

import { after, before, describe, it } from "node:test";
import assert from "node:assert/strict";
import { chmodSync, mkdirSync, mkdtempSync, realpathSync, rmSync, symlinkSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, parse } from "node:path";
import { keyFileWarnings } from "./key-file.js";

const WINDOWS = process.platform === "win32";
const INSIDE = /^the key file .* is inside the working directory .*, where a coding agent or a commit can reach it; move it to a folder outside every project \(for example ~\/\.cascet\/\) and point to it with an absolute path$/;

describe("keyFileWarnings (PRODUCT-12)", () => {
  let root: string;
  let home: string;
  let project: string;
  let keys: string;

  before(() => {
    root = realpathSync(mkdtempSync(join(tmpdir(), "cascet-key-file-")));
    home = join(root, "home");
    project = join(home, "project");
    keys = join(home, ".cascet");
    mkdirSync(join(project, "secrets"), { recursive: true });
    mkdirSync(keys, { recursive: true });
  });
  after(() => rmSync(root, { recursive: true, force: true }));

  /** A throwaway file standing in for a key (never a real key), with `mode`. */
  function keyAt(path: string, mode = 0o600): string {
    writeFileSync(path, "not a key\n");
    chmodSync(path, mode);
    return path;
  }

  it("is quiet for a key outside the working directory that only its owner can open", () => {
    const key = keyAt(join(keys, "agent.pem"));
    assert.deepEqual(keyFileWarnings(key, { cwd: project, home }), []);
    assert.deepEqual(keyFileWarnings(key, { cwd: join(project, "secrets"), home }), [], "a sibling folder is not inside");
  });

  it("warns when the key is inside the working directory or a folder below it, and names both", () => {
    for (const key of [keyAt(join(project, "agent.pem")), keyAt(join(project, "secrets", "agent.pem"))]) {
      const warnings = keyFileWarnings(key, { cwd: project, home });
      assert.equal(warnings.length, 1, warnings.join("\n"));
      assert.match(warnings[0]!, INSIDE);
      assert.ok(warnings[0]!.startsWith(`the key file ${key} is inside the working directory ${project},`), warnings[0]);
    }
    const relative = keyFileWarnings("./agent.pem", { cwd: project, home });
    assert.ok(relative[0]?.startsWith(`the key file ${join(project, "agent.pem")} is inside`), "a relative path is shown resolved");
  });

  it("follows symbolic links of the key and of the working directory", { skip: WINDOWS }, () => {
    const outside = keyAt(join(keys, "linked.pem"));
    const linkInProject = join(project, "linked.pem");
    symlinkSync(outside, linkInProject);
    assert.match(keyFileWarnings(linkInProject, { cwd: project, home })[0] ?? "", INSIDE, "a link in the project reaches the key");

    const inside = keyAt(join(project, "real.pem"));
    const linkOutside = join(keys, "real-link.pem");
    symlinkSync(inside, linkOutside);
    assert.match(keyFileWarnings(linkOutside, { cwd: project, home })[0] ?? "", INSIDE, "the file itself is in the project");

    const projectLink = join(root, "project-link");
    symlinkSync(project, projectLink);
    assert.match(keyFileWarnings(inside, { cwd: projectLink, home })[0] ?? "", INSIDE, "the working directory is a link");
  });

  it("does not check a working directory that is the filesystem root, the home directory or a folder above it", () => {
    const key = keyAt(join(keys, "agent.pem"));
    for (const cwd of [parse(root).root, home, root]) {
      assert.deepEqual(keyFileWarnings(key, { cwd, home }), [], cwd);
    }
  });

  it("warns when group or others can open the key, and says how to fix it", { skip: WINDOWS }, () => {
    const key = keyAt(join(keys, "mode.pem"));
    const cases: Array<[number, string | undefined]> = [
      [0o600, undefined],
      [0o400, undefined],
      [0o644, "readable"],
      [0o640, "readable"],
      [0o604, "readable"],
      [0o620, "writable"],
      [0o610, "accessible"],
    ];
    for (const [mode, access] of cases) {
      chmodSync(key, mode);
      const expected = access
        ? [`the key file ${key} is ${access} by group or others (mode 0${mode.toString(8)}); run: chmod 600 ${key}`]
        : [];
      assert.deepEqual(keyFileWarnings(key, { cwd: project, home }), expected, mode.toString(8));
    }
  });

  it("reports both findings for an open key inside the working directory", { skip: WINDOWS }, () => {
    const key = keyAt(join(project, "open.pem"), 0o644);
    const warnings = keyFileWarnings(key, { cwd: project, home });
    assert.equal(warnings.length, 2, warnings.join("\n"));
    assert.match(warnings[0]!, INSIDE);
    assert.match(warnings[1]!, /is readable by group or others \(mode 0644\); run: chmod 600 /);
  });

  it("quotes a path with a space in the chmod command, so it can be pasted", { skip: WINDOWS }, () => {
    const folder = join(home, "Application Support");
    mkdirSync(folder, { recursive: true });
    const key = keyAt(join(folder, "agent.pem"), 0o644);
    assert.deepEqual(keyFileWarnings(key, { cwd: project, home }), [
      `the key file ${key} is readable by group or others (mode 0644); run: chmod 600 '${key}'`,
    ]);
  });

  it("does not check mode bits on Windows, and stays quiet when the file cannot be inspected", () => {
    const stat = () => ({ mode: 0o100666 });
    assert.deepEqual(keyFileWarnings(join(keys, "agent.pem"), { cwd: project, home, platform: "win32", stat }), []);
    assert.equal(keyFileWarnings(join(keys, "agent.pem"), { cwd: project, home, platform: "linux", stat }).length, 1);
    const unreadable = () => {
      throw new Error("EACCES");
    };
    assert.deepEqual(keyFileWarnings(join(keys, "agent.pem"), { cwd: project, home, stat: unreadable, realpath: unreadable }), []);
    assert.deepEqual(keyFileWarnings(join(root, "missing.pem"), { cwd: project, home }), []);
  });
});

import { test } from "node:test";
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { closeSync, fstatSync, mkdtempSync, openSync, readFileSync, rmSync, statSync } from "node:fs";
import { tmpdir } from "node:os";
import { delimiter, dirname, join } from "node:path";
import { KeyAlgorithm, PrivateKey } from "casper-js-sdk";
import { CLI_SPEC, CLI_VERSION, cliCommand, DEFAULT_KEY_PATH, KEYGEN_COMMAND, KEYGEN_SCRIPT, keygenCommand, shellPath, shellQuote } from "./cli";
import { buildMcpConfig, buildShellCommand, type ConnectSettings } from "./config";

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

test("generated commands pin the hardened CLI release exactly, never latest or 0.1.0 (M13)", () => {
  // npm's latest is 0.1.0, which ignores CASCET_NETWORK, the allowlists and the tool pins.
  assert.notEqual(CLI_VERSION, "latest");
  assert.notEqual(CLI_VERSION, "0.1.0");
  assert.match(CLI_VERSION, /^\d+\.\d+\.\d+$/, "an exact version, not a tag or a range");
  assert.equal(CLI_SPEC, `@cascet/cli@${CLI_VERSION}`);
  assert.equal(buildShellCommand(base).split("\n").at(-1), `npx ${shellQuote(CLI_SPEC)} connect https://gw.example.com/mcp`);
  assert.deepEqual(buildMcpConfig(base).mcpServers["my-gateway"]!.args.slice(0, 2), ["-y", CLI_SPEC]);
  // The spec goes through shell quoting, so a range can never act as a redirect or glob.
  assert.equal(cliCommand("connect x", "@cascet/cli@>0.1.0"), "npx '@cascet/cli@>0.1.0' connect x");
  assert.equal(cliCommand("init x", "@cascet/cli@^0.1.1"), "npx '@cascet/cli@^0.1.1' init x");
  assert.equal(cliCommand("wrap"), `npx ${CLI_SPEC} wrap`);
});

test("shell quoting keeps injection out of the copied command", () => {
  assert.equal(shellQuote("./agent.pem"), "./agent.pem");
  assert.equal(shellQuote("~/keys/agent.pem"), "~/keys/agent.pem");
  assert.equal(shellQuote("/tmp/my key.pem"), "'/tmp/my key.pem'");
  assert.equal(shellQuote("$(rm -rf ~)"), "'$(rm -rf ~)'");
  assert.equal(shellQuote("it's"), "'it'\\''s'");
  assert.equal(shellQuote("https://gw.example.com/mcp?a=1&b=2"), "'https://gw.example.com/mcp?a=1&b=2'");
  assert.equal(shellQuote(""), "''");
  const cmd = buildShellCommand({ ...base, keyPath: "/tmp/$(whoami).pem" });
  assert.match(cmd, /^CASCET_KEY_PATH='\/tmp\/\$\(whoami\)\.pem' \\$/m);
});

/** A bare environment for the shell runs: a scratch HOME and PATH, nothing else from this process. */
function scratchEnv(home: string, path = process.env.PATH ?? ""): NodeJS.ProcessEnv {
  return { NODE_ENV: "test", PATH: path, HOME: home };
}

test("a ~/ key path becomes $HOME in the commands, quoted so that nothing else expands", () => {
  assert.equal(shellPath("~/.cascet/agent.pem"), '"$HOME/.cascet/agent.pem"');
  assert.equal(shellPath("~/my keys/agent.pem"), `"$HOME"'/my keys/agent.pem'`);
  assert.equal(shellPath("~/$(id).pem"), `"$HOME"'/$(id).pem'`);
  assert.equal(shellPath("~/it's.pem"), `"$HOME"'/it'\\''s.pem'`);
  assert.equal(shellPath("/abs/agent.pem"), "/abs/agent.pem");
  assert.equal(shellPath("~user/agent.pem"), "'~user/agent.pem'");
  assert.equal(shellPath("$HOME/agent.pem"), "'$HOME/agent.pem'", "a typed $ stays literal");
});

test("the key command is the README's, and a shell hands its script to node unchanged", () => {
  assert.equal(
    KEYGEN_COMMAND,
    `mkdir -p -m 700 ~/.cascet && node -e "const c=require('node:crypto'),f=require('node:fs');const{privateKey:k,publicKey:p}=c.generateKeyPairSync('ed25519');f.writeFileSync(process.argv[1],k.export({type:'pkcs8',format:'pem'}),{mode:0o600,flag:'wx'});console.log('public key: 01'+p.export({type:'spki',format:'der'}).subarray(-32).toString('hex'))" ~/.cascet/agent.pem`,
  );
  assert.doesNotMatch(KEYGEN_SCRIPT, /["$`\\!]/);
  assert.equal(DEFAULT_KEY_PATH, "~/.cascet/agent.pem");
  // The same command for another key file in ~/.cascet (the seller's fee payer on /sell); only plain names.
  assert.equal(keygenCommand("fee-payer.pem"), KEYGEN_COMMAND.replace(/agent\.pem$/, "fee-payer.pem"));
  for (const bad of ["../agent.pem", "a b.pem", "agent", "$(x).pem", "key.pem;rm"]) {
    assert.throws(() => keygenCommand(bad), /not a plain \.pem file name/, bad);
  }
});

test(
  "the key command writes a 0600 ed25519 key once, prints its public key, and the bridge's SDK reads it",
  { skip: process.platform === "win32" ? "macOS and Linux only (on Windows, WSL)" : false },
  () => {
    const home = mkdtempSync(join(tmpdir(), "cascet-keygen-"));
    try {
      const env = scratchEnv(home, [dirname(process.execPath), process.env.PATH ?? ""].join(delimiter));
      const run = () => execFileSync("/bin/sh", ["-c", KEYGEN_COMMAND], { cwd: home, env, encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] });
      const printed = run();
      assert.match(printed, /^public key: 01[0-9a-f]{64}\n$/);
      const pem = join(home, ".cascet", "agent.pem");
      assert.equal(statSync(join(home, ".cascet")).mode & 0o777, 0o700);
      // Mode and contents come from one open file, so both describe the same file.
      const readKey = () => {
        const fd = openSync(pem, "r");
        try {
          return { mode: fstatSync(fd).mode & 0o777, text: readFileSync(fd, "utf8") };
        } finally {
          closeSync(fd);
        }
      };
      const first = readKey();
      assert.equal(first.mode, 0o600, "readable only by you");
      const written = first.text;
      // assert.ok, not match/equal: a failure must never print the (throwaway) private key.
      assert.ok(/^-----BEGIN PRIVATE KEY-----\n[A-Za-z0-9+/=\n]+-----END PRIVATE KEY-----\n$/.test(written), "a PKCS#8 PEM file");
      assert.throws(run, /EEXIST/, "a second run refuses to overwrite the key");
      assert.ok(readKey().text === written, "and leaves it as it was");
      // The bridge loads the key with casper-js-sdk (packages/client/src/casper-scheme.ts): same algorithm, same public key.
      const key = PrivateKey.fromPem(written, KeyAlgorithm.ED25519);
      assert.equal(`public key: ${key.publicKey.toHex()}\n`, printed);
    } finally {
      rmSync(home, { recursive: true, force: true });
    }
  },
);

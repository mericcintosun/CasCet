/**
 * The commands this site shows that run CasCet's CLI: the one pinned release, POSIX-shell quoting for values
 * typed into a form, and the command that makes a new key. Pure, and safe to import in client components.
 */

export const CLI_PACKAGE = "@cascet/cli";
/**
 * The exact @cascet/cli release every command on this site runs. Since 0.1.1
 * the CLI enforces CASCET_NETWORK, the payee and token allowlists, the budgets
 * and tool pins, and has `account-hash` (SECURITY.md: 0.1.0 is unsupported,
 * and npm marks it deprecated). Never "latest" or an open range: 0.1.0
 * silently ignores those settings, and an MCP host runs this command with the
 * wallet key at every start, so it must not float to whatever is published
 * next. Raise it on purpose, together with README.md and SECURITY.md.
 */
export const CLI_VERSION = "0.1.2";
export const CLI_SPEC = `${CLI_PACKAGE}@${CLI_VERSION}`;

/**
 * `npx <spec> <args>` as a copy-paste shell line. The spec is shell-quoted, so
 * a range ("^", ">") can never act as a shell operator. `args` must already be
 * shell-safe (quote user input with `shellQuote`).
 */
export function cliCommand(args: string, spec: string = CLI_SPEC): string {
  return `npx ${shellQuote(spec)} ${args}`;
}

const SHELL_SAFE = /^[A-Za-z0-9_@%+=:,./-]+$/;

/** POSIX-shell quoting for copy-paste: safe words stay bare (a leading ~/ keeps its expansion), the rest is single-quoted. */
export function shellQuote(value: string): string {
  if (value === "") return "''";
  if (SHELL_SAFE.test(value)) return value;
  if (value.startsWith("~/") && SHELL_SAFE.test(value.slice(2))) return value;
  return `'${value.replace(/'/g, `'\\''`)}'`;
}

/**
 * A file path as one shell word. A leading "~/" becomes "$HOME" in double
 * quotes, so the shell writes the absolute path into the setup: zsh does not
 * expand ~ after "=" inside an argument (`-e CASCET_KEY_PATH=~/…`), and neither
 * the CLI nor an MCP host expands it in CASCET_KEY_PATH. The rest of the path
 * is quoted as usual, so it can never expand to anything else.
 */
export function shellPath(path: string): string {
  if (!path.startsWith("~/")) return shellQuote(path);
  const rest = path.slice(2);
  if (rest === "") return '"$HOME"/';
  return SHELL_SAFE.test(rest) ? `"$HOME/${rest}"` : `"$HOME"${shellQuote(`/${rest}`)}`;
}

// ── Before you start ─────────────────────────────────────────────────────

/** Where the key command writes the agent's key, and the setup's default key file. */
export const DEFAULT_KEY_PATH = "~/.cascet/agent.pem";

/**
 * The Node script of the key command: a new ed25519 key written as a PKCS#8
 * PEM file with mode 0600 and flag "wx" (it never overwrites a file), then
 * Casper's form of its public key, "01" + 32 bytes in hex. It holds no ", $,
 * `, \ or !, so a shell hands it to node unchanged inside double quotes.
 * casper-js-sdk, which the bridge uses, loads the file as an ed25519 key.
 */
export const KEYGEN_SCRIPT =
  "const c=require('node:crypto'),f=require('node:fs');const{privateKey:k,publicKey:p}=c.generateKeyPairSync('ed25519');f.writeFileSync(process.argv[1],k.export({type:'pkcs8',format:'pem'}),{mode:0o600,flag:'wx'});console.log('public key: 01'+p.export({type:'spki',format:'der'}).subarray(-32).toString('hex'))";

/**
 * The key command for a new key file in ~/.cascet (made readable only by you):
 * "agent.pem" for the buyer, "fee-payer.pem" for a seller's self-hosted
 * facilitator. `fileName` is a plain file name, so it needs no quoting.
 */
export function keygenCommand(fileName: string): string {
  if (!/^[A-Za-z0-9_-]+\.pem$/.test(fileName)) throw new Error(`not a plain .pem file name: ${fileName}`);
  return `mkdir -p -m 700 ~/.cascet && node -e "${KEYGEN_SCRIPT}" ~/.cascet/${fileName}`;
}

/** Step 1 of "Before you start", the same command as the README's "Try it" block. macOS and Linux; on Windows, WSL. */
export const KEYGEN_COMMAND = keygenCommand(DEFAULT_KEY_PATH.slice("~/.cascet/".length));

# Buyer guide: let your agent pay, within your limits

This guide is for people who want an AI agent to pay for MCP tools one call at a time, and
to stay in control of what it spends. It works on Casper testnet today. Mainnet is not open
yet and will start with invited design partners, paid in official Wrapped CSPR.

A few terms, explained once:

- **MCP host**: the app that runs your agent and starts its tools, such as Claude Code or
  Cursor.
- **Bridge**: `cascet connect`, a small program your MCP host starts. It passes the agent's
  tool calls to a paid gateway and signs each payment, but only within your limits.
- **Gateway**: the seller's server (`cascet wrap`). It answers a paid call with a price (an
  HTTP 402 answer, as the x402 protocol defines it), runs the tool, and has the payment
  settled on Casper.
- **Raw units**: a token's smallest unit. Wrapped CSPR (WCSPR) has 9 decimals, so
  1 WCSPR = 1000000000 raw units. Every amount you set is in raw units.

You need Node.js 22.12 or later (CI tests Node 24). It works on macOS and Linux; on Windows,
use WSL.

## Make a key

The agent pays from its own Casper key. Make a new one that holds only the agent's budget:

```sh
mkdir -p -m 700 ~/.cascet && node -e "const c=require('node:crypto'),f=require('node:fs');const{privateKey:k,publicKey:p}=c.generateKeyPairSync('ed25519');f.writeFileSync(process.argv[1],k.export({type:'pkcs8',format:'pem'}),{mode:0o600,flag:'wx'});console.log('public key: 01'+p.export({type:'spki',format:'der'}).subarray(-32).toString('hex'))" ~/.cascet/agent.pem
```

This uses only Node's built-in crypto. It writes an Ed25519 private key to
`~/.cascet/agent.pem`, readable only by you (mode 600), and prints the public key
(`01` followed by 64 hex characters). It never prints the private key, and it refuses to
overwrite a file that already exists. If `~/.cascet` existed before, check that only you can
open it: `ls -ld ~/.cascet` should show `drwx------`; if not, run `chmod 700 ~/.cascet`.

Casper identifies an account in token balances by its account hash. To see yours:

```sh
npx -y @cascet/cli@0.1.2 account-hash <your public key>
```

To use a Casper key you already have, point `CASCET_KEY_PATH` at its PEM file, and set
`CASCET_KEY_ALGO=secp256k1` if it is a secp256k1 key. A fresh key is safer: it can only lose
what you put on it.

## Fund it

- **Testnet:** [request test tokens](https://github.com/mericcintosun/CasCet/issues/new?template=testnet_tokens.yml)
  with your public key or account hash. The maintainer sends a small amount of official
  testnet Wrapped CSPR by hand. You need no CSPR for network fees: the facilitator that
  settles each payment pays them.
- **Mainnet:** not open yet; it will start with invited design partners. The exact route to
  get official Wrapped CSPR will be documented after the maintainer's rehearsal.

Fund the key with only what you are willing to let the agent spend. The token balance is the
hard ceiling, whatever the limits say.

| Token | Network | Contract package hash |
|---|---|---|
| Official Wrapped CSPR | testnet (`casper:casper-test`) | `3d80df21ba4ee4d66a2a1f60c32570dd5685e4b279f6538162a5fd1314847c1e` |
| Official Wrapped CSPR | mainnet (`casper:casper`) | `8df5d26790e18cf0404502c62ce5dc9025800ad6975c97466e20506c39c505b6` |
| CX402 (CasCet test token) | testnet only | `cb65a928f8e1b7ce172bddd075c10dd0de8bcfd9cf808c799fd409766a1735c3` |

The public test gateway accepts both testnet tokens. CX402 is a token CasCet deployed for its
own tests; it is not Wrapped CSPR.

## Set your four limits

`cascet connect` will not start until all four are set:

| Setting | What it allows | Format |
|---|---|---|
| `CASCET_ALLOWED_PAYTO` | the sellers the agent may pay | account hashes, `00` + 64 hex (or `account-hash-` + 64 hex), comma-separated |
| `CASCET_ALLOWED_ASSETS` | the tokens it may pay in | contract package hashes, 64 hex (a `hash-` prefix is fine), comma-separated |
| `CASCET_MAX_PER_CALL` | the largest single payment | a whole number of raw units |
| `CASCET_MAX_SESSION` | the most it may sign for in one session, per token | a whole number of raw units |

For the public test gateway the values are:

```sh
CASCET_ALLOWED_PAYTO=005a108dce38c8ea5846ee7090691d00ff0875a7cf7ef4a624ec4d24733221a107
CASCET_ALLOWED_ASSETS=3d80df21ba4ee4d66a2a1f60c32570dd5685e4b279f6538162a5fd1314847c1e
CASCET_MAX_PER_CALL=12000000000   # 12 WCSPR
CASCET_MAX_SESSION=60000000000    # 60 WCSPR
```

Its tools cost 5.85 or 11.7 test WCSPR per call, so 60 WCSPR covers 5 to 10 paid calls.

A gateway publishes its seller account and tokens at `/.well-known/x402.json` (the `payTo`
and `asset` fields), for example
<https://cascet.mericcintosun.com/.well-known/x402.json>. Check them against what the seller
tells you on a channel you trust before you allow them.

How the limits count:

- A session is one run of the bridge. It starts when your MCP host starts the bridge and
  ends when the host stops it. Each running bridge counts on its own: two Claude Code
  windows start two bridges, each with its own session total.
- A payment counts as soon as the bridge signs it, even if the seller never settles it, for
  example because the tool failed.
- The per-call limit is one number for every token you allow, each in its own raw units.
  The session total is kept per token.

Other settings:

| Setting | Meaning | Default |
|---|---|---|
| `CASCET_KEY_PATH` | the key file; use an absolute path in MCP host configs | required |
| `CASCET_KEY_ALGO` | `ed25519` or `secp256k1` | `ed25519` |
| `CASCET_NETWORK` | networks to pay on, comma-separated | `casper:casper-test` |
| `CASCET_PREFER_STYLES` | which payment style to prefer when a gateway offers several tokens: `cep3009-value` (official Wrapped CSPR) or `legacy-amount` (CX402) | the gateway's order |
| `CASCET_TIMEOUT_MS` | deadline per call, in milliseconds; a paid call waits for the payment to settle on chain | `200000` |
| `CASCET_TOOL_PINS` | where the bridge keeps the fingerprints of the tools it has seen | `~/.cascet/tool-pins.json` |

Every setting and flag is listed in [`packages/cli/README.md`](../packages/cli/README.md).
[The setup page](https://cascet.vercel.app/connect?preset=public-test) builds the full
command or JSON for you, in your browser. It starts at 1 WCSPR per call, so your first call
is refused; raise the limit to 12 WCSPR (12000000000) to pay.

## Add the bridge to your MCP host

### Claude Code

```sh
claude mcp add cascet \
  -e CASCET_KEY_PATH=$HOME/.cascet/agent.pem \
  -e CASCET_NETWORK=casper:casper-test \
  -e CASCET_ALLOWED_PAYTO=005a108dce38c8ea5846ee7090691d00ff0875a7cf7ef4a624ec4d24733221a107 \
  -e CASCET_ALLOWED_ASSETS=3d80df21ba4ee4d66a2a1f60c32570dd5685e4b279f6538162a5fd1314847c1e \
  -e CASCET_MAX_PER_CALL=12000000000 \
  -e CASCET_MAX_SESSION=60000000000 \
  -- npx -y @cascet/cli@0.1.2 connect https://cascet.mericcintosun.com/mcp
```

`claude mcp add` saves the server for the folder you run it in, so start `claude` there. Add
`--scope user` after `claude mcp add` to use it in every folder. To change a limit, run
`claude mcp remove cascet` and add it again. Inside Claude Code, `/mcp` shows whether the
bridge is connected.

### Cursor

Put this in `~/.cursor/mcp.json` (every project) or `.cursor/mcp.json` (one project). The
bridge does not expand `~`, so write the key's full path (`echo $HOME` prints your home
folder):

```json
{
  "mcpServers": {
    "cascet": {
      "command": "npx",
      "args": ["-y", "@cascet/cli@0.1.2", "connect", "https://cascet.mericcintosun.com/mcp"],
      "env": {
        "CASCET_KEY_PATH": "/home/you/.cascet/agent.pem",
        "CASCET_NETWORK": "casper:casper-test",
        "CASCET_ALLOWED_PAYTO": "005a108dce38c8ea5846ee7090691d00ff0875a7cf7ef4a624ec4d24733221a107",
        "CASCET_ALLOWED_ASSETS": "3d80df21ba4ee4d66a2a1f60c32570dd5685e4b279f6538162a5fd1314847c1e",
        "CASCET_MAX_PER_CALL": "12000000000",
        "CASCET_MAX_SESSION": "60000000000"
      }
    }
  }
}
```

### Other MCP hosts

Hosts that start local (stdio) MCP servers, such as Claude Desktop with its
`claude_desktop_config.json`, use the same `mcpServers` shape. Your host's documentation
says where the file lives.

## Keep the key away from the agent

The limits live in the bridge. An agent that can read the key file can sign payments
itself, with no limits at all. An agent that can edit your MCP host's settings can raise its
own limits. So:

1. Keep the key outside every project folder, in `~/.cascet/` and not in a repository.
   The key file should be mode 600 and its folder mode 700.
2. Fund the key with about one session's budget, and top it up when you need to.
3. In Claude Code, deny the agent's file tools on the key folder and turn on the sandbox for
   shell commands. Merge this into `~/.claude/settings.json`:

   ```json
   {
     "permissions": {
       "deny": ["Read(~/.cascet/**)", "Edit(~/.cascet/**)"]
     },
     "sandbox": {
       "enabled": true,
       "allowUnsandboxedCommands": false
     }
   }
   ```

   The deny rules stop Claude's Read and Edit tools, and Claude Code adds the same paths to
   the sandbox's read and write deny lists, so a sandboxed shell command cannot read the key
   either. `allowUnsandboxedCommands: false` stops Claude from retrying a blocked command
   outside the sandbox. The sandbox is off by default and runs on macOS, Linux and WSL2;
   run `/sandbox` to check it. The bridge is an MCP server, and those run outside the
   sandbox, so it can still read the key. See
   [Claude Code sandboxing](https://code.claude.com/docs/en/sandboxing).
4. Or run the bridge as another OS user. A separate account owns the key and runs the
   bridge, for example through a sudo rule that lets your user start only that one command.
   Then nothing that runs as you, the agent included, can read the key. This is the
   strongest setup, and the most work.
5. In Cursor, do not rely on ignore files. `.cursorignore` keeps files away from the agent's
   file tools, but Cursor's documentation says the terminal and MCP tools the agent uses
   are not blocked by it. Keep the key out of the project, and review terminal commands
   before they run.
6. Do not approve changes to `~/.claude.json`, `~/.claude/settings.json`, `.mcp.json` or
   `~/.cursor/mcp.json` that you did not ask for. That is where the limits are set.

## What the limits do, and do not do

They do:

- refuse to sign for a seller outside `CASCET_ALLOWED_PAYTO`, a token outside
  `CASCET_ALLOWED_ASSETS`, a price above `CASCET_MAX_PER_CALL`, or a payment that would
  take this session's total for that token above `CASCET_MAX_SESSION`;
- refuse to pay on a network you did not list in `CASCET_NETWORK`, and refuse a signed
  payment that would stay valid for more than 15 minutes;
- refuse to talk to a remote gateway over plain `http://`;
- hold back a tool whose definition changed since the bridge first saw it, or that appeared
  later. The bridge withholds it from the agent, will not call or pay for it, and prints the
  new text and its sha256 to its log. After you read it, you accept that exact version by
  starting the bridge once with `--accept-tool-changes=<sha256>`, as
  [When a tool is held back](#when-a-tool-is-held-back) shows. The fingerprint covers the
  tool's name, title, description, input and output schemas, and annotations, but not its
  price. A CasCet gateway ends each paid tool's description with a price note, such as
  `[PAID: $0.01 per call via x402/Casper]`, and the bridge leaves that price out, so a new
  price alone does not hold the tool back. Every price is still checked against your limits.

They do not:

- run on chain. The bridge on your machine enforces them, not a contract.
- survive a restart. The session total starts again at zero when the bridge restarts.
- protect the key. Anything that can read the key file can pay without limits.
- judge what a tool returns. A payment that settles is final; there are no refunds or
  disputes.
- cover payments made any other way than through this bridge.

When a limit refuses a payment, nothing is signed. The agent gets an error that names the
reason, and the bridge also writes it to its log (standard error).

## When a tool is held back

When a seller changes a tool, for example its description or its inputs, the bridge holds
that tool back. The agent sees only a note that the tool is quarantined, and the bridge will
not call it or pay for it. To review the change and accept it:

1. Run the bridge once in a terminal, with the same settings and gateway URL as in your MCP
   host (including `CASCET_TOOL_PINS`, if you set it there), and send it one request for
   the tool list. For the public test gateway:

   ```sh
   echo '{"jsonrpc":"2.0","id":1,"method":"tools/list"}' | \
     CASCET_KEY_PATH=$HOME/.cascet/agent.pem \
     CASCET_NETWORK=casper:casper-test \
     CASCET_ALLOWED_PAYTO=005a108dce38c8ea5846ee7090691d00ff0875a7cf7ef4a624ec4d24733221a107 \
     CASCET_ALLOWED_ASSETS=3d80df21ba4ee4d66a2a1f60c32570dd5685e4b279f6538162a5fd1314847c1e \
     CASCET_MAX_PER_CALL=12000000000 \
     CASCET_MAX_SESSION=60000000000 \
     npx -y @cascet/cli@0.1.2 connect https://cascet.mericcintosun.com/mcp > /dev/null
   ```

   The bridge signs nothing for this. Its log shows the old and the new text of each tool
   it holds back, and the exact flag that accepts it: `--accept-tool-changes=<sha256>`.
2. If you trust the new text, run the same command again with that flag added after the
   gateway URL. The bridge saves the new version in its pin file (`~/.cascet/tool-pins.json`
   unless you set `CASCET_TOOL_PINS`) and says that you can remove the flag.
3. Restart the bridge in your MCP host, so that it reads the pin file again. In Claude Code,
   reconnect `cascet` from `/mcp`, or restart `claude`. In other hosts, restart the host.

The flag accepts only the versions it names: any other change stays held back, even while
the flag is set. The steps use a terminal because the bridge writes its log to standard
error, and MCP hosts differ in where they show that output.

## Pay from your own x402 client

A CasCet gateway also serves each paid tool at `POST /tools/<tool name>`, with the tool's
arguments as a JSON body, for plain x402 HTTP clients. The standard TypeScript client
(`@x402/core` and `@x402/casper`, version 2.33) pays only in a network's default token
unless you opt in to others, so by default it skips a gateway that offers Wrapped CSPR.
Opt in like this, with a cap in raw units:

```ts
client.setSpendControls({
  allowedAssets: [
    {
      network: "casper:casper-test",
      asset: "3d80df21ba4ee4d66a2a1f60c32570dd5685e4b279f6538162a5fd1314847c1e", // official testnet Wrapped CSPR
      maxAmountPerPayment: "12000000000", // 12 WCSPR
    },
  ],
});
```

The four limits above live in `cascet connect`. With your own client, its spend controls are
your only limits: in version 2.33 they cap each payment and list the tokens, but they do not
limit sellers or a session total, and they do not pin tool definitions.

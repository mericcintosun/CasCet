# CasCet documentation

Start with the part that matches what you want to do. [How CasCet works](architecture.md)
explains the parts and how a paid call flows through them.

## Use it as a buyer

- [Buyer guide](buyers.md): make a key, fund it, set your four limits, add the bridge to
  Claude Code, Cursor or another MCP host, and keep the key away from the agent.
- [Setup page](https://cascet.vercel.app/connect?preset=public-test): builds the setup for
  the public test gateway in your browser.
- [`cascet` CLI reference](../packages/cli/README.md): every setting and flag.

## Sell tools

- [Seller guide (testnet)](sellers.md): wrap an MCP server, price its tools, and get paid.
- [Wrap a third-party MCP server](../examples/wrap-third-party/README.md): the whole loop on
  testnet with your own keys.
- [Gateway reference](../packages/gateway/README.md): the gateway library and its config.
- [Become a design partner](https://cascet.vercel.app/sell#apply): mainnet is planned for
  January 2027 with invited design partners.

## Run a facilitator

- [CasCet's own facilitator on testnet](sellers.md#run-the-self-hosted-facilitator).
- [Facilitator operations](mainnet-readiness.md#3-facilitator-operations-mainnet): its
  settings, keys and state file on mainnet.

## Contribute

- [CONTRIBUTING.md](../CONTRIBUTING.md): build, test, open a pull request, and the
  maintainer demos.
- [Testing playbook](testing-playbook.md): step-by-step checks and what each one proves.

## Security

- [SECURITY.md](../SECURITY.md): how to report a vulnerability, and the supported versions.
- [Mainnet readiness](mainnet-readiness.md): the state of the internal review, what the code
  enforces, and how the keys are set up.
- [Contract specification](audit-scope.md): what CasCet's contracts do and who can do what.
  It is written as an audit scope. CasCet has had an internal security review only; it is
  not externally audited, and no external audit is planned.

## On-chain record

- [On-chain addresses](onchain.md): CasCet's contracts and sample transactions on mainnet
  and testnet.

## Specification

- [Paid MCP over x402](x402-mcp-spec.md): a draft proposal for prices in `tools/list`,
  payment in `tools/call`, and parent links for cascades.

## Archive

Written for the Casper Agentic Buildathon in July 2026 and kept for the record in
[`archive/buildathon-2026/`](archive/buildathon-2026/). They are not updated and may be out of
date.

- [BUIDL details](archive/buildathon-2026/buidl-details.md) and
  [BUIDL page](archive/buildathon-2026/buidl-page.md)
- [Submission pack](archive/buildathon-2026/submission.md)
- [Final round plan](archive/buildathon-2026/final-round-plan.md)
- [YouTube demo](archive/buildathon-2026/youtube.md)
- [Launch kit](archive/buildathon-2026/launch-kit.md)
- [Discord setup and MCP handoff](archive/buildathon-2026/discord-mcp-handoff.md). CasCet has
  no Discord or Telegram community.
- [Decision log](archive/buildathon-2026/decisions.md): the July 2026 design decisions. Its
  positioning entries are retired.

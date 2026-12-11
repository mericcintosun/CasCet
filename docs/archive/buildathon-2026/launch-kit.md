> Historical (July 2026). Kept for the record; it does not describe CasCet today.

# CasCet — launch & social kit

Everything Meriç needs to put CasCet's socials "in place" (a scored Buildathon
criterion). Create the accounts with the handles below, paste the copy, wire the
final URLs into `apps/dashboard/app/page.tsx` (the `SOCIALS` object) and the
README badges.

## Handles (live)

| Platform | Handle | Status | URL |
|---|---|---|---|
| X (Twitter) | `@cascet_xyz` | live | `https://x.com/cascet_xyz` |
| GitHub | `mericcintosun/CasCet` | live | `https://github.com/mericcintosun/CasCet` |
| Support | GitHub issues | live | `https://github.com/mericcintosun/CasCet/issues` |
| Discord | server "CasCet" | no public invite (the old one expired) | — |
| Telegram | — | not planned | — |

> X and GitHub are linked from the README and this kit, and questions and
> support go to GitHub issues. The site's `SOCIALS` object in
> `apps/dashboard/app/page.tsx` (footer + CTA) must not link Discord until there
> is a working invite. If the Discord server reopens, create a non-expiring
> invite and add it to the README, `SOCIALS` and this kit in the same change;
> [docs/discord-mcp-handoff.md](discord-mcp-handoff.md) describes the server
> setup.

## Brand basics (already in `apps/dashboard/public/`)

- **Logo / avatar:** `apps/dashboard/public/logo.png` (1024×1024) — use as the profile picture on all platforms.
- **Banner / OG:** `og.png` (1200×630) — use as the X header and link-preview image.
- **Accent:** acid-lime `#C6F94E` · **Secondary:** teal `#2DE0C0` · **BG:** near-black `#0B0D12`.
- **Voice:** technical, precise, a little irreverent. Lowercase-friendly. Mono for code/numbers.

## X (Twitter)

**Bio (160 chars):**
> Let your AI agent pay, without losing control. Pay-per-call MCP tools on Casper over x402, within spending limits you set.

**Location:** `Casper` · **Link:** https://cascet.vercel.app

**Pinned launch thread:**

1/ AI agents reach the world through MCP tools. Thousands of them. Almost all free — because nobody could charge an autonomous agent per call.

We built CasCet: the monetization layer for MCP on Casper. 🧵

2/ x402 (HTTP 402) fixed paying for one request. But every x402 tool is a point-to-point vending machine.

Real agent work composes: a "portfolio analysis" tool internally buys a price feed and an RWA feed — each a paid service. Nobody was settling those payment *chains*.

3/ CasCet does three things:
• wrap any MCP server → priced per tool over x402
• connect any agent → pays under a budget
• cascade → multi-hop payments, linked parent→child, settled on Casper

4/ The headline is a new primitive: budget-bounded cascades.

An agent opens a cascade with ONE deposit that caps the whole call tree. Our CascadeController contract pays each hop out of it and rejects any hop that would overspend — enforcement by construction, on-chain. (A standalone primitive today; wiring it into the gateway is next.)

5/ Plus recursive attribution: a share of a child hop's earnings flows *up* to the parent's payee. The payment graph IS the revenue-sharing graph.

Verified end-to-end on Casper mainnet — including an over-budget hop rejected on-chain.

6/ And it's autonomous: Claude reads the paid tools' prices, decides what to buy for a DeFi/RWA goal, pays x402 per call under budget, and cites the data it bought.

7/ Live on Casper mainnet and testnet. Real x402 settlement, no mock. Live dashboard + an interactive cascade playground.

Built for the Casper Agentic Buildathon 2026.

Code 👉 github.com/mericcintosun/CasCet
Try it 👉 https://cascet.vercel.app

**A few standalone posts to schedule:**
- "an over-budget payment, rejected *on-chain* by the contract, not by trusting a gateway 👇" + the playground `BudgetExceeded` clip.
- "watch an AI agent price paid tools, buy only what it needs, and pay per call under a budget:" + the agent demo clip.
- "the cascade playground is live — drag the sliders, watch recursive attribution flow up the tree:" + link.

## Telegram (not planned)

> Kept for reference only — CasCet is not launching a Telegram channel.

**Name:** CasCet
**Description:**
> CasCet — the monetization layer for MCP on Casper. Per-tool x402 micropayments with composable, budget-bounded agent-to-agent payment chains. Payments that cascade.
> GitHub: github.com/mericcintosun/CasCet

**Pinned message:** the site URL + the one-line pitch + "questions welcome."

## Discord (no public invite)

**Server name:** CasCet. The public invite expired and is no longer linked
anywhere; questions and support go to GitHub issues. The layout below is kept for
reference, for when the server reopens with a non-expiring invite.

The whole server (roles, channels, welcome, onboarding, pinned content, a Demo Day
event) is built by a one-command script — [`tools/discord`](../../../tools/discord).
Create a bot, run `pnpm --filter @cascet/discord-setup setup`. Structure:

- **INFORMATION** (read-only): `#welcome` · `#announcements` · `#roadmap`
- **COMMUNITY:** `#general` · `#introductions` · `#showcase` · `#off-topic`
- **BUILD:** `#dev` · `#x402-and-mcp` · `#contracts` · `#support` · `#feedback`
- **GITHUB:** `#git-feed` (webhook) · **VOICE:** `Community` · `Pair Programming`
- **Roles:** Core Team · Contributor · Builder · topic roles x402 / MCP / Casper / DeFi-RWA

**Welcome / #announcements first message:**
> Welcome to CasCet — Stripe for MCP on Casper, with cascading agent-to-agent payments settled on-chain. Repo: github.com/mericcintosun/CasCet · Site: https://cascet.vercel.app. Say hi in #general.

## Wiring the real URLs (after accounts exist)

1. `apps/dashboard/app/page.tsx` → update the `SOCIALS` object (footer + CTA use it).
2. `README.md` → the socials line under the title.
3. `docs/submission.md` and `docs/buidl-page.md` → list the live social links for the judges.

Never link an invite or account that does not resolve; check it before every
release.

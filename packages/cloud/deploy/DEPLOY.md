# Deploying CasCet Cloud (testnet) — steps for the owner

CasCet Cloud runs as one process, `cascet-cloud`, on 127.0.0.1:4600, next to the existing facilitator
(127.0.0.1:4501) and the public gateway. It is testnet only. It never holds a private key: the config has no
key fields, the revenue account is an account hash, and no mainnet key ever goes on the VPS.

Everything here is run by the owner on the VPS, as root. Placeholders look like `<THIS>`.

## 0. Before you start

- **Node 24 is required** (`node:sqlite`): `node --version` must print `v24.x`. If it does not, install
  Node 24 first; the service will not start on older versions.
- Back up `/etc/caddy/Caddyfile` and note `systemctl status` of the services already running.
- Do not route `/pay/*` until you have set prices and opened sales (step 7).

## 1. A separate user and folders

```sh
useradd --system --home-dir /var/lib/cascet-cloud --shell /usr/sbin/nologin cascet-cloud
install -d -o root -g root -m 0755 /opt/cascet-cloud
install -d -o root -g cascet-cloud -m 0750 /etc/cascet-cloud
install -d -o cascet-cloud -g cascet-cloud -m 0700 /var/backups/cascet-cloud
```

`/var/lib/cascet-cloud` (the data) is created by systemd (`StateDirectory=`), mode 0700.

## 2. Code

```sh
git clone <REPO_URL> /opt/cascet-cloud/app
cd /opt/cascet-cloud/app && git checkout <RELEASE_TAG_OR_COMMIT>
corepack enable && pnpm install --frozen-lockfile && pnpm build
chown -R root:root /opt/cascet-cloud/app && chmod -R go-w /opt/cascet-cloud/app
```

The code stays root-owned and read-only for the service user.

## 3. The KEK (key-encryption key for hosted-gateway secrets)

The KEK is kept encrypted by systemd and handed only to the service. The plain file lives a few seconds in
memory-backed `/run`:

```sh
install -d -m 0700 /run/cascet-kek
node /opt/cascet-cloud/app/packages/cloud/dist/bin.js kek-init /run/cascet-kek/kek
systemd-creds encrypt --name=kek /run/cascet-kek/kek /etc/cascet-cloud/kek.cred
shred -u /run/cascet-kek/kek && rmdir /run/cascet-kek
chmod 0600 /etc/cascet-cloud/kek.cred
```

The backup never contains the KEK. If the VPS is lost, hosted-gateway secrets cannot be restored on a new
machine; sellers set them again (`cascet cloud gateway secret set ...`). Everything else (accounts, payments,
ledger, orders, receipts) comes back from the backup.

## 4. Config

```sh
cp /opt/cascet-cloud/app/packages/cloud/deploy/cloud.testnet.example.json /etc/cascet-cloud/cloud.json
chown root:cascet-cloud /etc/cascet-cloud/cloud.json && chmod 0640 /etc/cascet-cloud/cloud.json
```

Fill in every `<PLACEHOLDER>`:
- `publicOrigin`: `https://<PUBLIC_HOSTNAME>` (the hostname Caddy serves).
- `adminPublicKeys`: your admin public key (`cascet cloud whoami --key=<pem>` on your laptop prints it).
- `revenue.payTo`: `00` + the account hash of CasCet's testnet revenue account. Only the hash goes here.
- `assets.wcspr`: the WCSPR per USD rate and the time you set it (`rateSetAt`). `rateMaxAgeHours` defaults
  to 24: while sales are open or hosted gateways run, **refresh the rate at least once a day** (edit
  `tokensPerUsd` and `rateSetAt`, then `systemctl restart cascet-cloud`). With a stale rate, plan purchases
  and paid calls on hosted gateways stop (503, nothing charged) instead of using an old price.
- `hosted.ownHostnames`: this server's hostname.
- `hosted.blockedIps`: **both** of this server's public addresses, `<VPS_PUBLIC_IPV4>` and `<VPS_PUBLIC_IPV6>`
  (`ip -4 addr` / `ip -6 addr show scope global`). This list, not the hostname check, is what stops an
  upstream name that resolves to this server. CIDR ranges are accepted. The service refuses to start with
  hosted gateways on and no IPv4 entry, or with a public IPv6 address on the machine and no IPv6 entry.
- `hosted.tenantHost`: keep `127.0.0.2` (the in-process billing and tenant gateways listen there; the egress
  rules allow only it). Check with `ss -ltn` that nothing else listens on 127.0.0.2.
- `hosted.dnsServers`: keep `["127.0.0.53"]` (systemd-resolved; lookups do not use the libuv thread pool).

Keep `billing.salesOpen: false`, `hosted.enabled: false`, `teams.enabled: false` and `usageFee.enabled: false`
until you decide otherwise. A facilitator API key, if one is needed, goes in the config only as `"${NAME}"`,
with the value in `/etc/cascet-cloud/cloud.env` (root:root, 0600).

Hosted-gateway secrets are encrypted per gateway. Deleting a gateway destroys its key in the live database,
but sealed backups made before the delete still hold the encrypted secret until those backups expire (at
most 8 weeks with the timer's retention). Tell sellers to rotate a secret if that matters to them.

## 5. Facilitator allowlist for hosted gateways

The facilitator settles only to accounts on its allowlist (`CASCET_SELLER_ACCOUNT_HASH` in its env file).
Add CasCet's revenue account hash now. For every hosted gateway you approve later, add that gateway's payTo
account hash too, then `systemctl restart cascet-facilitator`. A hosted gateway whose payTo is not on the
list cannot settle.

## 6. systemd units and egress rules

```sh
cd /opt/cascet-cloud/app/packages/cloud/deploy
cp cascet-cloud.service cascet-cloud-backup.service cascet-cloud-backup.timer /etc/systemd/system/
```

- In `cascet-cloud-backup.service`, replace `<OWNER_X25519_PUBLIC_KEY_HEX>` with the public key printed by
  `node packages/cloud/dist/bin.js backup --keygen --identity=<file>`, run **on your laptop**. The identity
  file stays with you, never on the VPS.
- Egress: replace `<VPS_PUBLIC_IPV4>` / `<VPS_PUBLIC_IPV6>` in `nftables-cascet-cloud.nft`, check with
  `nft -c -f nftables-cascet-cloud.nft`, load with `nft -f ...`, and include it from `/etc/nftables.conf`.

```sh
systemctl daemon-reload
systemctl enable --now cascet-cloud
curl -s http://127.0.0.1:4600/health
systemctl enable --now cascet-cloud-backup.timer
systemctl start cascet-cloud-backup.service && journalctl -u cascet-cloud-backup -n 20
```

## 7. Caddy

Paste `Caddyfile.snippet` inside the existing site block, and its `servers` timeouts into the global options
block at the top of the Caddyfile, then `caddy validate --config /etc/caddy/Caddyfile` and
`systemctl reload caddy`. It routes `/v1/*` and `/g/*` only, with a 1 MB body limit, a 30 s limit for reading
a request body and a 200 s limit for the service's answer.

Rate limits count per client address, IPv6 per /64 (and per account or agent key after sign-in). Sign-in
(challenge and verify together) allows 20 requests a minute per address, and on top of that 200 a minute per
network (IPv4 /24, IPv6 /48): neighbours in one ISP delegation keep their own budget, and a host rotating /64s
inside its allocation still has one ceiling. Requests refused per address do not count against the network.
Each limiter tracks up to 100,000 clients and, when full, forgets the one seen least recently, so a newcomer is
never refused for that. Open sign-in challenges are capped per network (IPv4 /24, IPv6 /48) and in all; a new
one pushes out the oldest, so one network cannot block sign-in for everybody. Used agent request nonces are
kept per agent key (600) and in all (100,000) the same way: a new one pushes out the oldest, so agent requests
never answer 503 because the table is full. The service trusts only the
loopback hop, Caddy, and takes the client address Caddy passes in `X-Forwarded-For`; Caddy replaces any value a
client sends there. Keep Caddy the first hop: behind a CDN or another proxy in front of Caddy, every visitor would
arrive from that proxy's few addresses and share their limits. Such a setup needs Caddy's `trusted_proxies` and
a matching `TRUST_PROXY` in `packages/cloud/src/server.ts` first.

**Do not route `/pay/*` until prices are set** and you have turned on `billing.salesOpen`. The snippet keeps
it commented out.

## 8. Checks after deploy

```sh
node /opt/cascet-cloud/app/packages/cloud/dist/bin.js ledger-verify --config=/etc/cascet-cloud/cloud.json
```

From your laptop: `cascet cloud login --url=https://<PUBLIC_HOSTNAME> --key=<admin pem>`, then
`cascet cloud admin accounts` and `cascet cloud admin ledger-verify`.

## 9. Monthly restore drill (on your laptop)

Copy one backup folder from `/var/backups/cascet-cloud/` to your laptop, then:

```sh
node packages/cloud/dist/bin.js backup --restore-check --in=<copied folder> --identity=<your identity file>
```

It decrypts into a temporary empty folder, checks every sha256, the database integrity and the ledger chain,
and prints `restore check ok`. Keep the previous drill's `manifest.json` and pass it with
`--previous=<that manifest.json>`: the check then also refuses a ledger that no longer contains the older
backup's last entry unchanged (a rewritten chain). The ledger hash chain has no key, so this older copy of
its head, kept off the VPS, is what makes a rewrite visible.

## Updating

```sh
cd /opt/cascet-cloud/app && git fetch && git checkout <NEW_TAG_OR_COMMIT>
pnpm install --frozen-lockfile && pnpm build
systemctl restart cascet-cloud     # waits up to 210 s for paid calls in flight
```

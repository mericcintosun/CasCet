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
- `assets.wcspr`: the WCSPR per USD rate and the time you set it (`rateSetAt`); refresh it within
  `rateMaxAgeHours`, or plan purchases stop.
- `hosted.ownHostnames` / `hosted.blockedIps`: this server's hostname and public IP.

Keep `billing.salesOpen: false`, `hosted.enabled: false`, `teams.enabled: false` and `usageFee.enabled: false`
until you decide otherwise. A facilitator API key, if one is needed, goes in the config only as `"${NAME}"`,
with the value in `/etc/cascet-cloud/cloud.env` (root:root, 0600).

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

Paste `Caddyfile.snippet` inside the existing site block, then `caddy validate --config /etc/caddy/Caddyfile`
and `systemctl reload caddy`. It routes `/v1/*` and `/g/*` only, with a 1 MB body limit.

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
and prints `restore check ok`.

## Updating

```sh
cd /opt/cascet-cloud/app && git fetch && git checkout <NEW_TAG_OR_COMMIT>
pnpm install --frozen-lockfile && pnpm build
systemctl restart cascet-cloud     # waits up to 210 s for paid calls in flight
```

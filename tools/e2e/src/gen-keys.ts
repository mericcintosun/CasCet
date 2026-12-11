import { mkdirSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";
import { pathToFileURL } from "node:url";
import casperSdk from "casper-js-sdk";

const { PrivateKey, KeyAlgorithm } = casperSdk;

/**
 * Generate throwaway ed25519 wallets for the local demo:
 *  - agent: the root buyer (plays "Claude's wallet")
 *  - analyst: portfolio-analyst server's wallet (buys data downstream)
 *  - seller-data / seller-analyst: payees for the two gateways
 *
 *   pnpm --filter @cascet/e2e gen-keys   (writes tools/e2e/keys/<name>.pem and <name>.pub)
 */
export const DEMO_KEY_NAMES: readonly string[] = ["agent", "analyst", "seller-data", "seller-analyst"];

export interface DemoKeyResult {
  name: string;
  /** Public key (hex) of the key written by this call; absent when an existing key was kept. */
  publicKeyHex?: string;
}

/**
 * Write `<name>.pem` (secret key) and `<name>.pub` (public key hex) into `dir`
 * for each name. The secret key file is created exclusively with mode 600
 * (flag "wx"): when it already exists, it is kept as it is and the name is
 * skipped. There is no separate existence check, so no other process can put
 * a file in place between a check and the write.
 */
export function generateDemoKeys(dir: string, names: readonly string[] = DEMO_KEY_NAMES): DemoKeyResult[] {
  mkdirSync(dir, { recursive: true });
  return names.map(name => {
    const pemPath = resolve(dir, `${name}.pem`);
    const key = PrivateKey.generate(KeyAlgorithm.ED25519);
    try {
      writeFileSync(pemPath, key.toPem(), { mode: 0o600, flag: "wx" });
    } catch (err) {
      const code = (err as NodeJS.ErrnoException).code;
      if (code === "EEXIST") return { name };
      throw new Error(`cannot create the key file ${pemPath} (${code ?? "error"}); check that ${dir} is writable and run gen-keys again`);
    }
    const publicKeyHex = key.publicKey.toHex();
    // Public data only. Replaces a leftover .pub, so it always matches the new secret key.
    writeFileSync(resolve(dir, `${name}.pub`), publicKeyHex);
    return { name, publicKeyHex };
  });
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  try {
    for (const { name, publicKeyHex } of generateDemoKeys(resolve(import.meta.dirname, "../keys"))) {
      console.log(publicKeyHex === undefined ? `skip ${name} (exists)` : `✅ ${name}: ${publicKeyHex}`);
    }
  } catch (err) {
    console.error(`gen-keys: ${err instanceof Error ? err.message : String(err)}`);
    process.exitCode = 1;
  }
}

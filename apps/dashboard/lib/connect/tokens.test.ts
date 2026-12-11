import { test } from "node:test";
import assert from "node:assert/strict";
import { KNOWN_CEP3009_ASSETS } from "@cascet/core";
import { CONNECT_NETWORKS } from "./config";
import { MAINNET_TOKEN_NOTE, tokenSuggestions } from "./tokens";
import { GATEWAYS, OFFICIAL_WCSPR, TOKEN_LABELS } from "../gateways/registry";
import { BANNED_PHRASES } from "../site/constants";

test("the Tokens hint is the official Wrapped CSPR of @cascet/core on each network, labelled for mainnet", () => {
  const s = tokenSuggestions();
  assert.deepEqual(s.testnet, [
    { hash: "3d80df21ba4ee4d66a2a1f60c32570dd5685e4b279f6538162a5fd1314847c1e", label: TOKEN_LABELS.wcsprTestnet, note: null },
  ]);
  assert.deepEqual(s.mainnet, [
    { hash: "8df5d26790e18cf0404502c62ce5dc9025800ad6975c97466e20506c39c505b6", label: TOKEN_LABELS.wcsprMainnet, note: "pilot only, not yet proven" },
  ]);
  assert.equal(MAINNET_TOKEN_NOTE, "pilot only, not yet proven");
  for (const network of ["testnet", "mainnet"] as const) {
    const id = CONNECT_NETWORKS[network].id;
    for (const t of s[network]) {
      assert.ok(KNOWN_CEP3009_ASSETS[id]!.includes(t.hash), `${network}: from KNOWN_CEP3009_ASSETS`);
      assert.equal(t.hash, OFFICIAL_WCSPR[id], `${network}: the official token`);
    }
  }
});

test("the Tokens hint never suggests CasCet's own tokens or a banned phrase", () => {
  const cascet = GATEWAYS.flatMap((g) => g.assets.filter((a) => a.issuer === "cascet-test").map((a) => a.hash));
  assert.ok(cascet.length > 0, "the registry lists CasCet's test token");
  const text = JSON.stringify(tokenSuggestions()).toLowerCase();
  for (const hash of cascet) assert.ok(!text.includes(hash), hash);
  for (const phrase of BANNED_PHRASES) assert.ok(!text.includes(phrase.toLowerCase()), phrase);
});

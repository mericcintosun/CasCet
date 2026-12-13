import { createHash, randomBytes } from "node:crypto";
import casperSdk from "casper-js-sdk";
import { canonicalJson } from "./tool-pins.js";

/**
 * CasCet Cloud signed texts (sign-in, agent requests, team policies, approval
 * grants). The signer always builds the text itself from checked fields; it
 * never signs bytes a server handed it. Each text starts with its own first
 * line ("CasCet ..."), and signing prepends "Casper Message:\n" (as Casper
 * Wallet's signMessage does), so no text here can ever be an x402 payment
 * signature (those sign a raw 32-byte digest with no prefix).
 */

const { KeyAlgorithm, PrivateKey, PublicKey } = casperSdk;

export const CASPER_MESSAGE_PREFIX = "Casper Message:\n";
export const SIGN_IN_TITLE = "CasCet Cloud sign-in v1";
export const AGENT_REQUEST_TITLE = "CasCet agent request v1";
export const TEAM_POLICY_TITLE = "CasCet team policy v1";
export const GRANT_TITLE = "CasCet approval grant v1";
/** Proof that the holder of a payTo account lets a CasCet Cloud account host a gateway paying it. */
export const PAYTO_CLAIM_TITLE = "CasCet payTo claim v1";
export const SIGN_IN_NOTICE = "This signature does not move funds or authorize any payment.";

export type CloudKeyAlgorithm = "ed25519" | "secp256k1";

export interface SignInFields {
  origin: string;
  network: string;
  publicKey: string;
  nonce: string;
  issued: string;
  expires: string;
}

export interface AgentRequestFields {
  origin: string;
  team: string;
  agent: string;
  method: string;
  /** Path including the query string, exactly as sent. */
  path: string;
  bodySha256: string;
  time: string;
  nonce: string;
}

export interface TeamPolicyTextFields {
  origin: string;
  team: string;
  version: number;
  expires: string;
  policySha256: string;
}

export interface GrantV1 {
  type: "cascet.grant";
  v: 1;
  origin: string;
  team: string;
  grant: string;
  approval: string;
  agent: string;
  gateway: string;
  tool: string;
  payTo: string;
  asset: string;
  network: string;
  maxAmountRaw: string;
  uses: number;
  validUntil: string;
}

/** Team policy document v1, signed by a team admin key and enforced by bridges (design §8.1). */
export interface TeamPolicyV1 {
  type: "cascet.team-policy";
  v: 1;
  team: string;
  origin: string;
  version: number;
  issuedAt: string;
  expiresAt: string;
  statusMaxAgeSeconds: number;
  maxStalenessSeconds: number;
  networks: string[];
  allowedPayTo: string[];
  allowedAssets: string[];
  maxPerCallRaw: Record<string, string>;
  maxPerDayRaw?: Record<string, string>;
  maxPerMonthRaw?: Record<string, string>;
  approvalAboveRaw?: Record<string, string>;
  agents?: Record<string, { label?: string; maxPerDayRaw?: Record<string, string> }>;
  admins: string[];
  approvers: string[];
}

function lines(title: string, fields: Array<[string, string | number]>): string {
  const out = [title];
  for (const [key, raw] of fields) {
    const value = String(raw);
    if (value === "") throw new Error(`signed text field "${key}" is empty`);
    if (/[\r\n]/.test(value)) throw new Error(`signed text field "${key}" contains a line break`);
    out.push(`${key}: ${value}`);
  }
  return out.join("\n");
}

export function signInText(f: SignInFields): string {
  const body = lines(SIGN_IN_TITLE, [
    ["origin", f.origin],
    ["network", f.network],
    ["public key", f.publicKey],
    ["nonce", f.nonce],
    ["issued", f.issued],
    ["expires", f.expires],
  ]);
  return `${body}\n${SIGN_IN_NOTICE}`;
}

export interface PayToClaimFields {
  origin: string;
  network: string;
  /** The payee account hash ("00" + 64 hex). */
  payTo: string;
  /** The CasCet Cloud account allowed to host a gateway that pays it. */
  accountId: string;
  /** A sign-in challenge nonce issued to the payTo key (single use). */
  nonce: string;
}

export function payToClaimText(f: PayToClaimFields): string {
  const body = lines(PAYTO_CLAIM_TITLE, [
    ["origin", f.origin],
    ["network", f.network],
    ["pay to", f.payTo],
    ["account", f.accountId],
    ["nonce", f.nonce],
  ]);
  return `${body}\n${SIGN_IN_NOTICE}`;
}

export function agentRequestText(f: AgentRequestFields): string {
  return lines(AGENT_REQUEST_TITLE, [
    ["origin", f.origin],
    ["team", f.team],
    ["agent", f.agent],
    ["method", f.method],
    ["path", f.path],
    ["body sha256", f.bodySha256],
    ["time", f.time],
    ["nonce", f.nonce],
  ]);
}

export function teamPolicyText(f: TeamPolicyTextFields): string {
  return lines(TEAM_POLICY_TITLE, [
    ["origin", f.origin],
    ["team", f.team],
    ["version", f.version],
    ["expires", f.expires],
    ["policy sha256", f.policySha256],
  ]);
}

export function grantText(g: GrantV1): string {
  return lines(GRANT_TITLE, [
    ["origin", g.origin],
    ["team", g.team],
    ["grant", g.grant],
    ["approval", g.approval],
    ["agent", g.agent],
    ["gateway", g.gateway],
    ["tool", g.tool],
    ["pay to", g.payTo],
    ["asset", g.asset],
    ["network", g.network],
    ["max amount raw", g.maxAmountRaw],
    ["uses", g.uses],
    ["valid until", g.validUntil],
  ]);
}

/** sha256 hex of bytes or of a string's UTF-8 bytes. */
export function sha256Hex(data: string | Uint8Array): string {
  return createHash("sha256").update(data).digest("hex");
}

/** sha256 hex of the canonical JSON of a policy (the "policy sha256" line). */
export function policySha256(policy: TeamPolicyV1): string {
  return sha256Hex(canonicalJson(policy));
}

function algorithmOf(algorithm: CloudKeyAlgorithm) {
  return algorithm === "secp256k1" ? KeyAlgorithm.SECP256K1 : KeyAlgorithm.ED25519;
}

/** The lower-case hex public key (with its 01/02 tag) of a PEM private key. */
export function publicKeyFromPem(pem: string, algorithm: CloudKeyAlgorithm = "ed25519"): string {
  return PrivateKey.fromPem(pem, algorithmOf(algorithm)).publicKey.toHex().toLowerCase();
}

/**
 * Sign a CasCet text: hex of the 65-byte tagged signature over
 * utf8("Casper Message:\n" + text). Refuses any text whose first line does not
 * start with "CasCet ", so it never signs server-supplied bytes or digests.
 */
export function signCasperText(pem: string, algorithm: CloudKeyAlgorithm, text: string): string {
  const firstLine = text.split("\n", 1)[0] ?? "";
  if (!firstLine.startsWith("CasCet ")) throw new Error('refusing to sign: only CasCet texts (first line "CasCet ...") are signed');
  if (text.includes("\r")) throw new Error("refusing to sign: the text contains a carriage return");
  const key = PrivateKey.fromPem(pem, algorithmOf(algorithm));
  const signature = key.signAndAddAlgorithmBytes(new TextEncoder().encode(CASPER_MESSAGE_PREFIX + text));
  return Buffer.from(signature).toString("hex");
}

/**
 * Whether `signatureHex` is the key's signature over utf8("Casper Message:\n" + text).
 * Accepts 65 bytes (tag first; it must match the key's) or 64 bytes (the key's tag is
 * added). False on any error.
 */
export function verifyCasperText(publicKeyHex: string, text: string, signatureHex: string): boolean {
  try {
    if (!/^[0-9a-fA-F]+$/.test(signatureHex)) return false;
    const key = PublicKey.fromHex(publicKeyHex.toLowerCase());
    const tag = Number.parseInt(publicKeyHex.slice(0, 2), 16);
    let signature: Uint8Array = Buffer.from(signatureHex, "hex");
    if (signature.length === 64) signature = Buffer.concat([Buffer.from([tag]), signature]);
    if (signature.length !== 65 || signature[0] !== tag) return false;
    const message = new TextEncoder().encode(CASPER_MESSAGE_PREFIX + text);
    // secp256k1 verification prints a DER parse error for some invalid signatures; keep it quiet.
    const original = console.error;
    console.error = () => {};
    try {
      return key.verifySignature(message, signature) === true;
    } finally {
      console.error = original;
    }
  } catch {
    return false;
  }
}

export const AGENT_HEADERS = {
  agent: "x-cascet-agent",
  team: "x-cascet-team",
  time: "x-cascet-time",
  nonce: "x-cascet-nonce",
  signature: "x-cascet-signature",
} as const;

export interface SignAgentRequestInput {
  pem: string;
  algorithm: CloudKeyAlgorithm;
  origin: string;
  team: string;
  method: string;
  /** Path including the query string, exactly as sent. */
  path: string;
  /** The exact bytes sent as the body; none = "". */
  body?: string | Uint8Array;
  /** Defaults to now. */
  now?: Date;
}

/** Headers of an agent-signed panel request (design §4.2). */
export function signAgentRequest(input: SignAgentRequestInput): Record<string, string> {
  const agent = publicKeyFromPem(input.pem, input.algorithm);
  const time = (input.now ?? new Date()).toISOString();
  const nonce = randomBytes(16).toString("hex");
  const text = agentRequestText({
    origin: input.origin,
    team: input.team,
    agent,
    method: input.method.toUpperCase(),
    path: input.path,
    bodySha256: sha256Hex(input.body ?? ""),
    time,
    nonce,
  });
  return {
    [AGENT_HEADERS.agent]: agent,
    [AGENT_HEADERS.team]: input.team,
    [AGENT_HEADERS.time]: time,
    [AGENT_HEADERS.nonce]: nonce,
    [AGENT_HEADERS.signature]: signCasperText(input.pem, input.algorithm, text),
  };
}

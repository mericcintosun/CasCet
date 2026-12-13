/**
 * Intake for setup and support orders (design §9). An intake record holds a
 * contact, a few https links and free-text notes, never credentials: any field
 * that looks like a key, token, password or seed phrase is refused.
 */

export const MAX_CONTACT_CHARS = 200;
export const MAX_LINKS = 10;
export const MAX_LINK_CHARS = 500;
export const MAX_NOTES_BYTES = 4096;

export const SECRET_REFUSAL =
  "never send keys, passwords or seed phrases: this looks like a secret. Public keys and account hashes are refused too, because a private key looks the same; describe them instead";

export interface Intake {
  contact: string;
  links: string[];
  notes: string;
}

export class IntakeError extends Error {
  constructor(
    readonly code: "bad_intake" | "secret_refused",
    message: string,
  ) {
    super(message);
    this.name = "IntakeError";
  }
}

const SECRET_PATTERNS: ReadonlyArray<{ name: string; re: RegExp }> = [
  { name: "PEM block", re: /-----BEGIN/i },
  { name: "long hex string", re: /(?:^|[^0-9a-f])[0-9a-f]{64,}(?![0-9a-f])/i },
  { name: "token-like value", re: /(?:^|[^A-Za-z0-9])(?:sk|pk|api)[_-][A-Za-z0-9_-]{16,}/i },
  {
    name: "password or seed phrase",
    re: /\b(?:password|passphrase|passwd|seed[\s_-]*phrase|mnemonic|secret[\s_-]*key|private[\s_-]*key)\s*[:=]/i,
  },
];

/** The name of the secret-looking pattern `text` matches, if any. */
export function looksSecret(text: string): string | undefined {
  return SECRET_PATTERNS.find(p => p.re.test(text))?.name;
}

/** Throw IntakeError("secret_refused") if `text` looks like a secret. */
export function refuseSecrets(field: string, text: string): void {
  const hit = looksSecret(text);
  if (hit) throw new IntakeError("secret_refused", `${field}: ${SECRET_REFUSAL} (${hit})`);
}

const CONTROL = new RegExp("[\\x00-\\x08\\x0b\\x0c\\x0e-\\x1f\\x7f\\u2028\\u2029]");

function plainText(field: string, value: unknown, maxChars: number, opts: { multiline?: boolean; required?: boolean } = {}): string {
  if (value === undefined && !opts.required) return "";
  if (typeof value !== "string") throw new IntakeError("bad_intake", `${field} must be a string`);
  const text = value.trim();
  if (opts.required && text === "") throw new IntakeError("bad_intake", `${field} is required`);
  if (text.length > maxChars) throw new IntakeError("bad_intake", `${field} is longer than ${maxChars} characters`);
  if (CONTROL.test(text) || (!opts.multiline && /[\r\n\t]/.test(text))) throw new IntakeError("bad_intake", `${field} has control characters`);
  refuseSecrets(field, text);
  return text;
}

function httpsLink(value: unknown, index: number): string {
  const field = `links[${index}]`;
  const text = plainText(field, value, MAX_LINK_CHARS, { required: true });
  let url: URL;
  try {
    url = new URL(text);
  } catch {
    throw new IntakeError("bad_intake", `${field} is not a URL`);
  }
  if (url.protocol !== "https:") throw new IntakeError("bad_intake", `${field} must be an https:// link`);
  if (url.username || url.password) throw new IntakeError("secret_refused", `${field}: ${SECRET_REFUSAL} (credentials in a URL)`);
  // Decoded too, so percent-encoding does not hide a secret.
  let decoded = text;
  try {
    decoded = decodeURIComponent(text);
  } catch {
    // keep the raw text
  }
  refuseSecrets(field, decoded);
  return url.toString();
}

/** Validate an intake body `{contact, links?, notes?}`; unknown fields are refused. */
export function parseIntake(body: unknown): Intake {
  if (typeof body !== "object" || body === null || Array.isArray(body)) throw new IntakeError("bad_intake", "intake must be a JSON object");
  const record = body as Record<string, unknown>;
  const unknown = Object.keys(record).filter(k => k !== "contact" && k !== "links" && k !== "notes");
  if (unknown.length > 0) throw new IntakeError("bad_intake", `unknown intake field ${unknown[0]!.slice(0, 40)}`);
  const contact = plainText("contact", record.contact, MAX_CONTACT_CHARS, { required: true });
  const rawLinks = record.links ?? [];
  if (!Array.isArray(rawLinks)) throw new IntakeError("bad_intake", "links must be a list of https URLs");
  if (rawLinks.length > MAX_LINKS) throw new IntakeError("bad_intake", `at most ${MAX_LINKS} links`);
  const links = rawLinks.map(httpsLink);
  const notes = plainText("notes", record.notes, MAX_NOTES_BYTES, { multiline: true });
  if (Buffer.byteLength(notes, "utf8") > MAX_NOTES_BYTES) throw new IntakeError("bad_intake", `notes are longer than ${MAX_NOTES_BYTES} bytes`);
  return { contact, links, notes };
}

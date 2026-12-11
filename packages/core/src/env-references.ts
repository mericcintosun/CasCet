/**
 * Environment-variable references in config values.
 *
 * In the fields that take them (a facilitator's `apiKey`, `upstream.env`
 * values, `upstream.headers` values), "${NAME}" stands for the value of the
 * variable NAME in the gateway's environment, read when the gateway starts,
 * so the config file itself holds no secret. "$${" writes a literal "${".
 * A "${" that starts no well-formed reference is refused when the config is
 * parsed, and a variable that is unset or empty when the gateway starts.
 */

/** A variable name: a letter or "_", then letters, digits and "_". */
const ENV_NAME = /^[A-Za-z_][A-Za-z0-9_]*$/;
/** "$${" (a literal "${"), or "${" up to the next "}" (the second group is empty when there is none). */
const TEMPLATE_TOKEN = /\$\$\{|\$\{([^}]*)(\}?)/g;

/** What the config schema says about a malformed reference. */
export const ENV_REFERENCE_RULE =
  '"${" must start a reference such as ${NAME} (letters, digits and "_", not starting with a digit); write "$${" for a literal "${"';

/** An environment, such as `process.env`. */
export type EnvSource = Readonly<Record<string, string | undefined>>;

type TemplatePart = { text: string } | { variable: string };

/** The literal text and the references of `value`, or undefined when a "${" starts no well-formed reference. */
function parseTemplate(value: string): TemplatePart[] | undefined {
  const parts: TemplatePart[] = [];
  let last = 0;
  for (const match of value.matchAll(TEMPLATE_TOKEN)) {
    if (match.index > last) parts.push({ text: value.slice(last, match.index) });
    if (match[0] === "$${") {
      parts.push({ text: "${" });
    } else {
      const name = match[1] ?? "";
      if (match[2] !== "}" || !ENV_NAME.test(name)) return undefined;
      parts.push({ variable: name });
    }
    last = match.index + match[0].length;
  }
  if (last < value.length) parts.push({ text: value.slice(last) });
  return parts;
}

/** Whether every "${" in `value` starts a well-formed reference or is written "$${". */
export function isValidEnvTemplate(value: string): boolean {
  return parseTemplate(value) !== undefined;
}

/** The variables `value` refers to, in order of first use (none for a malformed value). */
export function envReferences(value: string): string[] {
  const names = (parseTemplate(value) ?? []).flatMap(part => ("variable" in part ? [part.variable] : []));
  return [...new Set(names)];
}

/** Whether `value` refers to at least one environment variable. */
export function hasEnvReference(value: string): boolean {
  return envReferences(value).length > 0;
}

/** A config value that cannot be resolved. Its message names the field and the variable, never a value. */
export class EnvReferenceError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "EnvReferenceError";
  }
}

/**
 * `value` with every reference replaced by its variable's value in `env`.
 * Throws {@link EnvReferenceError} naming `field` and the variable when the
 * variable is unset or empty, or when `value` is malformed.
 */
export function resolveEnvTemplate(value: string, field: string, env: EnvSource): string {
  const parts = parseTemplate(value);
  if (!parts) throw new EnvReferenceError(`${field}: ${ENV_REFERENCE_RULE}`);
  return parts
    .map(part => {
      if ("text" in part) return part.text;
      const resolved = Object.hasOwn(env, part.variable) ? env[part.variable] : undefined;
      if (resolved === undefined || resolved === "") {
        throw new EnvReferenceError(
          `environment variable ${part.variable} is not set or is empty: ${field} refers to it, so set it in the gateway's environment`,
        );
      }
      return resolved;
    })
    .join("");
}

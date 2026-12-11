/** Characters a POSIX shell takes literally outside quotes. */
const SHELL_SAFE = /^[A-Za-z0-9_/.,:@%+=-]+$/;

/**
 * `value` as one word for a POSIX shell (sh, bash, zsh), so that a command
 * printed for the user still works when pasted, for example `chmod 600` on a
 * path with a space in it. A value made only of characters the shell takes
 * literally is returned as it is; anything else is put in single quotes.
 */
export function shellQuote(value: string): string {
  if (SHELL_SAFE.test(value)) return value;
  return `'${value.replaceAll("'", "'\\''")}'`;
}

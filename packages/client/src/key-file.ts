import { realpathSync, statSync } from "node:fs";
import { isAbsolute, parse, relative, resolve, sep } from "node:path";
import { shellQuote } from "@cascet/core";

/**
 * Where a wallet's key file sits and who can open it. The paying bridge is the
 * only place the spending limits apply: anything else that can read the key
 * (a coding agent working in the same folder, another user) can sign outside
 * them, bounded only by the wallet's balance. These are warnings, never
 * errors: a file that cannot be inspected yields none, and loading the key
 * reports a missing or unreadable file itself.
 */

export interface KeyFileCheckOptions {
  /**
   * The working directory. A key inside it, or in a folder below it, is within
   * reach of whatever works there (a coding agent's file reads, a commit, an
   * archive or an upload of the folder).
   */
  cwd: string;
  /**
   * The user's home directory. A working directory that is the filesystem root
   * (MCP hosts such as Claude Desktop start servers in "/"), the home
   * directory or a folder above it is too broad to say anything: it is not
   * checked.
   */
  home: string;
  /** Defaults to process.platform. Windows has no group/others mode bits, so they are not checked there. */
  platform?: NodeJS.Platform;
  /** fs hooks, for tests. */
  stat?: (path: string) => { mode: number };
  realpath?: (path: string) => string;
}

/** Permission bits of group and others. */
const GROUP_OTHER_BITS = 0o077;

/**
 * Warnings about the key file at `path` ({@link KeyFileCheckOptions}): one when
 * it is inside the working directory (checked with and without symbolic links
 * resolved), one when group or others have any access to it.
 */
export function keyFileWarnings(path: string, options: KeyFileCheckOptions): string[] {
  const stat = options.stat ?? statSync;
  const realpath = options.realpath ?? ((target: string) => realpathSync.native(target));
  /** A path as given (made absolute against cwd) and with its symbolic links resolved, when it exists. */
  const forms = (target: string) => {
    const absolute = resolve(options.cwd, target);
    return unique([absolute, attempt(() => realpath(absolute))]);
  };
  const keyFile = resolve(options.cwd, path);
  const warnings: string[] = [];

  const homes = forms(options.home);
  const tooBroad = (dir: string) => parse(dir).root === dir || homes.some(home => home === dir || isInside(home, dir));
  const projectDirs = forms(options.cwd).filter(dir => !tooBroad(dir));
  const keyPaths = forms(keyFile);
  const cwd = projectDirs.find(dir => keyPaths.some(keyPath => isInside(keyPath, dir)));
  if (cwd !== undefined) {
    warnings.push(
      `the key file ${keyFile} is inside the working directory ${cwd}, where a coding agent or a commit can reach it; ` +
        "move it to a folder outside every project (for example ~/.cascet/) and point to it with an absolute path",
    );
  }

  if ((options.platform ?? process.platform) !== "win32") {
    const mode = attempt(() => stat(keyFile).mode);
    if (mode !== undefined && (mode & GROUP_OTHER_BITS) !== 0) {
      const access = mode & 0o044 ? "readable" : mode & 0o022 ? "writable" : "accessible";
      warnings.push(
        `the key file ${keyFile} is ${access} by group or others (mode ${(mode & 0o777).toString(8).padStart(4, "0")}); ` +
          `run: chmod 600 ${shellQuote(keyFile)}`,
      );
    }
  }
  return warnings;
}

/** True when `child` is strictly inside the directory `parent`. */
function isInside(child: string, parent: string): boolean {
  const rel = relative(parent, child);
  return rel !== "" && !isAbsolute(rel) && rel !== ".." && !rel.startsWith(`..${sep}`);
}

function attempt<T>(run: () => T): T | undefined {
  try {
    return run();
  } catch {
    return undefined;
  }
}

function unique(values: ReadonlyArray<string | undefined>): string[] {
  return [...new Set(values.filter((value): value is string => value !== undefined))];
}

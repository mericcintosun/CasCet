import { CliError, type ParsedArgs } from "../args.js";

/** Stub (wave1 support-ops): `cascet cloud support ...`. */
export async function run(_args: ParsedArgs): Promise<void> {
  throw new CliError("not built yet");
}

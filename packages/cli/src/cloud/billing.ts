import { CliError, type ParsedArgs } from "../args.js";

/** Stub (wave1 billing): `cascet cloud plans | buy <sku> | status`. */
export async function run(_args: ParsedArgs): Promise<void> {
  throw new CliError("not built yet");
}

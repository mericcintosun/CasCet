import { CliError, type ParsedArgs } from "../args.js";

/** Stub (wave1 team-connect): `cascet team join | status ...`. */
export async function runTeam(_args: ParsedArgs): Promise<void> {
  throw new CliError("not built yet");
}

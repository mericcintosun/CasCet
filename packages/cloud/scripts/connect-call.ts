/**
 * E2E helper (run with tsx): start `cascet connect <url>` as an MCP host would
 * (stdio, the current environment), list the tools, call one, print the
 * result text, and exit non-zero when the call failed (isError).
 *
 *   tsx packages/cloud/scripts/connect-call.ts <gateway-mcp-url> --tool=<name> [--args=<json>]
 */
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { StdioClientTransport } from "@modelcontextprotocol/sdk/client/stdio.js";

const CLI = resolve(dirname(fileURLToPath(import.meta.url)), "../../cli/dist/cli.js");

function usage(message: string): never {
  console.error(`${message}\nusage: tsx packages/cloud/scripts/connect-call.ts <gateway-mcp-url> --tool=<name> [--args=<json>]`);
  process.exit(2);
}

const positionals = process.argv.slice(2).filter(arg => !arg.startsWith("--"));
const flag = (name: string) => process.argv.slice(2).find(arg => arg.startsWith(`--${name}=`))?.slice(name.length + 3);
const url = positionals[0];
const tool = flag("tool");
if (!url || !tool) usage("missing <gateway-mcp-url> or --tool");
let args: Record<string, unknown> = {};
const rawArgs = flag("args");
if (rawArgs !== undefined) {
  try {
    args = JSON.parse(rawArgs) as Record<string, unknown>;
  } catch {
    usage("--args must be JSON");
  }
}

const env: Record<string, string> = {};
for (const [key, value] of Object.entries(process.env)) if (value !== undefined) env[key] = value;
const transport = new StdioClientTransport({ command: process.execPath, args: [CLI, "connect", url], env, stderr: "inherit" });
const client = new Client({ name: "cascet-connect-call", version: "0.0.0" });

let failed = true;
try {
  await client.connect(transport);
  const { tools } = await client.listTools();
  console.error(`[connect-call] tools: ${tools.map(t => t.name).join(", ")}`);
  const result = await client.callTool({ name: tool, arguments: args });
  const content = Array.isArray(result.content) ? (result.content as Array<{ type: string; text?: string }>) : [];
  for (const part of content) if (part.type === "text" && part.text !== undefined) console.log(part.text);
  if (result._meta !== undefined) console.error(`[connect-call] _meta: ${JSON.stringify(result._meta)}`);
  failed = result.isError === true;
} catch (err) {
  console.error(`[connect-call] ${err instanceof Error ? err.message : String(err)}`);
} finally {
  await client.close().catch(() => undefined);
}
process.exit(failed ? 1 : 0);

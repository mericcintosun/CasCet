// Stdio MCP server for `cascet wrap` process tests, with no dependencies: its
// one tool, "wait", never answers (so a call to it stays in flight), and it
// says so on stderr. It exits when its stdin closes, so it never outlives the
// gateway that started it.
import { createInterface } from "node:readline";

const send = message => process.stdout.write(`${JSON.stringify({ jsonrpc: "2.0", ...message })}\n`);

const lines = createInterface({ input: process.stdin });
lines.on("line", line => {
  let request;
  try {
    request = JSON.parse(line);
  } catch {
    return;
  }
  if (request.id === undefined) return; // a notification
  switch (request.method) {
    case "initialize":
      send({
        id: request.id,
        result: {
          protocolVersion: request.params?.protocolVersion ?? "2025-06-18",
          capabilities: { tools: {} },
          serverInfo: { name: "wait-upstream", version: "1.0.0" },
        },
      });
      return;
    case "tools/list":
      send({ id: request.id, result: { tools: [{ name: "wait", description: "Never answers", inputSchema: { type: "object" } }] } });
      return;
    case "tools/call":
      process.stderr.write("wait-upstream: call started\n");
      return;
    case "ping":
      send({ id: request.id, result: {} });
      return;
    default:
      send({ id: request.id, error: { code: -32601, message: `method not found: ${request.method}` } });
  }
});
lines.on("close", () => process.exit(0));

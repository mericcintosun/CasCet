// Stdio MCP server for gateway tests, with no dependencies: it lists the tools
// given as a JSON array in its first argument, exactly as given, and answers a
// call to one of them with the text "ok". It exits when its stdin closes, so it
// never outlives the gateway that started it.
import { createInterface } from "node:readline";

const tools = JSON.parse(process.argv[2] ?? "[]");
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
          serverInfo: { name: "listed-upstream", version: "1.0.0" },
        },
      });
      return;
    case "tools/list":
      send({ id: request.id, result: { tools } });
      return;
    case "tools/call":
      if (tools.some(tool => tool.name === request.params?.name)) {
        send({ id: request.id, result: { content: [{ type: "text", text: "ok" }] } });
      } else {
        send({ id: request.id, error: { code: -32602, message: `unknown tool: ${request.params?.name}` } });
      }
      return;
    case "ping":
      send({ id: request.id, result: {} });
      return;
    default:
      send({ id: request.id, error: { code: -32601, message: `method not found: ${request.method}` } });
  }
});
lines.on("close", () => process.exit(0));

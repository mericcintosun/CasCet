import http from "node:http";
import type { AddressInfo } from "node:net";
import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { StreamableHTTPServerTransport } from "@modelcontextprotocol/sdk/server/streamableHttp.js";

/**
 * A loopback Streamable HTTP MCP server for tests and the e2e: `quote` (meant
 * to be priced) returns a fixed JSON quote, `ping` (meant to be free) answers
 * "pong". Listens on 127.0.0.1 only. Records the header names it receives
 * (never values) and whether a given header arrived.
 */

export const DEV_UPSTREAM_PORT = 4710;
export const DEV_QUOTE = { symbol: "CSPR", usd: "0.0171", source: "cascet-dev-upstream", fixed: true } as const;

export interface DevUpstream {
  url: string;
  port: number;
  /** Requests received. */
  requests: number;
  /** Last value seen for a header (tests compare it; never logged). */
  lastHeader(name: string): string | undefined;
  close(): Promise<void>;
}

export async function startDevUpstream(opts: { port?: number } = {}): Promise<DevUpstream> {
  let requests = 0;
  const last = new Map<string, string>();
  const server = http.createServer((req, res) => {
    requests++;
    for (const [name, value] of Object.entries(req.headers)) if (typeof value === "string") last.set(name, value);
    if (!req.url?.startsWith("/mcp")) {
      res.writeHead(404).end();
      return;
    }
    const mcp = new McpServer({ name: "cascet-dev-upstream", version: "1.0.0" });
    mcp.registerTool("quote", { description: "A fixed CSPR price quote (dev upstream)" }, async () => ({
      content: [{ type: "text", text: JSON.stringify(DEV_QUOTE) }],
    }));
    mcp.registerTool("ping", { description: "Answers pong (dev upstream)" }, async () => ({ content: [{ type: "text", text: "pong" }] }));
    const transport = new StreamableHTTPServerTransport({ sessionIdGenerator: undefined });
    res.on("close", () => {
      void transport.close();
      void mcp.close();
    });
    mcp
      .connect(transport)
      .then(() => transport.handleRequest(req, res))
      .catch(() => {
        if (!res.headersSent) res.writeHead(500).end();
      });
  });
  await new Promise<void>((resolve, reject) => {
    server.once("error", reject);
    server.listen(opts.port ?? 0, "127.0.0.1", () => resolve());
  });
  const { port } = server.address() as AddressInfo;
  return {
    url: `http://127.0.0.1:${port}/mcp`,
    port,
    get requests() {
      return requests;
    },
    lastHeader: name => last.get(name.toLowerCase()),
    close: () =>
      new Promise<void>(resolve => {
        server.closeAllConnections();
        server.close(() => resolve());
      }),
  };
}

/** `cascet-cloud dev-upstream [--port=4710]`: run until SIGINT/SIGTERM. */
export async function runDevUpstream(argv: string[]): Promise<void> {
  let port = DEV_UPSTREAM_PORT;
  for (const arg of argv) {
    const m = /^--port=(\d{1,5})$/.exec(arg);
    if (m) port = Number(m[1]);
    else if (arg !== "dev-upstream") throw new Error(`unknown argument ${JSON.stringify(arg.slice(0, 40))}; usage: dev-upstream [--port=${DEV_UPSTREAM_PORT}]`);
  }
  const upstream = await startDevUpstream({ port });
  console.log(`dev upstream (tools: quote, ping) at ${upstream.url}`);
  await new Promise<void>(resolve => {
    const stop = () => resolve();
    process.once("SIGINT", stop);
    process.once("SIGTERM", stop);
  });
  await upstream.close();
}

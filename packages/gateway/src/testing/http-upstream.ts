import http from "node:http";
import type { AddressInfo } from "node:net";
import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { StreamableHTTPServerTransport } from "@modelcontextprotocol/sdk/server/streamableHttp.js";

/** One HTTP request the upstream received. */
export interface HttpUpstreamRequest {
  method: string;
  url: string;
  headers: http.IncomingHttpHeaders;
}

export interface HttpUpstream {
  /** The MCP endpoint, http://127.0.0.1:<port>/mcp. */
  url: string;
  /** Every request received, in order, with its headers. */
  requests: HttpUpstreamRequest[];
  close(): Promise<void>;
}

/**
 * A remote (Streamable HTTP) MCP server for gateway tests, on a free port of
 * 127.0.0.1, with one tool, "whoami", that answers "ok". Stateless: each
 * request gets its own server. It records the headers of every request, so a
 * test can see what the gateway sends to an http upstream.
 */
export async function startHttpUpstream(): Promise<HttpUpstream> {
  const requests: HttpUpstreamRequest[] = [];
  const server = http.createServer((req, res) => {
    requests.push({ method: req.method ?? "", url: req.url ?? "", headers: { ...req.headers } });
    const mcp = new McpServer({ name: "http-upstream", version: "1.0.0" });
    mcp.registerTool("whoami", { description: "Answers ok" }, async () => ({ content: [{ type: "text", text: "ok" }] }));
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
  await new Promise<void>(resolve => server.listen(0, "127.0.0.1", resolve));
  const { port } = server.address() as AddressInfo;
  return {
    url: `http://127.0.0.1:${port}/mcp`,
    requests,
    close: () =>
      new Promise<void>(resolve => {
        server.closeAllConnections();
        server.close(() => resolve());
      }),
  };
}

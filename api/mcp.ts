// Vercel serverless entry point: the MCP server over Streamable HTTP at /mcp.
// Stateless: a fresh server and transport per request, so it scales on Vercel.
// Each user sends their own key as `Authorization: Bearer <key>` (see scripts/make-key.mjs).
import type { IncomingMessage, ServerResponse } from "node:http";
import { StreamableHTTPServerTransport } from "@modelcontextprotocol/sdk/server/streamableHttp.js";
import { findUserForKey } from "../dist/auth.js";
import { createServer } from "../dist/server.js";

function sendJson(res: ServerResponse, status: number, body: unknown) {
  res.statusCode = status;
  res.setHeader("Content-Type", "application/json");
  res.end(JSON.stringify(body));
}

export default async function handler(req: IncomingMessage & { body?: unknown }, res: ServerResponse) {
  if (!process.env.MCP_API_KEYS) {
    return sendJson(res, 500, { error: "MCP_API_KEYS is not set on the server" });
  }
  const header = req.headers.authorization ?? "";
  const key = header.startsWith("Bearer ") ? header.slice(7).trim() : undefined;
  const user = findUserForKey(key, process.env.MCP_API_KEYS);
  if (!user) {
    res.setHeader("WWW-Authenticate", 'Bearer realm="ashby-jobs-mcp"');
    return sendJson(res, 401, { error: "Unauthorized: missing or unknown API key" });
  }

  const server = createServer();
  const transport = new StreamableHTTPServerTransport({ sessionIdGenerator: undefined });
  res.on("close", () => {
    transport.close();
    server.close();
  });
  await server.connect(transport);
  await transport.handleRequest(req, res, req.body);
}

#!/usr/bin/env node
import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";
import { createServer } from "./server.js";

// Local entry point: the MCP client launches this process and talks over stdio.
await createServer().connect(new StdioServerTransport());

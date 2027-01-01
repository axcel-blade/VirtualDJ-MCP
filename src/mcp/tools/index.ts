import type { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { registerDeckTools } from "./decks.js";
import { registerMixerTools } from "./mixer.js";
import { registerPerformanceTools } from "./performance.js";
import type { ToolContext } from "./registry.js";
import { registerSessionTools } from "./session.js";

export function registerTools(server: McpServer, ctx: ToolContext): void {
  registerDeckTools(server, ctx);
  registerMixerTools(server, ctx);
  registerPerformanceTools(server, ctx);
  registerSessionTools(server, ctx);
}

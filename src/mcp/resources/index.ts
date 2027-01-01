import type { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { deckCount, readDeck } from "../../virtualdj/state.js";
import type { ToolContext } from "../tools/registry.js";

export function registerResources(server: McpServer, ctx: ToolContext): void {
  server.registerResource(
    "decks",
    "virtualdj://decks",
    { title: "Decks", description: "What every VirtualDJ deck holds and is doing", mimeType: "application/json" },
    async (uri) => {
      const decks = await ctx.bridge.exclusive(async () => {
        const list = [];
        for (let n = 1, count = await deckCount(ctx.bridge); n <= count; n++) list.push(await readDeck(ctx.bridge, n));
        return list;
      });
      return { contents: [{ uri: uri.href, mimeType: "application/json", text: JSON.stringify({ source: ctx.bridge.source, decks }, null, 2) }] };
    },
  );
}

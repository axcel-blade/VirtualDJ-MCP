import type { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { z } from "zod";

export function registerPrompts(server: McpServer): void {
  server.registerPrompt(
    "prepare_mix",
    { title: "Prepare a mix", description: "Get the next track ready on a free deck", argsSchema: { request: z.string().describe("The track or mood you want next") } },
    ({ request }) => ({
      messages: [
        {
          role: "user",
          content: {
            type: "text",
            text:
              `Prepare the next track in VirtualDJ: ${request}\n` +
              "Check virtualdj_status and get_decks, and find the track with find_tracks or search_library. Load it on a deck that is not playing, " +
              "sync it, and compare the BPM and key of both decks. Do not start it or move the crossfader. Tell me what is ready and suggest when to mix.",
          },
        },
      ],
    }),
  );
}

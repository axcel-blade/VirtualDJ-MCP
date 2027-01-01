# Examples

Ask your AI client:

- *"Check the VirtualDJ status and tell me what is on the decks."*
- *"Find a slower track by the same artist, load it on the free deck and sync it, but do not start it."*
- *"Is deck 2 in a key that fits deck 1? If not, shift it."*
- *"Loop the last 4 beats on deck 1, take the bass out of it, then glide to deck 2 over 8 seconds."*
- *"Put an echo at 40% on deck 1."*
- *"Load the next track on deck 1."* The assistant should ask first if deck 1 is playing.

The `prepare_mix` prompt gets the next track ready without starting it.

Client configs are in [`examples/`](https://github.com/axcel-blade/VirtualDJ-MCP/tree/main/examples).

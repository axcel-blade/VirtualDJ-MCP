import { z } from "zod";

export const deck = z.number().int().min(1).max(4).describe("Deck number. Most skins show decks 1 and 2");
export const level = z.number().min(0).max(100);
export const confirm = z.boolean().default(false).describe("Must be true when the deck is playing. Ask the user first");

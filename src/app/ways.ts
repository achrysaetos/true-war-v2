import type { Door } from "../atlas/atlas.ts";
import { battles } from "../battles/all.ts";
import { addressOf, led } from "../shared/led.ts";
import { openBattle, type Page } from "./battle.ts";

/** Ways into the game that are no battle on the map. The atlas writes them below the battles. */
export const doors: Door[] = [];

/** Where an address leads. */
interface Place {
  /** The battle over whose field the atlas comes down, if it does. */
  over?: string;
  open(): Promise<Page>;
}

/**
 * What stands first in an address, and where the rest of it leads: #cannae is the battle, #cannae/rome the same battle led
 * from the other side. A part of the game with an address of its own gets a line here. Null means there is no such place.
 */
const ways: Record<string, (rest: string[]) => Place | null> = Object.fromEntries(
  battles.map((battle) => [
    battle.id,
    ([name]) => {
      const side = `${battle.id}/${name}` === addressOf(battle, 1) ? 1 : 0;
      return { over: battle.id, open: () => openBattle({ scenario: led(battle, side), keep: side ? `${battle.id}-${name}` : battle.id }) };
    },
  ]),
);

export function placeAt(address: string): Place | null {
  const [first, ...rest] = address.replace(/^#/, "").split("/").map(decodeURIComponent);
  return ways[first]?.(rest) ?? null;
}

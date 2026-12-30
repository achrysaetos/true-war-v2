import type { Door } from "../atlas/atlas.ts";
import { battles } from "../battles/all.ts";
import { came, challenge, friends } from "../friends/desk.ts";
import { TODAY } from "../friends/post.ts";
import { addressOf, led } from "../shared/led.ts";
import { hannibal } from "../war/hannibal.ts";
import { chapterAt, matchOf, openArmy } from "../war/page.ts";
import { openBattle, type Page } from "./battle.ts";

/** Ways into the game that are no battle on the map. The atlas writes them below the battles. */
export const doors: Door[] = [
  { label: hannibal.title, address: hannibal.id },
  { label: "Play against a friend", address: "friend" },
];

/** Where an address leads. */
interface Place {
  /** The battle over whose field the atlas comes down, if it does. */
  over?: string;
  /** The battle at which the atlas lies open behind the page, if it does. */
  behind?: string;
  open(): Promise<Page>;
}

/**
 * What stands first in an address, and where the rest of it leads: #cannae is the battle, #cannae/rome the same battle led
 * from the other side. A part of the game with an address of its own gets a line here. Null means there is no such place.
 */
const ways: Record<string, (rest: string[]) => Place | null> = {
  friend: () => ({ open: friends }),
  ...Object.fromEntries(battles.map((battle) => [
    battle.id,
    ([name]) => {
      const side = `${battle.id}/${name}` === addressOf(battle, 1) ? 1 : 0;
      return { over: battle.id, open: () => openBattle({ scenario: led(battle, side), keep: side ? `${battle.id}-${name}` : battle.id, onward: challenge(TODAY, battle, side) }) };
    },
  ])),
  // #hannibal is the army now, #hannibal/2 the army before the second battle, and #hannibal/2/battle that battle.
  hannibal: ([name, then]) => {
    const at = chapterAt(hannibal, name);
    const { id } = (hannibal.chapters[at] ?? hannibal.chapters.at(-1)!).battle;
    return then && hannibal.chapters[at] ? { over: id, open: () => openBattle(matchOf(hannibal, at)) } : { behind: id, open: async () => openArmy(hannibal, at) };
  },
};

export function placeAt(address: string): Place | null {
  const [first, ...rest] = address.replace(/^#/, "").split("/").map(decodeURIComponent);
  // What a friend sent is an address by itself.
  return ways[first]?.(rest) ?? (/^[1-4]/.test(first) ? { open: () => came(first) } : null);
}

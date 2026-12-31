import type { Door, Leaf } from "../atlas/atlas.ts";
import { battles } from "../battles/all.ts";
import { against, againstOwn, came, challenge, friends } from "../friends/desk.ts";
import { TODAY } from "../friends/post.ts";
import { addressOf, led } from "../shared/led.ts";
import type { Ground, Scenario } from "../shared/types.ts";
import { hannibal } from "../war/hannibal.ts";
import { army, chapterAt, matchOf } from "../war/page.ts";
import { openBattle, type Page } from "./battle.ts";
import { keepOf, nextOf } from "./next.ts";
import { chooser } from "../own/chooser.ts";
import { battleOwn, placeEnemy } from "../own/pages.ts";
import { kept } from "../own/kept.ts";
import { GROUNDS } from "../own/stock.ts";

/** Ways into the game that are no battle on the map. The atlas writes them below the battles. */
export const doors: Door[] = [{ label: hannibal.title, address: hannibal.id }, { label: "Your own battle", address: "own" }, { label: "Play a friend", address: "friend" }];

/** The side that an address names after the battle. */
const sideAt = (battle: Scenario, name: string) => (`${battle.id}/${name}` === addressOf(battle, 1) ? 1 : 0);

/** Where an address leads: to something that lies on the atlas, or to a page of its own. */
type Place = Sheet | Field;
interface Sheet {
  /** `turn` turns the atlas to a battle's country. */
  leaf(turn: (id: string) => void): Leaf;
}
interface Field {
  /** The battle over whose field the atlas comes down, if it does. */
  over?: string;
  /** The part of that field where it is fought, when that is not all of it. */
  part?: Ground;
  open(): Promise<Page>;
}

/**
 * What stands first in an address, and where the rest of it leads: #cannae is the battle, #cannae/rome the same battle led
 * from the other side. A part of the game with an address of its own gets a line here. Null means there is no such place.
 */
const ways: Record<string, (rest: string[]) => Place | null> = {
  // #friend/cannae/rome seals a plan for that side at once.
  friend: ([what, name]) => {
    const battle = battles.find(({ id }) => id === what);
    if (battle) return { over: battle.id, open: () => against(battle, sideAt(battle, name)) };
    return { open: what === "own" ? againstOwn : friends };
  },
  own: ([what]) => {
    const { ground: over } = kept(), part = GROUNDS.get(over)!.ground;
    if (what === "battle") return { over, part, open: battleOwn };
    if (what === "enemy") return { over, part, open: placeEnemy };
    return { leaf: chooser };
  },
  ...Object.fromEntries(battles.map((battle) => [
    battle.id,
    ([name]: string[]) => {
      const side = sideAt(battle, name);
      return { over: battle.id, open: () => openBattle({ scenario: led(battle, side), keep: keepOf(battle, side), next: () => nextOf(battle, side), onward: challenge(TODAY, battle, side) }) };
    },
  ])),
  // #hannibal is the army now, #hannibal/2 the army before the second battle, and #hannibal/2/battle that battle.
  hannibal: ([name, then]) => {
    const at = chapterAt(hannibal, name), chapter = hannibal.chapters[at];
    return then && chapter ? { over: chapter.battle.id, open: () => openBattle(matchOf(hannibal, at)) } : { leaf: (turn) => army(hannibal, at, turn) };
  },
};

export function placeAt(address: string): Place | null {
  let parts: string[];
  try {
    parts = address.replace(/^#/, "").split("/").map(decodeURIComponent);
  } catch {
    return null;
  }
  const [first, ...rest] = parts;
  // What a friend sent is an address by itself.
  return ways[first]?.(rest) ?? (/^[1-4]/.test(first) ? { open: () => came(first) } : null);
}

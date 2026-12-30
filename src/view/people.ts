import { mounted } from "../shared/formation.ts";
import type { Unit } from "../shared/types.ts";
import { DRESS } from "./dress.ts";
import { Means } from "./recording.ts";

/** How a kind of soldier moves and fights, as far as it can be seen. */
export interface Manner {
  mounted: boolean;
  /** Metres a second at a walk and at his fastest, how soon he changes his speed, and how fast he turns. */
  walk: number;
  run: number;
  quick: number;
  turns: number;
  /** How far men stray from their places, as a share of the room they have. */
  loose: number;
  /** Metres kept from friends, and from the enemy he fights. */
  room: number;
  reach: number;
  strikes: [number, number];
  throws?: number;
  /** The front ranks throw their javelins on the way in. */
  volley?: boolean;
  /** An enemy is close enough to matter. Worked out at every step. */
  near: boolean;
}

const FOOT: Manner = { mounted: false, walk: 1.5, run: 5, quick: 5, turns: 4.5, loose: 0.5, room: 0.62, reach: 1.25, strikes: [Means.Thrust, Means.Cut], near: false };
const HORSE: Manner = { mounted: true, walk: 2, run: 13, quick: 2.2, turns: 2.6, loose: 0.55, room: 1.5, reach: 1.9, strikes: [Means.Spear, Means.Overhand], near: false };

export function mannerOf(u: Unit): Manner {
  if (u.kind === "cavalry" || u.kind === "lancer" || u.kind === "camels") return { ...HORSE };
  if (u.kind === "lightCavalry" || u.kind === "horseArcher") return { ...HORSE, loose: 0.9, room: 1.8, throws: Means.Javelin };
  if (u.kind === "skirmisher") return { ...FOOT, run: 6, loose: 0.9, room: 1, throws: dressFor(u) === "balearic" ? Means.Stone : Means.Javelin };
  const dress = dressFor(u);
  if (dress === "gaul") return { ...FOOT, loose: 0.85, strikes: [Means.Cut, Means.Cut] };
  if (dress === "iberian") return { ...FOOT, loose: 0.7, strikes: [Means.Cut, Means.Thrust], throws: Means.Javelin, volley: true };
  if (dress === "triarius") return { ...FOOT, reach: 1.7, strikes: [Means.Spear, Means.Overhand] };
  return { ...FOOT, ...(dress === "legionary" ? { throws: Means.Javelin, volley: true } : {}) };
}

/** What a unit's men wear. A battle names its people; anyone unknown is dressed as his side's plain soldier of that kind. */
export function dressFor(u: Unit): string {
  const people = u.people.toLowerCase(), horse = mounted(u.kind);
  if (DRESS[people] && ("horse" in DRESS[people]) === horse) return people;
  if (horse) return /numid|moor/.test(people) ? "numidian" : u.side === 0 ? "punic-horse" : /ital|all/.test(people) ? "allied-horse" : "roman-horse";
  if (u.kind === "skirmisher") return u.side === 1 ? "veles" : /balear|sling/.test(people) ? "balearic" : "spearman";
  if (/gaul|celt/.test(people)) return "gaul";
  if (/iber|spain|spani/.test(people)) return "iberian";
  if (/libya|afric|carth/.test(people)) return "libyan";
  return u.side === 1 ? (/triar/.test(people) ? "triarius" : "legionary") : "libyan";
}

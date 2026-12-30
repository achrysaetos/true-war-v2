import type { Unit } from "../shared/types.ts";
import { CUTTER, DRESS, LANCE, PIKE, SLING, SPEAR } from "./dress.ts";
import { Means } from "./footage.ts";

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
}

export const FOOT: Manner = { mounted: false, walk: 1.5, run: 5, quick: 5, turns: 4.5, loose: 0.5, room: 0.62, reach: 1.25, strikes: [Means.Thrust, Means.Cut] };
export const HORSE: Manner = { mounted: true, walk: 2, run: 13, quick: 2.2, turns: 2.6, loose: 0.55, room: 1.5, reach: 1.9, strikes: [Means.Spear, Means.Overhand] };

/** What a unit's men do with what they wear and carry. */
export function mannerOf(u: Pick<Unit, "kind" | "people">): Manner {
  const { horse, weapon, bow, missile, figures: [figure] } = DRESS[dressFor(u)], open = u.kind === "skirmisher" || u.kind === "lightCavalry" || u.kind === "horseArcher";
  const throws = !missile ? undefined : bow || figure === "horse_archer" ? Means.Arrow : weapon === SLING ? Means.Stone : Means.Javelin;
  const own: Partial<Manner> = weapon === PIKE ? { reach: 4.6, strikes: [Means.Spear, Means.Spear] } : weapon === LANCE ? { reach: 3, strikes: [Means.Lance, Means.Lance] } : weapon === SPEAR ? { strikes: [Means.Spear, Means.Overhand], ...(horse === undefined && { reach: 1.7 }) } : weapon === CUTTER ? { strikes: [Means.Cut, Means.Thrust], loose: figure === "gaul" ? 0.85 : 0.7 } : {};
  if (horse !== undefined) return { ...HORSE, ...own, throws, ...(open && { loose: 0.9, room: 1.8 }) };
  return { ...FOOT, ...own, throws, ...(open ? { run: 6, loose: 0.9, room: 1 } : { volley: throws === Means.Javelin }) };
}

/** What a unit's men wear: the kind of soldier a battle names, who must be in `DRESS`. */
export function dressFor({ people }: Pick<Unit, "people">): string {
  if (!DRESS[people]) throw new Error(`nobody has said what "${people}" wear`);
  return people;
}

/** Metres from which each sort of missile is let go. */
export const RANGE: Partial<Record<number, number>> = { [Means.Javelin]: 28, [Means.Stone]: 140, [Means.Arrow]: 110 };

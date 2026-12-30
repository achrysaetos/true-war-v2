import type { Army, Plan, Scenario, Side } from "../shared/types.ts";
import { heads } from "../shared/types.ts";
import { Going } from "./going.ts";
import { lineUp, type Posted } from "./line-up.ts";
import type { Own } from "./own.ts";
import { ARMIES, type Field, GROUNDS } from "./stock.ts";

/** Both armies as they stand, and the field they stand on: what plans are made from. */
export interface Stands {
  field: Field;
  going: Going;
  posted: [Posted[], Posted[]];
}

const plain = (posted: Posted[]): Plan => posted.map(({ unit, start }) => ({ unit: unit.id, start, path: [] }));

/** Draws up both armies of a battle of the player's own. Nobody has orders yet: see `general.ts`. */
export function raise({ ground, hosts, placed = {} }: Own): { scenario: Scenario; stands: Stands } {
  const field = GROUNDS.get(ground)!, { battle } = field, going = new Going(battle.ground, field.ends[0].front);
  const drawn = ([0, 1] as const).map((side) => lineUp(hosts[side], side, field, going));
  for (const p of drawn[1].posted) p.start = placed[p.unit.id] ?? p.start;
  const names = hosts.map((h) => ARMIES.get(h.army)!), same = names[0].name === names[1].name;
  const units = drawn.flatMap((d) => d.posted.map((p) => p.unit));
  const scenario: Scenario = {
    id: "own", title: battle.title, date: same ? `${names[0].name} against itself` : `${names[0].name} against ${names[1].name}`, scale: battle.scale, ground: battle.ground,
    armies: [0, 1].map((side): Army => ({
      name: same ? `${side ? "The other" : "Your"} ${names[side].name}` : names[side].name, general: names[side].general, story: "", strength: 0, zone: field.ends[side].zone, plan: plain(drawn[side].posted),
    })) as [Army, Army],
    units,
    groups: { ...drawn[0].groups, ...drawn[1].groups },
  };
  for (const side of [0, 1] as Side[]) scenario.armies[side].strength = units.reduce((n, u) => n + (u.side === side ? heads(scenario, u) : 0), 0);
  return { scenario, stands: { field, going, posted: [drawn[0].posted, drawn[1].posted] } };
}

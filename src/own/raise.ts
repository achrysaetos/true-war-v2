import type { Army, Plan, Scenario, Side } from "../shared/types.ts";
import { heads } from "../shared/types.ts";
import { DRESS } from "../view/dress.ts";
import { type Hue, wears } from "../view/dye.ts";
import { Going } from "./going.ts";
import { lineUp, type Posted } from "./line-up.ts";
import type { Own } from "./own.ts";
import { ARMIES, type Field, GROUNDS } from "./stock.ts";

/** Both armies as they stand, and the field they stand on: what plans are made from. */
export interface Stands {
  field: Field;
  going: Going;
  posted: [Posted[], Posted[]];
  /** What the player himself ordered enemy units to do. */
  ruled: Plan;
}

/** Where men can go on each field, which takes longer to find out than all the rest. */
const goings = new Map<string, Going>();

const plain = (posted: Posted[]): Plan => posted.map(({ unit, start }) => ({ unit: unit.id, start, path: [] }));

/** Draws up both armies of a battle of the player's own. Nobody has orders yet: see `general.ts`. */
export function raise({ ground, hosts, enemy = [] }: Own): { scenario: Scenario; stands: Stands } {
  const field = GROUNDS.get(ground)!, { battle } = field, going = goings.get(ground) ?? new Going(field.ground, field.ends[0].front);
  goings.set(ground, going);
  const drawn = ([0, 1] as const).map((side) => lineUp(hosts[side], side, field, going));
  const ruled = enemy.filter((o) => drawn[1].posted.some((p) => p.unit.id === o.unit));
  for (const { unit, start } of ruled) drawn[1].posted.find((p) => p.unit.id === unit)!.start = start;
  const names = hosts.map((h) => ARMIES.get(h.army)!), [one, two] = names[0].name === names[1].name && names[0].general === names[1].general ? [names[0].name, `Rebel ${names[1].name.replace(/^The /, "")}`] : names[0].name === names[1].name ? names.map((n) => `${n.general}'s ${n.name.replace(/^The /, "")}`) : names.map((n) => n.name);
  // One man can't lead both.
  const generals = names.map((n) => n.general);
  if (generals[0] === generals[1]) {
    generals[1] = `Rebel ${generals[0]}`;
    for (const { leader } of Object.values(drawn[1].groups)) if (leader) leader.name = generals[1];
  }
  // Two armies in the same colors could not be told apart, and neither could one in two.
  const [ours, theirs] = drawn.map(({ posted }) => (posted.reduce((n, { unit }) => n + (wears(DRESS[unit.people]) === "blue" ? unit.men : -unit.men), 0) > 0 ? "blue" : "red")), hues: Hue[] = [ours, ours === theirs ? (ours === "red" ? "blue" : "red") : theirs];
  for (const [side, { posted }] of drawn.entries()) for (const p of posted) if (wears(DRESS[p.unit.people]) !== hues[side]) p.unit = { ...p.unit, people: `${p.unit.people}~${hues[side]}` };
  const units = drawn.flatMap((d) => d.posted.map((p) => p.unit));
  const scenario: Scenario = {
    id: "own", title: battle.title, date: `${one} against ${two.replace(/^The /, "the ")}`, scale: battle.scale, ground: field.ground,
    armies: [0, 1].map((side): Army => ({
      name: [one, two][side], general: generals[side], story: "", strength: 0, zone: field.ends[side].zone, plan: plain(drawn[side].posted),
    })) as [Army, Army],
    units,
    groups: { ...drawn[0].groups, ...drawn[1].groups },
  };
  for (const side of [0, 1] as Side[]) scenario.armies[side].strength = units.reduce((n, u) => n + (u.side === side ? heads(scenario, u) : 0), 0);
  return { scenario, stands: { field, going, posted: [drawn[0].posted, drawn[1].posted], ruled: ruled.map(({ target, ...o }) => ({ ...o, ...(target && units.some((u) => u.id === target) && { target }) })).filter((o) => o.path.length || o.target) } };
}

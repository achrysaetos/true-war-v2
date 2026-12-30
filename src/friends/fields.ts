import { battles } from "../battles/all.ts";
import { hostOf, MOST, type Host, type Own, readOwn } from "../own/own.ts";
import { drawn } from "../own/plans.ts";
import { raise } from "../own/raise.ts";
import { ARMIES, GROUNDS, TROOPS } from "../own/stock.ts";
import type { Army, Scenario, Vec } from "../shared/types.ts";
import { below, type Pen, whole } from "./bits.ts";

/** What a battle of the player's own is raised from. How its enemy was placed is a matter of his plan. */
export type Recipe = Pick<Own, "ground" | "hosts">;
/** The battle a letter speaks of: one of history by its name, or one that somebody put together. */
export type Named = string | Recipe;

/** Browsers may differ in the last digits of a sine. After this they don't, and no one can tell the difference in the field. */
const even = ({ x, y }: Vec): Vec => ({ x: Math.round(x * 64) / 64, y: Math.round(y * 64) / 64 });
const turned = (n: number) => Math.round(n * 4096) / 4096;

/** The last few that were raised, because one letter asks for its battle again and again. */
const known = new Map<string, Scenario>();

/** A battle that somebody put together, where both armies have orders for a plain advance until they get better ones. */
export function raised({ ground, hosts }: Recipe): Scenario {
  const key = JSON.stringify([ground, hosts]);
  const battle = known.get(key) ?? drawnUp({ ground, hosts });
  if (known.size > 8) known.clear();
  known.set(key, battle);
  return battle;
}

function drawnUp({ ground, hosts }: Recipe): Scenario {
  const { scenario, stands } = raise({ ground, hosts });
  for (const p of stands.posted.flat()) p.start = { at: even(p.start.at), facing: turned(p.start.facing), width: turned(p.start.width) };
  const [one, two] = scenario.armies;
  // "Your Rome" would be the wrong one for one of two people.
  const levy = ARMIES.get(hosts[0].army)!.name;
  const [first, second] = hosts[0].army === hosts[1].army ? [levy, `Rebel ${levy}`] : [one.name, two.name];
  const story = (own: Army, foe: Army) => `You lead ${own.strength.toLocaleString("en")} soldiers against ${foe.strength.toLocaleString("en")} under ${foe.general}. History never saw this battle.`;
  const advance = (side: 0 | 1) => drawn("advance", side, stands).map((o) => ({ ...o, path: o.path.map(even) }));
  return { ...scenario, armies: [{ ...one, name: first, story: story(one, two), plan: advance(0) }, { ...two, name: second, story: story(two, one), plan: advance(1) }] };
}

const PEOPLES = [...TROOPS.keys()];
const LEVIES = [...ARMIES.keys()];
const FIELDS = [...GROUNDS.keys()];

function passHost(pen: Pen, host?: Host): Host {
  const army = LEVIES[below(pen, "army", LEVIES.length, host ? LEVIES.indexOf(host.army) : 0)];
  const usual = hostOf(army);
  if (pen.bit("usual", JSON.stringify(host) === JSON.stringify(usual))) return usual;
  const long = below(pen, "kinds", PEOPLES.length + 1, host?.bodies.length ?? 0);
  const bodies = Array.from({ length: long }, (_, i): Host["bodies"][number] => {
    const [people, many] = host?.bodies[i] ?? [];
    return [PEOPLES[below(pen, "people", PEOPLES.length, people ? PEOPLES.indexOf(people) : 0)], below(pen, "many", MOST + 1, many ?? 0)];
  });
  return { army, bodies };
}

/** Writes which battle a letter speaks of, or reads it. */
export function passNamed(pen: Pen, named?: Named): Named {
  const own = typeof named === "object" ? named : undefined;
  const at = whole(pen, "battle", own ? battles.length : named === undefined ? 0 : battles.findIndex((b) => b.id === named));
  if (at !== battles.length) {
    if (!battles[at]) throw new Error("No such battle");
    return battles[at].id;
  }
  const ground = FIELDS[below(pen, "ground", FIELDS.length, own ? FIELDS.indexOf(own.ground) : 0)];
  const read = readOwn({ ground, hosts: [passHost(pen, own?.hosts[0]), passHost(pen, own?.hosts[1])] });
  if (!read) throw new Error("No such armies");
  return { ground: read.ground, hosts: read.hosts };
}

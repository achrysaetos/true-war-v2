/** Fights whole wars with every plan that is meant to win, copied by an unsteady hand, and the new men given out in several ways. `npm run war [-- copies]` */
import { redraw, trialsOf } from "../battles/trials.ts";
import { simulate } from "../rules/simulate.ts";
import { hannibal as war } from "./hannibal.ts";
import { after, field, muster, type Roll } from "./war.ts";

/** The weakest first, after the one named. */
const first = (...ids: string[]) => (roll: Roll) => [...ids, ...Object.keys(roll).sort((a, b) => roll[a].strength - roll[b].strength)];
const ways: Record<string, (roll: Roll) => string[]> = {
  "nobody takes new men": () => [],
  "the weakest first": first(),
  "the strongest first": (roll) => first()(roll).reverse(),
  ...Object.fromEntries(Object.entries(war.bodies).map(([id, name]) => [`${name} first`, first(id)])),
};
/** In every battle he leads the army of the war, which at Zama is the other one. */
const plans = await Promise.all(war.chapters.map(async ({ battle }) => (await trialsOf(battle.id, battle.armies[0].name !== war.army)).trials.filter((t) => t.wins)));
const copies = Number(process.argv[2] ?? 24);
for (const [name, give] of Object.entries(ways)) {
  const won = war.chapters.map(() => 0);
  const left = war.chapters.map(() => 0);
  const came = war.chapters.map(() => 0);
  for (let seed = 1; seed <= copies; seed++) {
    let roll: Roll = {};
    for (const [k, chapter] of war.chapters.entries()) {
      const { rows } = muster(war, chapter, roll, give(roll));
      const scenario = field(war, chapter, rows);
      const recording = simulate(scenario, [redraw(plans[k][(seed * 7 + k * 3) % plans[k].length].plan, seed, 3), scenario.armies[1].plan]);
      const share = (r: Roll, of: (id: string) => number) => Object.keys(r).reduce((n, id) => n + of(id), 0) / Object.keys(r).length;
      roll = after(roll, chapter, rows, scenario, recording);
      came[k] += scenario.armies[0].strength;
      left[k] += share(roll, (id) => roll[id].strength);
      if (recording.outcome.winner !== 0) break;
      won[k]++;
    }
  }
  console.log(`\n${name}`);
  war.chapters.forEach(({ battle }, k) => {
    const fought = k ? won[k - 1] : copies;
    if (fought) console.log(`  ${battle.title.padEnd(16)} won ${won[k]} of ${fought}, came with ${Math.round(came[k] / fought)}, bodies keep ${Math.round((left[k] / fought) * 100)}% of their places`);
  });
}

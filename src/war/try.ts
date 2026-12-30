/** Fights whole wars with the commander's own plans, and at Zama with one that wins, copied by an unsteady hand, and the new men given out in several ways. `npm run war [-- copies]` */
import { redraw } from "../battles/trials.ts";
import { others } from "../battles/zama.plans.ts";
import { simulate } from "../rules/simulate.ts";
import { hannibal as war } from "./hannibal.ts";
import { after, field, muster, type Roll } from "./war.ts";

const ways: Record<string, (roll: Roll) => string[]> = {
  "nobody takes new men": () => [],
  "the weakest first": (roll) => Object.keys(roll).sort((a, b) => roll[a].strength - roll[b].strength),
  "those without a mark": (roll) => Object.keys(roll).filter((id) => !roll[id].marks).sort((a, b) => roll[a].strength - roll[b].strength),
};
/** Hannibal's own plan loses at Zama. */
const better = others.find((t) => t.wins)!.plan;
const copies = Number(process.argv[2] ?? 10);
for (const [name, give] of Object.entries(ways)) {
  const won = war.chapters.map(() => 0);
  const left = war.chapters.map(() => 0);
  const came = war.chapters.map(() => 0);
  for (let seed = 1; seed <= copies; seed++) {
    let roll: Roll = {};
    for (const [k, chapter] of war.chapters.entries()) {
      const { rows } = muster(war, chapter, roll, give(roll));
      const scenario = field(war, chapter, rows);
      const recording = simulate(scenario, [redraw(chapter.battle.id === "zama" ? better : scenario.armies[0].plan, seed, 3), scenario.armies[1].plan]);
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

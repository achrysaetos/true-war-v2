// Looks for men who pop or slide: `node dev/view/steps.ts cannae [plan]`. Counts, unit by unit, half seconds in which someone
// moves farther than he can run, stands while he moves, or marches through his own men the wrong way.
import { battles } from "../../src/battles/all.ts";
import { simulate } from "../../src/rules/simulate.ts";
import { Action, WORDS } from "../../src/view/footage.ts";
import { musterRoll } from "../../src/view/bodies.ts";
import { Drill } from "../../src/view/drill.ts";
import { RATE, STEP } from "../../src/view/men.ts";
import { mannerOf } from "../../src/view/people.ts";

const [name = "cannae", number] = process.argv.slice(2), scenario = battles.find((b) => b.id === name)!;
const plan = number ? (await import(`../../src/battles/${name}.plans.ts`)).trials[Number(number)].plan : scenario.armies[0].plan;
const drill = new Drill(scenario), roll = musterRoll(scenario), dt = STEP / RATE;
drill.take(simulate(scenario, [plan, scenario.armies[1].plan]));
drill.raise(0);
let a = new Uint32Array(drill.people * WORDS), b = new Uint32Array(drill.people * WORDS), all = 0;
drill.write(a);
const found = new Map<string, { n: number; worst: number; at: number }>();
const note = (what: string, unit: number, v: number): void => {
  const key = `${what} ${scenario.units[unit].id}`, f = found.get(key) ?? { n: 0, worst: 0, at: 0 };
  found.set(key, { n: f.n + 1, ...(v > f.worst ? { worst: v, at: drill.tick / RATE } : { worst: f.worst, at: f.at }) });
};
for (let done = false; !done; [a, b] = [b, a]) {
  ({ done } = drill.step(STEP));
  drill.write(b);
  const p = new Float32Array(a.buffer), q = new Float32Array(b.buffer);
  roll.forEach(({ first, count }, unit) => {
    const { run } = mannerOf(scenario.units[unit]);
    for (let w = first * WORDS; w < (first + count) * WORDS; w += WORDS) {
      if ((b[w + 2] >>> 24) & 15 || (a[w + 2] >>> 24) & 15) continue;
      const v = Math.hypot(q[w] - p[w], q[w + 1] - p[w + 1]) / dt, act = (b[w + 2] >>> 8) & 255;
      all++;
      if (v > run * 1.6) note("pops", unit, v);
      if ((act === Action.Stand || act === Action.Pinned) && v > 0.9) note("slides", unit, v);
    }
  });
}
for (const [key, { n, worst, at }] of [...found].sort((x, y) => y[1].n - x[1].n).slice(0, 25)) console.log(`${key.padEnd(34)} ${String(n).padStart(8)} times, worst ${worst.toFixed(1)} m a second at ${at} s`);
console.log(`of ${all} half seconds looked at`);

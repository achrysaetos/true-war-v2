/** Fights every trial plan at Cannae and a few unsteady versions of each. `npm run try` */
import { simulate } from "../rules/simulate.ts";
import type { Plan, Vec } from "../shared/types.ts";
import { cannae } from "./cannae.ts";
import { nudge, trials } from "./cannae.plans.ts";

const groups: [string, RegExp][] = [
  ["all", /./],
  ["horse", /hasdrubal|numidians/],
  ["Libyans", /libyans/],
  ["centre", /gauls|iberians/],
];
const shifts: Vec[] = [{ x: 0, y: 15 }, { x: 0, y: -15 }, { x: 15, y: 0 }, { x: -15, y: 0 }];
const fight = (plan: Plan) => simulate(cannae, [plan, cannae.armies[1].plan]).outcome;
const share = (side: 0 | 1, lost: number) => Math.round((100 * lost) / cannae.units.reduce((n, u) => n + (u.side === side ? u.men : 0), 0));
const winner = (w: 0 | 1 | null) => (w === null ? "nobody" : cannae.armies[w].name);

for (const { name, wins, plan } of trials) {
  const { winner: won, time, lost } = fight(plan);
  const turned = groups.flatMap(([group, ids]) =>
    shifts.filter((by) => fight(nudge(plan, (id) => ids.test(id), by)).winner !== won).map((by) => `${group} ${by.x},${by.y}`),
  );
  console.log(
    `${wins === null ? "close      " : (won === 0) === wins ? "as expected" : "SURPRISE   "}  ${name.padEnd(54)} ${winner(won).padEnd(9)} ${Math.floor(time / 60)}:${String(Math.floor(time % 60)).padStart(2, "0")}` +
      `  lost ${share(0, lost[0])}% to ${share(1, lost[1])}%  changed by ${turned.length} of ${groups.length * shifts.length} nudges${turned.length ? `: ${turned.join("; ")}` : ""}`,
  );
}

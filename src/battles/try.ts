/** Fights every trial plan of a battle, with whole groups shifted and as copied by an unsteady hand. `npm run try -- carrhae` */
import { simulate } from "../rules/simulate.ts";
import type { Plan, Vec } from "../shared/types.ts";
import { nudge, redraw, trialsOf } from "./trials.ts";

const { scenario, trials, groups } = await trialsOf(process.argv[2] ?? "cannae");
const shifts: Vec[] = [{ x: 0, y: 15 }, { x: 0, y: -15 }, { x: 15, y: 0 }, { x: -15, y: 0 }];
const fight = (plan: Plan) => simulate(scenario, [plan, scenario.armies[1].plan]).outcome;
const COPIES = 20;
const kept = (plan: Plan, off: number, won: 0 | 1 | null) => Array.from({ length: COPIES }, (_, i) => fight(redraw(plan, i + 1, off)).winner === won).filter(Boolean).length;
const share = (side: 0 | 1, lost: number) => Math.round((100 * lost) / scenario.units.reduce((n, u) => n + (u.side === side ? u.men : 0), 0));
const winner = (w: 0 | 1 | null) => (w === null ? "nobody" : scenario.armies[w].name);

for (const { name, wins, plan } of trials) {
  const { winner: won, time, lost } = fight(plan);
  const turned = groups.flatMap(([group, ids]) =>
    shifts.filter((by) => fight(nudge(plan, (id) => ids.test(id), by)).winner !== won).map((by) => `${group} ${by.x},${by.y}`),
  );
  console.log(
    `${wins === null ? "close      " : (won === 0) === wins ? "as expected" : "SURPRISE   "}  ${name.padEnd(54)} ${winner(won).padEnd(9)} ${Math.floor(time / 60)}:${String(Math.floor(time % 60)).padStart(2, "0")}` +
      `  lost ${share(0, lost[0])}% to ${share(1, lost[1])}%  copies agree ${kept(plan, 1, won)} (1 m) and ${kept(plan, 5, won)} (5 m) of ${COPIES}  changed by ${turned.length} of ${groups.length * shifts.length} nudges${turned.length ? `: ${turned.join("; ")}` : ""}`,
  );
}

/** Fights every trial plan of a battle, with whole groups shifted and as copied by an unsteady hand. `npm run try -- carrhae [--once] [--other]`, where `--other` tries the other side */
import { availableParallelism } from "node:os";
import { isMainThread, parentPort, Worker } from "node:worker_threads";
import { simulate } from "../rules/simulate.ts";
import type { Plan, Vec } from "../shared/types.ts";
import { nudge, redraw, trialsOf } from "./trials.ts";

const once = process.argv.includes("--once");
const { scenario, trials, groups } = await trialsOf(process.argv[2] ?? "cannae", process.argv.includes("--other"));
const shifts: Vec[] = [{ x: 0, y: 15 }, { x: 0, y: -15 }, { x: 15, y: 0 }, { x: -15, y: 0 }];
const fight = (plan: Plan) => simulate(scenario, [plan, scenario.armies[1].plan]).outcome;
const COPIES = 20;
const kept = (plan: Plan, off: number, won: 0 | 1 | null) => Array.from({ length: COPIES }, (_, i) => fight(redraw(plan, i + 1, off)).winner === won).filter(Boolean).length;
const share = (side: 0 | 1, lost: number) => Math.round((100 * lost) / scenario.units.reduce((n, u) => n + (u.side === side ? u.men : 0), 0));
const winner = (w: 0 | 1 | null) => (w === null ? "nobody" : scenario.armies[w].name);

function report(n: number): string {
  const { name, wins, plan } = trials[n], { winner: won, time, lost } = fight(plan);
  const main =
    `${wins === null ? "close      " : (won === 0) === wins ? "as expected" : "SURPRISE   "}  ${name.padEnd(54)} ${winner(won).padEnd(9)} ${Math.floor(time / 60)}:${String(Math.floor(time % 60)).padStart(2, "0")}` +
    `  lost ${share(0, lost[0])}% to ${share(1, lost[1])}%`;
  if (once) return main;
  const turned = groups.flatMap(([group, ids]) => shifts.filter((by) => fight(nudge(plan, (id) => ids.test(id), by)).winner !== won).map((by) => `${group} ${by.x},${by.y}`));
  return `${main}  copies agree ${kept(plan, 1, won)} (1 m) and ${kept(plan, 5, won)} (5 m) of ${COPIES}  changed by ${turned.length} of ${groups.length * shifts.length} nudges${turned.length ? `: ${turned.join("; ")}` : ""}`;
}

if (!isMainThread) parentPort!.on("message", (n: number) => parentPort!.postMessage(report(n)));
else if (once) trials.forEach((_, n) => console.log(report(n)));
else {
  const lines: string[] = [];
  let next = 0;
  await Promise.all(Array.from({ length: Math.min(trials.length, availableParallelism()) }, () => new Promise<void>((finish, fail) => {
    const hand = new Worker(new URL(import.meta.url), { argv: process.argv.slice(2) });
    const give = () => {
      if (next === trials.length) return void hand.terminate().then(() => finish());
      const n = next++;
      hand.once("message", (line: string) => ((lines[n] = line), give()));
      hand.postMessage(n);
    };
    hand.once("error", fail);
    give();
  })));
  console.log(lines.join("\n"));
}

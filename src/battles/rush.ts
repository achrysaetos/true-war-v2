/**
 * Leads every side of every battle without a thought: everyone at the enemy general, each group at the enemy nearest to it, everyone at one
 * enemy, or each unit at an enemy of its own. In the last two chance picks the enemy, another in each copy. Shows which
 * sides are too easy to be offered against the computer, and which of those in `puzzles.ts` could come back. `npm run rush [-- cannae zama] [--copies 60]`
 */
import { availableParallelism } from "node:os";
import { parseArgs } from "node:util";
import { isMainThread, parentPort, Worker } from "node:worker_threads";
import { simulate } from "../rules/simulate.ts";
import { addressOf, led } from "../shared/led.ts";
import type { Plan, Scenario, Side, Vec } from "../shared/types.ts";
import { battles } from "./all.ts";
import { v } from "./drawn-up.ts";
import { EASY } from "./puzzles.ts";
import { redraw } from "./trials.ts";

const { values: { copies }, positionals } = parseArgs({ options: { copies: { type: "string", default: "20" } }, allowPositionals: true });
/** Metres by which a copy may be off, and the shares of copies won from which a side is too easy, and up to which it is a puzzle again. */
const OFF = 15, EASILY = 0.8, HARDLY = 0.5;
const sides = battles.filter(({ id }) => !positionals.length || positionals.includes(id)).flatMap((battle) => ([0, 1] as Side[]).map((side) => ({ battle, side, address: addressOf(battle, side) })));

interface Won { general?: number; nearest: number; one: number; scattered: number }

/** Sends every group at one enemy. */
function rush({ armies: [{ plan }], units }: Scenario, whom: (from: Vec) => string): Plan {
  const group = (id: string) => units.find((u) => u.id === id)!.group ?? id;
  return plan.map(({ unit, start }) => {
    const all = plan.filter((o) => group(o.unit) === group(unit)), sum = (axis: "x" | "y") => all.reduce((n, o) => n + o.start.at[axis], 0) / all.length;
    return { unit, start, path: [], target: whom(v(sum("x"), sum("y"))) };
  });
}

/** The share of copies that each careless attack wins. */
function tried(n: number): Won {
  const { battle, side } = sides[n], scenario = led(battle, side), { armies: [, foe], units, groups = {} } = scenario;
  const seen = foe.plan.filter((o) => !units.find((u) => u.id === o.unit)!.ambush);
  const nearest = (from: Vec) => seen.reduce((a, b) => (Math.hypot(b.start.at.x - from.x, b.start.at.y - from.y) < Math.hypot(a.start.at.x - from.x, a.start.at.y - from.y) ? b : a)).unit;
  const general = Object.values(groups).find(({ leader }) => leader?.name === foe.general && foe.plan.some((o) => o.unit === leader.with))?.leader?.with;
  const won = (plan: (copy: number) => Plan) => Array.from({ length: Number(copies) }, (_, i) => simulate(scenario, [redraw(plan(i), i + 1, OFF), foe.plan]).outcome.winner === 0).filter(Boolean).length / Number(copies);
  // Steps of the golden section spread the picks evenly over the enemy's units.
  const pick = (i: number) => seen[Math.floor(((i * 0.618034) % 1) * seen.length)].unit;
  return {
    general: general === undefined ? undefined : won(() => rush(scenario, () => general)),
    nearest: won(() => rush(scenario, nearest)),
    one: won((copy) => rush(scenario, () => pick(copy))),
    scattered: won((copy) => scenario.armies[0].plan.map(({ unit, start }, i) => ({ unit, start, path: [], target: pick(copy * 41 + i * 7) }))),
  };
}

if (!isMainThread) parentPort!.on("message", (n: number) => parentPort!.postMessage(tried(n)));
else {
  const won: Won[] = [];
  let next = 0;
  await Promise.all(Array.from({ length: Math.min(sides.length, availableParallelism()) }, () => new Promise<void>((finish, fail) => {
    const hand = new Worker(new URL(import.meta.url), { argv: process.argv.slice(2) });
    const give = () => {
      if (next === sides.length) return void hand.terminate().then(() => finish());
      const n = next++;
      hand.once("message", (shares: Won) => ((won[n] = shares), give()));
      hand.postMessage(n);
    };
    hand.once("error", fail);
    give();
  })));
  const percent = (share: number | undefined) => (share === undefined ? "-" : `${Math.round(100 * share)}%`).padStart(5);
  console.log(`${"".padEnd(22)}at the general  the nearest  at one  scattered`);
  sides.forEach(({ battle: { armies }, side, address }, n) => {
    const { general, nearest, one, scattered } = won[n], best = Math.max(general ?? 0, nearest, one, scattered), easy = EASY.has(address);
    const says = easy ? (best <= HARDLY ? "COULD COME BACK" : best < EASILY ? "for friends, but less easy than it was" : "for friends") : best >= EASILY ? "TOO EASY" : "";
    console.log(`${address.padEnd(22)}${percent(general).padEnd(16)}${percent(nearest).padEnd(13)}${percent(one).padEnd(8)}${percent(scattered).padEnd(11)}${armies[side].name}, ${armies[side].general}  ${says}`);
  });
}

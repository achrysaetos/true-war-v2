/**
 * Fights many battles and reports what would make a player ask "why is my army doing this?".
 *   npm run hunt                      300 battles under this copy's rules
 *   npm run hunt -- --battles 1000 --rules ../other/src --out faults
 *   npm run hunt -- --from 300        the 300 after those
 *   npm run hunt -- --battle carrhae   only that battle, drawn anew each time
 *   npm run hunt -- --trials          the commanders' plans and the trial plans of every battle, worst units first
 *   npm run hunt -- --case faults/stuck.json     one saved battle, told second by second
 */
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { availableParallelism } from "node:os";
import { resolve } from "node:path";
import { pathToFileURL } from "node:url";
import { parseArgs } from "node:util";
import { isMainThread, parentPort, Worker } from "node:worker_threads";
import type { Recording, Scenario, Simulate } from "../shared/types.ts";
import { type Case, draw, WISER } from "./cases.ts";
import { examine, type Fault, FAULTS, margin, shrink } from "./faults.ts";

const { values: ask } = parseArgs({ options: { battles: { type: "string", default: "300" }, from: { type: "string", default: "0" }, rules: { type: "string", default: resolve(import.meta.dirname, "..") }, out: { type: "string" }, show: { type: "string", default: "20" }, battle: { type: "string" }, trials: { type: "boolean" }, case: { type: "string" } } });
const load = (file: string) => import(pathToFileURL(resolve(ask.rules, file)).href);
const { simulate } = (await load("rules/simulate.ts")) as { simulate: Simulate };
<<<<<<< HEAD
const { battles } = (await load("battles/all.ts")) as { battles: Scenario[] };
/** A battle can be hunted by its id before it is offered to players. */
const reals = ask.battle ? [((await load(`battles/${ask.battle}.ts`)) as Record<string, Scenario>)[ask.battle]] : battles;
=======
const { every } = (await load("battles/all.ts")) as { every: Scenario[] };
const reals = ask.battle ? every.filter((b) => b.id === ask.battle) : every;
if (!reals.length) throw new Error(`No battle ${ask.battle}: there are ${every.map((b) => b.id).join(", ")}`);
>>>>>>> origin/claude/project-thread-6z3w3p
const pick = (n: number) => draw(n, reals, Boolean(ask.battle));

/** Faults that look alike are counted together. */
const key = (f: Fault) => (f.about ? `${f.kind} (${f.about})` : f.kind);
const tell = (f: Fault) => `${f.time.toFixed(1).padStart(6)} s  ${f.kind}: ${f.unit ?? "the battle"} ${FAULTS[f.kind]} (${f.detail})`;

function story(c: Case, { frames, step, happenings, outcome }: Recording) {
  c.scenario.units.forEach((u, i) => {
    const o = c.plans[u.side].find((o) => o.unit === u.id)!;
    const p = (v: { x: number; y: number }) => `${v.x.toFixed(0)},${v.y.toFixed(0)}`;
    console.log(`\n${u.id} (side ${u.side}, ${u.men} ${u.kind}): ${[o.start.at, ...o.path].map(p).join(" > ")}${o.target ? ` onto ${o.target}` : ""}`);
    let last = "";
    frames.forEach((f, n) => {
      const s = f[i];
      const now = `${s.doing}${s.foe >= 0 ? ` ${c.scenario.units[s.foe].id}` : ""}${s.hit && s.hit !== "front" ? ` hit in the ${s.hit}` : ""}`;
      if (now !== last) console.log(`${(n * step).toFixed(1).padStart(7)} s  ${p(s.at).padEnd(8)} ${s.men.toFixed(0).padStart(4)} men  morale ${s.morale.toFixed(2)}  ${now}`);
      last = now;
    });
    for (const h of happenings) if (h.unit === i && h.kind === "reflex") console.log(`${h.time.toFixed(1).padStart(7)} s  reflex: ${h.what}`);
  });
  console.log(`\n${outcome.time.toFixed(0)} s: winner ${outcome.winner}. ${outcome.why}`);
}

type Job = { n: number } | { c: Case; fault: Fault };
type Done = Fault[] | Case;

function work(job: Job): Done {
  if ("c" in job) return shrink(simulate, job.c, job.fault);
  return examine(simulate, pick(job.n)).faults;
}

/** Shares the jobs out between the machine's processors. Answers come in the order of the jobs. */
async function all<T extends Done>(jobs: Job[]): Promise<T[]> {
  const done: T[] = [];
  let next = 0;
  await Promise.all(Array.from({ length: Math.min(jobs.length, availableParallelism()) }, () => new Promise<void>((finish, fail) => {
    const hand = new Worker(new URL(import.meta.url), { argv: process.argv.slice(2) });
    const give = () => {
      if (next === jobs.length) return void hand.terminate().then(() => finish());
      const n = next++;
      hand.once("message", (answer: T) => ((done[n] = answer), give()));
      hand.postMessage(jobs[n]);
    };
    hand.once("error", fail);
    give();
  })));
  return done;
}

if (!isMainThread) {
  parentPort!.on("message", (job: Job) => parentPort!.postMessage(work(job)));
} else if (ask.case) {
  const c = JSON.parse(readFileSync(ask.case, "utf8")) as Case;
  const { faults, recording } = examine(simulate, c);
  if (recording) story(c, recording);
  console.log(`\n${faults.map(tell).join("\n") || "Nothing odd."}`);
} else if (ask.trials) {
  const { trialsOf } = (await load("battles/trials.ts")) as typeof import("../battles/trials.ts");
  for (const { id, title } of reals) {
    const { scenario, trials } = await trialsOf(id);
    for (const { name, plan } of trials) {
      const c: Case = { name, scenario, plans: [plan, scenario.armies[1].plan] };
      const { faults, recording } = examine(simulate, c);
      console.log(`\n${title}, ${name}: ${recording?.outcome.time.toFixed(0)} s, winner ${recording?.outcome.winner}`);
      const kinds = new Map<string, Fault[]>();
      for (const f of faults) kinds.set(key(f), [...(kinds.get(key(f)) ?? []), f]);
      for (const [kind, all] of kinds) console.log(`  ${String(all.length).padStart(3)}  ${kind}: ${all.toSorted((a, b) => b.weight - a.weight).slice(0, 3).map((f) => `${f.unit ?? "battle"} at ${f.time.toFixed(0)} s, ${f.detail}`).join("; ")}`);
    }
  }
} else {
  const found = new Map<string, { battles: number; n: number | null; c: Case; worst: Fault }>();
  const add = (n: number | null, c: Case, faults: Fault[]) => {
    const worst = new Map<string, Fault>();
    for (const f of faults) {
      if (f.weight > (worst.get(key(f))?.weight ?? -1)) worst.set(key(f), f);
    }
    for (const [key, f] of worst) {
      const known = found.get(key);
      // Of two alike, the battle with fewer units is the easier one to understand.
      const keep = known && known.c.scenario.units.length <= c.scenario.units.length;
      found.set(key, { battles: (known?.battles ?? 0) + 1, ...(keep ? { n: known.n, c: known.c, worst: known.worst } : { n, c, worst: f }) });
    }
  };
  const count = Number(ask.battles);
  const numbers = Array.from({ length: count }, (_, i) => Number(ask.from) + i);
  const seen = await all<Fault[]>(numbers.map((n) => ({ n })));
  seen.forEach((faults, i) => add(numbers[i], pick(numbers[i]), faults));
  const clean = seen.filter((faults) => !faults.length).length;
  for (const { name, better, worse } of WISER) {
    const [good, bad] = [better, worse].map((c) => margin(c.scenario, simulate(c.scenario, c.plans)));
    if (good < bad + 0.02) add(null, better, [{ kind: "foolish", unit: null, time: 0, weight: 1 + bad - good, about: name, detail: `${name}: ${good.toFixed(2)} against ${bad.toFixed(2)}` }]);
  }
  const middle = (a: number[]) => a.toSorted((x, y) => x - y)[a.length >> 1];
  console.log(`${count} battles, ${clean} with nothing odd.`);
  for (const [i, { title }] of reals.entries()) {
    const fights = Array.from({ length: 9 }, () => examine(simulate, draw(i, reals, true)));
    console.log(`${title} as it was: ${middle(fights.map((f) => f.took)).toFixed(1)} ms to fight, ${fights[0].recording?.outcome.time.toFixed(0)} s to watch.`);
  }
  console.log();
  if (ask.out) mkdirSync(ask.out, { recursive: true });
  const most = [...found].sort((a, b) => b[1].battles - a[1].battles);
  const show = Number(ask.show);
  const small = ask.out ? await all<Case>(most.slice(0, show).map(([, { c, worst }]) => ({ c, fault: worst }))) : [];
  most.slice(0, show).forEach(([key, { battles, n, c, worst }], i) => {
    console.log(`${String(battles).padStart(4)}  ${key}: ${FAULTS[worst.kind]}\n      in "${c.name}"${n === null ? "" : ` (battle ${n})`}, ${worst.unit ?? "the battle"} at ${worst.time.toFixed(1)} s: ${worst.detail}`);
    if (!ask.out) return;
    const file = resolve(ask.out, `${key.replace(/[^a-z]+/gi, "-").replace(/-$/, "")}.json`);
    writeFileSync(file, JSON.stringify(small[i], null, 1));
    console.log(`      ${small[i].scenario.units.length} units: ${file}`);
  });
  if (most.length > show) console.log(`\nand ${most.length - show} rarer kinds (--show ${most.length} for all).`);
}

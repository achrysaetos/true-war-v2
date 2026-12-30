/**
 * Fights many battles and reports what would make a player ask "why is my army doing this?".
 *   npm run hunt                      300 battles under this copy's rules
 *   npm run hunt -- --battles 1000 --rules ../other/src --out faults
 *   npm run hunt -- --from 300        the 300 after those
 *   npm run hunt -- --steady          how often each trial plan at Cannae keeps its winner when every point moves by a metre
 *   npm run hunt -- --case faults/stuck.json     one saved battle, told second by second
 */
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { availableParallelism } from "node:os";
import { resolve } from "node:path";
import { pathToFileURL } from "node:url";
import { parseArgs } from "node:util";
import { isMainThread, parentPort, Worker } from "node:worker_threads";
import type { Plan, Recording, Scenario, Simulate } from "../shared/types.ts";
import { type Case, dice, draw, nudged, WISER } from "./cases.ts";
import { examine, type Fault, FAULTS, margin, shrink } from "./faults.ts";

const { values: ask } = parseArgs({ options: { battles: { type: "string", default: "300" }, from: { type: "string", default: "0" }, rules: { type: "string", default: resolve(import.meta.dirname, "..") }, out: { type: "string" }, show: { type: "string", default: "20" }, steady: { type: "boolean" }, case: { type: "string" } } });
const load = (file: string) => import(pathToFileURL(resolve(ask.rules, file)).href);
const { simulate } = (await load("rules/simulate.ts")) as { simulate: Simulate };
const { cannae } = (await load("battles/cannae.ts")) as { cannae: Scenario };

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
type Done = { faults: Fault[]; time: number } | Case;

function work(job: Job): Done {
  if ("c" in job) return shrink(simulate, job.c, job.fault);
  const { faults, recording } = examine(simulate, draw(job.n, cannae));
  return { faults, time: recording?.outcome.time ?? 0 };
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
} else if (ask.steady) {
  const { trials } = (await load("battles/cannae.plans.ts")) as { trials: { name: string; plan: Plan }[] };
  const enemy = cannae.armies[1].plan;
  const tries = 30;
  for (const { name, plan } of trials) {
    const won = simulate(cannae, [plan, enemy]).outcome.winner;
    let same = 0;
    for (let n = 1; n <= tries; n++) if (simulate(cannae, [nudged(plan, dice(n)), enemy]).outcome.winner === won) same++;
    console.log(`${same < tries ? "UNSTEADY" : "steady  "}  ${name.padEnd(54)} ${won === null ? "nobody" : cannae.armies[won].name} wins, and still does in ${same} of ${tries}`);
  }
} else if (ask.case) {
  const c = JSON.parse(readFileSync(ask.case, "utf8")) as Case;
  const { faults, recording } = examine(simulate, c);
  if (recording) story(c, recording);
  console.log(`\n${faults.map(tell).join("\n") || "Nothing odd."}`);
} else {
  const found = new Map<string, { battles: number; n: number | null; c: Case; worst: Fault }>();
  const add = (n: number | null, c: Case, faults: Fault[]) => {
    const worst = new Map<string, Fault>();
    for (const f of faults) {
      const key = f.about ? `${f.kind} (${f.about})` : f.kind;
      if (f.weight > (worst.get(key)?.weight ?? -1)) worst.set(key, f);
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
  const answers = await all<{ faults: Fault[]; time: number }>(numbers.map((n) => ({ n })));
  const seen = answers.map((a, i) => ({ n: numbers[i], ...a }));
  for (const { n, faults } of seen) add(n, draw(n, cannae), faults);
  const real = seen.filter(({ n }) => n % 3 === 0);
  const took = real.slice(0, 20).map(({ n }) => examine(simulate, draw(n, cannae)).took);
  const clean = seen.filter(({ faults }) => !faults.length).length;
  for (const { name, better, worse } of WISER) {
    const [good, bad] = [better, worse].map((c) => margin(c.scenario, simulate(c.scenario, c.plans)));
    if (good < bad + 0.02) add(null, better, [{ kind: "foolish", unit: null, time: 0, weight: 1 + bad - good, about: name, detail: `${name}: ${good.toFixed(2)} against ${bad.toFixed(2)}` }]);
  }
  const middle = (a: number[]) => a.toSorted((x, y) => x - y)[a.length >> 1];
  console.log(`${count} battles, ${clean} with nothing odd. ${cannae.title}: ${middle(took).toFixed(1)} ms to fight, ${middle(real.map((r) => r.time)).toFixed(0)} s to watch (middle values).\n`);
  if (ask.out) mkdirSync(ask.out, { recursive: true });
  const most = [...found].sort((a, b) => b[1].battles - a[1].battles);
  const show = Number(ask.show);
  const small = ask.out ? await all<Case>(most.slice(0, show).map(([, { c, worst }]) => ({ c, fault: worst }))) : [];
  most.slice(0, show).forEach(([key, { battles, n, c, worst }], i) => {
    console.log(`${String(battles).padStart(4)}  ${key}: ${FAULTS[worst.kind]}\n      in "${c.name}"${n === null ? "" : ` (battle ${n})`}, ${worst.unit ?? "the battle"} at ${worst.time.toFixed(1)} s: ${worst.detail}`);
    if (!ask.out) return;
    const file = resolve(ask.out, `${key.replace(/[^a-z]+/gi, "-").replace(/-$/, "")}.json`);
    writeFileSync(file, JSON.stringify({ ...small[i], scenario: { ...small[i].scenario, story: "" } }, null, 1));
    console.log(`      ${small[i].scenario.units.length} units: ${file}`);
  });
  if (most.length > show) console.log(`\nand ${most.length - show} rarer kinds (--show ${most.length} for all).`);
}

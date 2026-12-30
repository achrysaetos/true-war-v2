/**
 * Fights many battles and reports what would make a player ask "why is my army doing this?".
 *   npm run hunt                      300 battles under this copy's rules
 *   npm run hunt -- --battles 1000 --rules ../other/src --out faults
 *   npm run hunt -- --case faults/stuck.json     one saved battle, told second by second
 */
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { availableParallelism } from "node:os";
import { resolve } from "node:path";
import { pathToFileURL } from "node:url";
import { parseArgs } from "node:util";
import { isMainThread, parentPort, Worker, workerData } from "node:worker_threads";
import type { Recording, Scenario, Simulate } from "../shared/types.ts";
import { type Case, draw, WISER } from "./cases.ts";
import { examine, type Fault, FAULTS, margin, shrink } from "./faults.ts";

const { values: ask } = parseArgs({ options: { battles: { type: "string", default: "300" }, rules: { type: "string", default: resolve(import.meta.dirname, "..") }, out: { type: "string" }, show: { type: "string", default: "20" }, case: { type: "string" } } });
const load = (file: string) => import(pathToFileURL(resolve(ask.rules, file)).href);
const { simulate } = (await load("rules/simulate.ts")) as { simulate: Simulate };
const { cannae } = (await load("battles/cannae.ts")) as { cannae: Scenario };

interface Seen {
  n: number;
  faults: Fault[];
  /** How long the battle is to watch. */
  time: number;
}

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

/** Shares the battles out between the machine's processors. */
async function fightAll(count: number): Promise<Seen[]> {
  const hands = Math.min(count, availableParallelism());
  const shares = Array.from({ length: hands }, (_, hand) => new Promise<Seen[]>((done, fail) => {
    new Worker(new URL(import.meta.url), { argv: process.argv.slice(2), workerData: { hand, hands, count } }).once("message", done).once("error", fail);
  }));
  return (await Promise.all(shares)).flat().sort((a, b) => a.n - b.n);
}

if (!isMainThread) {
  const { hand, hands, count } = workerData as { hand: number; hands: number; count: number };
  const seen: Seen[] = [];
  for (let n = hand; n < count; n += hands) {
    const { faults, recording } = examine(simulate, draw(n, cannae));
    seen.push({ n, faults, time: recording?.outcome.time ?? 0 });
  }
  parentPort!.postMessage(seen);
} else if (ask.case) {
  const c = JSON.parse(readFileSync(ask.case, "utf8")) as Case;
  const { faults, recording } = examine(simulate, c);
  if (recording) story(c, recording);
  console.log(`\n${faults.map(tell).join("\n") || "Nothing odd."}`);
} else {
  const found = new Map<string, { battles: number; c: Case; worst: Fault }>();
  const add = (c: Case, faults: Fault[]) => {
    const worst = new Map<string, Fault>();
    for (const f of faults) {
      const key = f.about ? `${f.kind} (${f.about})` : f.kind;
      if (f.weight > (worst.get(key)?.weight ?? -1)) worst.set(key, f);
    }
    for (const [key, f] of worst) {
      const known = found.get(key);
      // Of two alike, the battle with fewer units is the easier one to understand.
      const keep = known && known.c.scenario.units.length <= c.scenario.units.length;
      found.set(key, { battles: (known?.battles ?? 0) + 1, ...(keep ? { c: known.c, worst: known.worst } : { c, worst: f }) });
    }
  };
  const count = Number(ask.battles);
  const seen = await fightAll(count);
  for (const { n, faults } of seen) add(draw(n, cannae), faults);
  const real = seen.filter(({ n }) => n % 3 === 0);
  const took = real.slice(0, 20).map(({ n }) => examine(simulate, draw(n, cannae)).took);
  const clean = seen.filter(({ faults }) => !faults.length).length;
  for (const { name, better, worse } of WISER) {
    const [good, bad] = [better, worse].map((c) => margin(c.scenario, simulate(c.scenario, c.plans)));
    if (good < bad + 0.02) add(better, [{ kind: "foolish", unit: null, time: 0, weight: 1 + bad - good, about: name, detail: `${name}: ${good.toFixed(2)} against ${bad.toFixed(2)}` }]);
  }
  const middle = (a: number[]) => a.toSorted((x, y) => x - y)[a.length >> 1];
  console.log(`${count} battles, ${clean} with nothing odd. ${cannae.title}: ${middle(took).toFixed(1)} ms to fight, ${middle(real.map((r) => r.time)).toFixed(0)} s to watch (middle values).\n`);
  if (ask.out) mkdirSync(ask.out, { recursive: true });
  const most = [...found].sort((a, b) => b[1].battles - a[1].battles);
  const show = Number(ask.show);
  for (const [key, { battles, c, worst }] of most.slice(0, show)) {
    console.log(`${String(battles).padStart(4)}  ${key}: ${FAULTS[worst.kind]}\n      in "${c.name}", ${worst.unit ?? "the battle"} at ${worst.time.toFixed(1)} s: ${worst.detail}`);
    if (!ask.out) continue;
    const small = worst.kind === "foolish" ? c : shrink(simulate, c, worst);
    const file = resolve(ask.out, `${key.replace(/[^a-z]+/gi, "-").replace(/-$/, "")}.json`);
    writeFileSync(file, JSON.stringify({ ...small, scenario: { ...small.scenario, story: "" } }, null, 1));
    console.log(`      ${small.scenario.units.length} units: ${file}`);
  }
  if (most.length > show) console.log(`\nand ${most.length - show} rarer kinds (--show ${most.length} for all).`);
}

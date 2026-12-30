import assert from "node:assert/strict";
import { test } from "node:test";
import type { Doing, Recording, Simulate, UnitState } from "../shared/types.ts";
import { battle, type Case, draw } from "./cases.ts";
import { examine, exchanged, type FaultKind, mirrored, watch } from "./faults.ts";

const STEP = 0.25;
const base = () => battle("test", { blue: { side: 0, at: [300, 100], path: [[300, 300]] }, red: { side: 1, at: [300, 450] } });

/** A recording in which blue does what the script says and red stands still. */
function film(c: Case, seconds: number, blue: (t: number, s: UnitState) => Partial<UnitState>, red: (t: number, s: UnitState) => Partial<UnitState> = () => ({})): Recording {
  const frames = Array.from({ length: seconds / STEP + 1 }, (_, f) =>
    c.scenario.units.map((u, i): UnitState => {
      const s: UnitState = { ...structuredClone(c.plans[u.side].find((o) => o.unit === u.id)!.start), depth: 10, men: 400, morale: 1, doing: "stand", because: "hold", foe: -1, hit: null, passed: 0 };
      return { ...s, ...[blue, red][i]?.(f * STEP, s) };
    }));
  return { step: STEP, frames, happenings: [], outcome: { winner: 0, time: seconds, why: "", lost: [0, 0] } };
}
const march = (t: number): Partial<UnitState> => (t < 40 ? { at: { x: 300, y: 100 + 5 * t }, doing: "march" } : { at: { x: 300, y: 300 } });
const kinds = (c: Case, r: Recording): FaultKind[] => [...new Set(watch(c.scenario, c.plans, r).map((f) => f.kind))];

test("a unit that walks its path and holds there is not odd", () => {
  assert.deepEqual(kinds(base(), film(base(), 50, march)), []);
});

const odd: [FaultKind, number, (t: number, s: UnitState) => Partial<UnitState>, ((t: number) => Partial<UnitState>)?][] = [
  ["stuck", 15, (t) => march(Math.min(t, 3))],
  ["strays", 20, (t) => ({ at: { x: 300 + 3 * t, y: 100 + 4 * t }, doing: "march" })],
  ["wanders", 90, (t) => (t < 40 ? march(t) : { at: { x: 300 + 25 * Math.sin(t / 4), y: 300 }, doing: "march" })],
  ["jitters", 10, (t) => ({ ...march(t), doing: (Math.floor(t * 2) % 2 ? "march" : "stand") as Doing })],
  ["jitters", 10, (t) => ({ ...march(t), facing: Math.PI / 2 + (Math.floor(t * 2) % 2) * 0.1 })],
  ["jumps", 10, (t) => march(t > 5 ? t + 5 : t)],
  ["jumps", 10, (t) => ({ ...march(t), facing: t > 5 ? -1.5 : 1.5 })],
  ["helpless", 10, () => ({ at: { x: 300, y: 300 } }), () => ({ at: { x: 300, y: 312 }, doing: "fight", foe: 0 })],
  ["ghost", 45, march, () => ({ at: { x: 300, y: 200 }, width: 80, depth: 40 })],
  ["unexplained", 45, (t) => (t < 40 ? march(t) : { at: { x: 300, y: 300 }, doing: "pursue", foe: 1 })],
  ["panics", 10, (t) => (t < 5 ? march(t) : { at: { x: 300, y: 125 }, doing: "rout", morale: 0 })],
  ["leaves", 10, (t) => ({ at: { x: 300, y: 100 - 15 * t }, doing: "march" })],
  ["nonsense", 10, (t) => ({ ...march(t), men: 400 + t })],
  ["lull", 70, march],
  ["lull", 70, (t) => (t < 40 ? march(t) : { at: { x: 300, y: 300 }, doing: "fallBack" })],
  ["wanders", 90, (t) => ({ at: { x: 300 + 25 * Math.sin(t / 4), y: 150 }, doing: "march" })],
  ["foresees", 30, (t) => ({ ...march(t), foe: 1 }), () => ({ hidden: true })],
  ["slides", 30, (t) => ({ at: { x: 300 + 5 * t, y: 100 }, doing: "march" })],
];
odd.forEach(([kind, seconds, blue, red], n) => {
  test(`finds planted fault ${n + 1}: ${kind}`, () => assert.ok(kinds(base(), film(base(), seconds, blue, red)).includes(kind), kinds(base(), film(base(), seconds, blue, red)).join()));
});

test("finds a friend who only watches, and friends who stand in each other", () => {
  const c = battle("test", { blue: { side: 0, at: [300, 100] }, red: { side: 1, at: [300, 112] }, friend: { side: 0, at: [360, 100] } });
  const fight = (foe: number) => () => ({ doing: "fight" as const, foe });
  assert.deepEqual(kinds(c, film(c, 20, fight(1), fight(0))), ["bystander"]);
  const slid = film(c, 20, fight(1), fight(0));
  slid.frames.forEach((f, n) => (f[2] = { ...f[2], doing: "fight", foe: 1, at: { x: 360 - Math.min(50, n), y: 100 } }));
  assert.ok(kinds(c, slid).includes("stacked"));
});

test("finds a unit forgotten after its fight, but not one that is still busy", () => {
  const c = battle("test", { blue: { side: 0, at: [300, 100], path: [[300, 300]] }, red: { side: 1, at: [300, 312] } });
  const until = (end: number) => film(c, 120, (t) => ({ ...march(t), ...(t > 40 && t < end && { doing: "fight" as const, foe: 1 }) }), (t) => (t > 40 && t < end ? { doing: "fight", foe: 0 } : { at: { x: 300, y: 450 } }));
  assert.ok(kinds(c, until(50)).includes("waits"));
  assert.ok(!kinds(c, until(110)).includes("waits"));
});

test("finds units that break too suddenly or all at once, and an end that nobody has earned", () => {
  const c = battle("test", Object.fromEntries([0, 1, 2, 3, 4].flatMap((n) => [[`blue-${n}`, { side: 0 as const, at: [100 + 80 * n, 100] as [number, number] }], [`red-${n}`, { side: 1 as const, at: [100 + 80 * n, 300] as [number, number] }]])));
  /** Every red unit loses heart from its own moment on, runs so many seconds later, and blue, as strong as it is told, walks on after 60 s or not. */
  const ends = (starts: number[], takes: number, left: number, walks: boolean): FaultKind[] => {
    const r = film(c, 75, () => ({}));
    r.outcome.time = 60;
    r.frames.forEach((f, n) => f.forEach((s, i) => {
      const [t, { side, id }] = [n * STEP, c.scenario.units[i]];
      const gone = t - starts[Number(id.at(-1))];
      if (side === 0) f[i] = { ...s, morale: left, ...(walks && t > 60 && { doing: "march", at: { x: s.at.x, y: s.at.y + t - 60 } }) };
      else if (gone > 0) f[i] = { ...s, morale: Math.max(0, 1 - gone / takes), men: 300, ...(gone >= takes && { doing: "rout" }) };
    }));
    r.happenings = c.scenario.units.flatMap((u, unit) => (u.side ? [{ kind: "break" as const, unit, foe: -1, time: starts[Number(u.id.at(-1))] + takes } as Recording["happenings"][number]] : []));
    return kinds(c, r).filter((k) => ["sudden", "herd", "even", "frozen"].includes(k)).sort();
  };
  assert.deepEqual(ends([0, 5, 10, 15, 20], 40, 1, true), []);
  assert.deepEqual(ends([0, 10, 20, 30, 40], 15, 1, true), ["sudden"]);
  assert.deepEqual(ends([20, 20, 20, 20, 20], 40, 1, true), ["herd"]);
  assert.deepEqual(ends([0, 5, 10, 15, 20], 40, 1, false), ["frozen"]);
  assert.deepEqual(ends([0, 5, 10, 15, 25], 40, 0.05, true), ["even"]);
});

test("a rule that favours a side, or luck, or a hair's breadth is found", () => {
  const c = draw(1);
  /** Rules in which side 0 always ends with this share of its men. */
  const says = (left: (x: Case) => number): Simulate => (scenario, plans) => {
    const x = { name: "", scenario, plans };
    const men = 400 * left(x);
    const ends = (i: number) => () => (scenario.units[i].side === 0 ? { men } : {});
    return film(x, 1, ends(0), ends(1));
  };
  const found = (s: Simulate) => examine(s, { ...base(), other: base().plans }).faults.map((f) => f.kind);
  assert.ok(found(says(() => 0.5)).includes("unfair"));
  let n = 0;
  assert.ok(found(says(() => (n++ % 2 ? 0.4 : 1))).includes("moody"));
  const other = structuredClone(base().plans);
  other[0][0].start.at.x += 1;
  const cliff = examine(says(({ plans }) => (plans[0][0]?.start.at.x === 301 ? 0.1 : 1)), { ...base(), other }).faults;
  assert.ok(cliff.some((f) => f.kind === "flips"));
  assert.deepEqual(mirrored(mirrored(c)).plans[0][0].path.map((p) => Math.round(p.x)), c.plans[0][0].path.map((p) => Math.round(p.x)));
  assert.deepEqual(exchanged(c).plans[0].map((o) => o.unit), c.plans[1].map((o) => o.unit));
});

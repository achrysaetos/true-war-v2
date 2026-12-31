import assert from "node:assert/strict";
import { test } from "node:test";
import { alesia } from "../battles/alesia.ts";
import { cannae } from "../battles/cannae.ts";
import { pharsalus } from "../battles/pharsalus.ts";
import { teutoburg } from "../battles/teutoburg.ts";
import { thermopylae } from "../battles/thermopylae.ts";
import { simulate } from "../rules/simulate.ts";
import { moment } from "../shared/moment.ts";
import { musterRoll } from "./bodies.ts";
import { Drill } from "./drill.ts";
import { RATE, STEP } from "./men.ts";
import { Action, WORDS } from "./footage.ts";

const recording = simulate(cannae, [cannae.armies[0].plan, cannae.armies[1].plan]);
const roll = musterRoll(cannae), drill = new Drill(cannae), words = new Uint32Array(drill.people * WORDS), places = new Float32Array(words.buffer);
drill.take(recording);

/** Men on their feet in each unit, in the last picture written. */
const standing = () => roll.map(({ first, count }) => Array.from({ length: count }, (_, k) => (words[(first + k) * WORDS + 2] >>> 24) & 15).filter((life) => life !== 2).length);
const byTheRules = (time: number) => moment(recording, time / cannae.scale).map((s, u) => (s.men / cannae.units[u].men) * roll[u].count);

test("both armies stand on the field in full", () => {
  for (const side of [0, 1] as const) {
    const men = roll.reduce((n, r, u) => n + (cannae.units[u].side === side ? r.count : 0), 0);
    assert.ok(Math.abs(men - cannae.armies[side].strength) < 20, `${men}`);
  }
});

test("a battle taken up anywhere has everyone in place and as many fallen as the rules say", () => {
  for (const time of [0, 90, 250, 380]) {
    drill.raise(time);
    for (let k = 0; k < 4; k++) drill.step(STEP);
    drill.write(words);
    for (let i = 0; i < drill.people; i++) assert.ok(Number.isFinite(places[i * WORDS]) && Number.isFinite(places[i * WORDS + 1]), `man ${i} at ${time} s`);
    const want = byTheRules(drill.tick / 10), have = standing();
    moment(recording, drill.tick / 10 / cannae.scale).forEach((s, u) => s.doing === "gone" || assert.ok(Math.abs(have[u] - want[u]) <= 2, `${cannae.units[u].id} at ${time} s: ${have[u]} for ${want[u]}`));
  }
});

test("those whose arrow leads them off the field march away and do not flee", () => {
  const course = simulate(thermopylae, [thermopylae.armies[0].plan, thermopylae.armies[1].plan]);
  const unit = thermopylae.units.findIndex((u, i) => u.group === "allies" && course.frames.at(-1)![i].doing === "gone"), left = course.frames.findIndex((f) => f[unit].doing === "gone");
  const men = new Drill(thermopylae), page = new Uint32Array(men.people * WORDS), { first, count } = musterRoll(thermopylae)[unit];
  men.take(course);
  men.raise(left * course.step * thermopylae.scale - 3);
  for (let k = 0; k * STEP < 100; k++) men.step(STEP);
  men.write(page);
  for (let i = first; i < first + count; i++) assert.notEqual((page[i * WORDS + 2] >>> 8) & 255, Action.Flee);
});

test("a second line that comes up into the first stands back behind it, and nobody jumps", () => {
  const [front, rear] = ["legions-left-1", "second-left-1"].map((id) => cannae.units.findIndex((u) => u.id === id)), start = recording.frames[0], way = start[rear].at.y - start[front].at.y;
  const frames = Array.from({ length: 40 }, (_, k) => start.map((s, u) => (u === rear ? { ...s, doing: "march" as const, at: { x: s.at.x, y: s.at.y - way * Math.min(0.9, k / 40) } } : s)));
  const men = new Drill(cannae), [was, now] = [0, 1].map(() => new Uint32Array(men.people * WORDS)), at = (page: Uint32Array, i: number): [number, number] => [...new Float32Array(page.buffer, i * WORDS * 4, 2)] as [number, number];
  const each = (u: number): number[] => Array.from({ length: roll[u].count }, (_, k) => roll[u].first + k);
  men.take({ ...recording, frames, happenings: [] });
  men.raise(0);
  men.write(was);
  while ((men.tick / 10 / cannae.scale) < 39 * recording.step) {
    men.step(STEP);
    men.write(now);
    for (const i of each(rear)) assert.ok(Math.hypot(...at(now, i).map((v, k) => v - at(was, i)[k])) < (5 * 1.6 * STEP) / 10, `man ${i} at ${men.tick / 10} s`);
    was.set(now);
  }
  const taken = new Set(each(front).map((i) => at(now, i).map(Math.round).join()));
  assert.equal(each(rear).filter((i) => taken.has(at(now, i).map(Math.round).join())).length, 0);
});

test("the crews of scorpions stay beside them while they shoot", () => {
  const men = new Drill(alesia), page = new Uint32Array(men.people * WORDS), at = new Float32Array(page.buffer), crews = musterRoll(alesia).filter((_, u) => alesia.units[u].kind === "engines");
  const where = () => (men.write(page), crews.flatMap(({ first, count }) => Array.from({ length: count }, (_, k) => [at[(first + k) * WORDS], at[(first + k) * WORDS + 1]])));
  men.take(simulate(alesia, [alesia.armies[0].plan, alesia.armies[1].plan]));
  men.raise(0);
  const were = where();
  for (let k = 0; k * STEP < 40 * RATE; k++) men.step(STEP);
  where().forEach(([x, y], k) => assert.ok(Math.hypot(x - were[k][0], y - were[k][1]) < 3, `man ${k}`));
});

test("a marching column takes its time to become a line, and is there when the rules hold it for formed", () => {
  const course = simulate(teutoburg, [teutoburg.armies[0].plan, teutoburg.armies[1].plan]), unit = teutoburg.units.findIndex((u) => u.id === "nineteen-2"), forms = course.frames.findIndex((f, k) => k > 0 && f[unit].width > course.frames[k - 1][unit].width * 2);
  const men = new Drill(teutoburg), page = new Uint32Array(men.people * WORDS), at = new Float32Array(page.buffer), { first, count } = musterRoll(teutoburg)[unit], start = forms * course.step * teutoburg.scale;
  const where = () => (men.write(page), Array.from({ length: count }, (_, k): [number, number] => [at[(first + k) * WORDS], at[(first + k) * WORDS + 1]]));
  const gap = (a: [number, number][], b: [number, number][]) => a.reduce((n, [x, y], k) => n + Math.hypot(x - b[k][0], y - b[k][1]), 0) / count;
  const until = (second: number) => {
    while (men.tick / RATE < second) men.step(STEP);
    return where();
  };
  men.take(course);
  men.raise(start - 1);
  const [soon, half, done, later] = [1, 4, 11, 13].map((s) => until(start + s));
  assert.ok(gap(half, done) > 2, `${gap(half, done)} m still to go after 4 s`);
  assert.ok(gap(soon, half) < 4 * 2.5, `${gap(soon, half)} m in 3 s`);
  assert.ok(gap(done, later) < 0.5, `${gap(done, later)} m after they were formed`);
});

test("a block that turns quickly keeps its shape", () => {
  const unit = pharsalus.units.findIndex((u) => u.id === "third-3"), start = simulate(pharsalus, [pharsalus.armies[0].plan, pharsalus.armies[1].plan]).frames[0], { first, count } = musterRoll(pharsalus)[unit];
  const men = new Drill(pharsalus), page = new Uint32Array(men.people * WORDS), at = new Float32Array(page.buffer);
  /** Square metres the men take, whichever way they face: a block that melts into a crowd takes less. */
  const spread = (): number => {
    men.write(page);
    const p = Array.from({ length: count }, (_, k) => [at[(first + k) * WORDS], at[(first + k) * WORDS + 1]]), [x, y] = [0, 1].map((d) => p.reduce((n, v) => n + v[d], 0) / count), of = (f: (dx: number, dy: number) => number): number => p.reduce((n, v) => n + f(v[0] - x, v[1] - y), 0) / count;
    return Math.sqrt(of((dx) => dx * dx) * of((_, dy) => dy * dy) - of((dx, dy) => dx * dy) ** 2);
  };
  for (const turned of [1, 1.6, 2.6]) {
    const frames = Array.from({ length: 60 }, (_, k) => start.map((s, u) => (u === unit ? { ...s, facing: s.facing + turned * Math.min(1, Math.max(0, k - 10) / 10) } : s)));
    men.take({ step: 0.4, frames, happenings: [], outcome: { winner: null, time: 24, why: "", lost: [0, 0] } });
    men.raise(0);
    const whole = spread();
    while (men.tick / RATE < 23 * pharsalus.scale) men.step(STEP), assert.ok(spread() > whole * 0.85, `turned by ${turned}: ${spread()} of ${whole} at ${men.tick / RATE} s`);
  }
});

test("a line that walks to its side turns man by man, keeps its shape and fronts again", () => {
  const unit = pharsalus.units.findIndex((u) => u.id === "third-3"), start = simulate(pharsalus, [pharsalus.armies[0].plan, pharsalus.armies[1].plan]).frames[0], { first, count } = musterRoll(pharsalus)[unit];
  const men = new Drill(pharsalus), page = new Uint32Array(men.people * WORDS), { facing, at } = start[unit], right = facing - Math.PI / 2;
  // forty seconds to its right, and then it stands
  const frames = Array.from({ length: 140 }, (_, k) => start.map((s, u) => (u !== unit ? s : { ...s, doing: k < 100 ? "march" as const : "stand" as const, at: { x: at.x + Math.cos(right) * 0.6 * Math.min(k, 100), y: at.y + Math.sin(right) * 0.6 * Math.min(k, 100) } })));
  men.take({ step: 0.4, frames, happenings: [], outcome: { winner: null, time: 56, why: "", lost: [0, 0] } });
  /** The share of the men who look within 40 degrees of a way. */
  const look = (way: number): number => {
    men.write(page);
    return Array.from({ length: count }, (_, k) => Math.PI / 2 - (page[(first + k) * WORDS + 2] & 255) / 256 * Math.PI * 2).filter((f) => Math.cos(f - way) > 0.76).length / count;
  };
  men.raise(20 * pharsalus.scale);
  for (let k = 0; k < 12; k++) men.step(STEP);
  assert.ok(look(right) > 0.9, `${look(right)} look along the way`);
  men.raise(38 * pharsalus.scale);
  while (men.tick / RATE < 54 * pharsalus.scale) men.step(STEP);
  assert.ok(look(facing) > 0.9, `${look(facing)} look to the front again`);
});

test("winners who have no enemy left come out of their ranks and shout", () => {
  const { winner, time } = recording.outcome, u = cannae.units.findIndex((c, k) => c.side === winner && recording.frames.at(-1)![k].doing === "stand"), { first, count } = roll[u], at = () => Array.from({ length: count }, (_, k) => [places[(first + k) * WORDS], places[(first + k) * WORDS + 1]]);
  drill.raise(time * cannae.scale - 1);
  drill.write(words);
  const were = at(), shouted = new Set<number>();
  while (drill.tick / RATE < drill.lasts - 1) {
    drill.step(STEP);
    drill.write(words);
    for (let i = first; i < first + count; i++) if (((words[i * WORDS + 2] >>> 8) & 255) === Action.Shout) shouted.add(i);
  }
  assert.ok(shouted.size > count / 2, `${shouted.size} of ${count}`);
  assert.ok(at().filter(([x, y], k) => Math.hypot(x - were[k][0], y - were[k][1]) > 0.5).length > count / 2);
});

test("winners who chase the beaten run first and shout only once they have stopped", () => {
  const until = recording.frames.length, chasing = (u: number, k: number): boolean => recording.frames[k][u].doing === "pursue" && recording.frames[k][u].because === "over";
  const u = cannae.units.findIndex((_, i) => recording.frames.some((_, k) => chasing(i, k))), chase = recording.frames.flatMap((_, k) => (chasing(u, k) ? [k] : [])), { first, count } = roll[u];
  assert.ok(u >= 0 && chase.at(-1)! < until);
  const second = (k: number): number => k * recording.step * cannae.scale, doing = (action: number): number => Array.from({ length: count }, (_, k) => (words[(first + k) * WORDS + 2] >>> 8) & 255).filter((a) => a === action).length;
  drill.raise(second(chase[0]));
  let ran = 0;
  while (drill.tick / RATE < second(chase.at(-1)!) - 1) {
    drill.step(STEP);
    drill.write(words);
    ran = Math.max(ran, doing(Action.Run));
    assert.equal(doing(Action.Shout), 0);
  }
  assert.ok(ran > count / 4, `${ran} of ${count} ran`);
});

test("a unit that falters crumbles from the back, one that is only uneasy keeps its shape, and a steady one does not stir", () => {
  const unit = cannae.units.findIndex((u) => u.id === "centre-5"), start = recording.frames[0], { first, count } = roll[unit], men = new Drill(cannae), page = new Uint32Array(men.people * WORDS), at = new Float32Array(page.buffer);
  /** Metres from the first man to the last, along the way they face. */
  const depth = (morale: number): number => {
    men.take({ step: 0.4, frames: Array.from({ length: 30 }, () => start.map((s, u) => (u === unit ? { ...s, morale } : s))), happenings: [], outcome: { winner: null, time: 12, why: "", lost: [0, 0] } });
    men.raise(0);
    while (men.tick / RATE < 20) men.step(STEP);
    men.write(page);
    const { facing } = start[unit], ahead = Array.from({ length: count }, (_, k) => at[(first + k) * WORDS] * Math.cos(facing) + at[(first + k) * WORDS + 1] * Math.sin(facing));
    return Math.max(...ahead) - Math.min(...ahead);
  };
  const [steady, shaken, uneasy, falters] = [1, 0.65, 0.35, 0.25].map(depth);
  assert.ok(Math.abs(shaken - steady) < 0.5, `${shaken} for ${steady}`);
  assert.ok(uneasy < steady * 1.5, `${uneasy} for ${steady}`);
  assert.ok(falters > steady * 1.5 && falters > uneasy + 5, `${falters} for ${steady} and ${uneasy}`);
});

test("men who wait stand ready and shout once the enemy is near, and not before", () => {
  const [foot, enemy] = ["centre-5", "legions-centre-1"].map((id) => cannae.units.findIndex((u) => u.id === id)), start = recording.frames[0], middle = cannae.ground.width / 2;
  const page = new Uint32Array(drill.people * WORDS), front = 60 + start[foot].depth / 2 + start[enemy].depth / 2, pace = 1.5, step = 0.4;
  // the enemy comes on at a walk from 80 metres of the rules and is still coming at the end
  const frames = Array.from({ length: 125 }, (_, k) => start.map((s, u) =>
    u === foot ? { ...s, at: { x: middle, y: 60 }, facing: Math.PI / 2 } : u === enemy ? { ...s, at: { x: middle, y: front + 80 - k * step * pace }, facing: -Math.PI / 2, doing: "march" as const } : { ...s, doing: "gone" as const }));
  drill.take({ step, frames, happenings: [], outcome: { winner: null, time: 50, why: "", lost: [0, 0] } });
  drill.raise(0);
  const busy = (metres: number): number => {
    while (drill.tick / RATE < ((80 - metres) / pace) * cannae.scale) drill.step(STEP);
    drill.write(page);
    return Array.from({ length: roll[foot].count }, (_, k) => (page[(roll[foot].first + k) * WORDS + 2] >>> 8) & 255).filter((a) => a === Action.Guard || a === Action.Shout).length / roll[foot].count;
  };
  const [far, near] = [60, 6].map(busy);
  assert.equal(far, 0);
  assert.ok(near > 0.3, `${near} of them`);
});

test("riders whose charge strikes home are among the enemy at once", () => {
  const [horse, foot] = ["hasdrubal-1", "triarii-3"].map((id) => cannae.units.findIndex((u) => u.id === id)), start = recording.frames[0], facing = -Math.PI / 2, lands = 20, middle = cannae.ground.width / 2;
  // they stop as far off as the rules keep two bodies apart
  const front = 60 + start[foot].depth / 2 + 9 + start[horse].depth / 2;
  const frames = Array.from({ length: 40 }, (_, k) => start.map((s, u) =>
    u === foot ? { ...s, at: { x: middle, y: 60 }, facing } : u === horse ? { ...s, at: { x: middle, y: front + Math.max(0, lands - k) * 4 }, facing, doing: k < lands ? ("charge" as const) : ("fight" as const), foe: foot } : { ...s, doing: "gone" as const }));
  const page = new Uint32Array(drill.people * WORDS), place = new Float32Array(page.buffer), hit = lands * 0.4 * cannae.scale;
  drill.take({ step: 0.4, frames, happenings: [{ kind: "charge", unit: horse, foe: foot, time: lands * 0.4, at: { x: middle, y: 60 } }], outcome: { winner: null, time: 16, why: "", lost: [0, 0] } });
  drill.raise(hit - 10);
  while (drill.tick / RATE < hit + 4) drill.step(STEP);
  drill.write(page);
  const at = (u: number) => Array.from({ length: roll[u].count }, (_, k) => (roll[u].first + k) * WORDS).filter((w) => ((page[w + 2] >>> 24) & 15) === 0).map((w) => [place[w], place[w + 1]]), foes = at(foot);
  const among = at(horse).filter(([x, y]) => foes.some(([fx, fy]) => Math.hypot(fx - x, fy - y) < 3)).length;
  assert.ok(among > 40, `${among} riders`);
});

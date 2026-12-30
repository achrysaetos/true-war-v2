import assert from "node:assert/strict";
import { test } from "node:test";
import { alesia } from "../battles/alesia.ts";
import { cannae } from "../battles/cannae.ts";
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
  const course = simulate(teutoburg, [teutoburg.armies[0].plan, teutoburg.armies[1].plan]), unit = teutoburg.units.findIndex((u) => u.id === "eighteen-2"), forms = course.frames.findIndex((f, k) => k > 0 && f[unit].width > course.frames[k - 1][unit].width * 2);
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

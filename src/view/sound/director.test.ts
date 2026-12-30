import assert from "node:assert/strict";
import { test } from "node:test";
import type { Happening, Recording, Scenario, Side } from "../../shared/types.ts";
import { soundsFor } from "./cues.ts";
import { type BedName, Director, type Score, type Shot } from "./director.ts";
import { above, field, fight, happening, staged } from "./tools/staged.ts";

const KINDS = Object.keys({ contact: 0, charge: 0, flank: 0, rear: 0, volley: 0, reflex: 0, waver: 0, break: 0, destroyed: 0, general: 0, arrive: 0 } satisfies Record<Happening["kind"], 0>) as Happening["kind"][];

/** Plays from one second to another and gives every score. `beat` says how long each picture lasts. */
function watch(recording: Recording, { from = 0, to = 10, beat = () => 1 / 30, director = new Director(field), height = 300 } = {}) {
  const scores: Score[] = [];
  for (let time = from; ; ) {
    const seconds = beat();
    scores.push(director.update({ recording, time, mode: "watch", ear: above(height) }, seconds));
    if (time >= to) return { director, scores, shots: scores.flatMap((s) => s.shots) };
    time = Math.min(to, time + seconds);
  }
}
const loud = (s: Score, bed: BedName) => Math.hypot(...s.beds[bed].map((l) => l.gain));
const named = (shots: Shot[], what: string) => shots.filter((s) => s.sound.startsWith(what));
const isStill = (s: Score) => Object.values(s.beds).flat().every((l) => l.gain === 0);

test("every happening is heard, told of either side, in sounds that the battle has ready", () => {
  const ready = new Set(soundsFor(field).names);
  for (const kind of KINDS) for (const side of [0, 1] as const) {
    const { shots } = watch(happening(kind, side), { from: 4, to: 7 });
    assert.ok(named(shots, "").some((s) => s.gain > 0.05), `${kind} ${side}`);
    for (const s of shots) assert.ok(ready.has(s.sound), s.sound);
  }
});

test("single blows, feet and hooves are ready too", () => {
  const ready = new Set(soundsFor(field).names);
  const marching = staged({ changes: [{ doing: "march" }, { doing: "charge" }, { doing: "charge" }] });
  const shots = [...watch(fight(0), { height: 30 }).shots, ...watch(marching, { to: 8, height: 30 }).shots];
  assert.ok(named(shots, "shieldWood").length && named(shots, "tramp").length);
  for (const s of shots) assert.ok(ready.has(s.sound), s.sound);
});

test("the roar that carries the field is that of the side with the better of it", () => {
  const { scores: winning } = watch(fight(0)), { scores: losing } = watch(fight(1));
  const good = winning.at(-1)!, bad = losing.at(-1)!;
  assert.ok(loud(good, "roarMine") > 2 * loud(good, "roarTheirs"), "mine when I win");
  assert.ok(loud(bad, "roarTheirs") > 2 * loud(bad, "roarMine"), "theirs when I lose");
  assert.ok(loud(bad, "alarm") > 2 * loud(good, "alarm"), "alarm");
  assert.ok(loud(good, "alarm") < 0.35 * loud(good, "roarMine"), "alarm stays low when I win");
});

test("the player tells his own loss from the enemy's", () => {
  const heard = (kind: Happening["kind"], side: Side) => watch(happening(kind, side), { from: 4, to: 8 }).shots;
  const mine = heard("break", 0), theirs = heard("break", 1);
  assert.deepEqual(named(mine, "horn").map((s) => s.sound), ["horn.carnyx.withdraw"]);
  assert.equal(named(theirs, "horn").length, 0);
  assert.ok(named(mine, "dismay")[0].gain > 3 * named(theirs, "dismay")[0].gain);
  assert.equal(named(mine, "cheer")[0].sound, "cheer.roman");
  assert.equal(named(theirs, "cheer")[0].sound, "cheer.gaul");
  assert.ok(named(theirs, "cheer")[0].gain > 1.5 * named(mine, "cheer")[0].gain);
  assert.equal(named(heard("destroyed", 0), "horn").length, 0);
});

test("a break is heard once, however unevenly the pictures come", () => {
  let n = 0;
  for (const beat of [() => 0.016, () => 0.09, () => [0.01, 0.3, 0.05, 0.7][n++ % 4], () => 0.2]) assert.equal(named(watch(happening("break", 0), { from: 4, to: 9, beat }).shots, "dismay").length, 1);
});

test("two units that meet are one crash", () => {
  const met = (unit: number, foe: number, time: number): Happening => ({ time, kind: "contact", unit, foe, at: { x: 500, y: 350 } });
  const { shots } = watch(staged({ happenings: [met(0, 2, 3), met(2, 0, 3.2), met(0, 2, 6)] }), { to: 7 });
  assert.equal(named(shots, "crash").length, 2);
});

test("a charge is heard as the run begins, and not again while it presses on", () => {
  const told = [5, 5.2, 5.4].map((time): Happening => ({ time, kind: "charge", unit: 0, foe: 2, at: { x: 500, y: 350 } }));
  const recording = staged({ happenings: told, changes: [(t) => ({ doing: t < 3 ? "march" : t < 5 ? "charge" : "fight" })] });
  assert.equal(named(watch(recording, { from: 2, to: 2.9 }).shots, "cry").length, 0);
  assert.equal(named(watch(recording, { from: 2, to: 3.3 }).shots, "cry").length, 1);
  assert.equal(named(watch(recording, { from: 2, to: 7 }).shots, "cry").length, 1);
});

test("dragging the time line fires nothing it skipped and silences what was sounding", () => {
  const recording = happening("break", 0), { director } = watch(recording, { from: 4, to: 5.2 });
  for (const time of [9, 4.9, 1, 8]) {
    const s = director.update({ recording, time, mode: "watch", ear: above() }, 1 / 60);
    assert.ok(s.cut && isStill(s) && !s.shots.length, `${time}`);
  }
  assert.equal(watch(recording, { from: 8, to: 9.9, director }).shots.length, 0);
});

test("going back and playing on brings a moment back exactly", () => {
  const recording = happening("general", 1), play = (director?: Director) => watch(recording, { from: 4, to: 7, director });
  const first = play(), again = play(first.director);
  assert.ok(first.shots.length);
  assert.deepEqual(again.shots, first.shots);
});

test("a pause lets the battle fall silent and leaves wind and river", () => {
  const { director } = watch(fight(0), { to: 5 }), recording = fight(0);
  watch(recording, { from: 4.5, to: 5, director });
  const paused = Array.from({ length: 60 }, () => director.update({ recording, time: 5, mode: "watch", ear: above() }, 1 / 60));
  assert.ok(isStill(paused.at(-1)!));
  assert.equal(paused.filter((s) => s.cut).length, 1);
  assert.equal(paused.flatMap((s) => s.shots).length, 0);
  assert.ok(paused.at(-1)!.land.wind.gain > 0 && paused.at(-1)!.land.river.gain > 0);
});

test("the armies blow the advance as the battle starts, mine first, and only when it starts", () => {
  const { shots } = watch(staged({}), { to: 7 });
  const [mine, theirs] = named(shots, "horn");
  assert.deepEqual([mine.sound, theirs.sound, named(shots, "horn").length], ["horn.carnyx.advance", "horn.cornu.advance", 2]);
  assert.ok(mine.delay < theirs.delay);
  assert.equal(watch(staged({}), { from: 3, to: 7 }).shots.length, 0);
});

test("the end is heard once and tells who won", () => {
  const end = (winner: Side | null) => {
    const { director, shots, scores } = watch(staged({ winner }), { from: 6, to: 8 }), recording = staged({ winner });
    const after = Array.from({ length: 90 }, () => director.update({ recording, time: 8, mode: "watch", ear: above() }, 1 / 30));
    return { horns: named(shots, "horn").map((s) => s.sound).sort(), cheers: named(shots, "cheer"), cut: scores.some((s) => s.cut), after };
  };
  const won = end(0), lost = end(1), even = end(null);
  assert.deepEqual(won.horns, ["horn.carnyx.rally"]);
  assert.deepEqual(lost.horns, ["horn.carnyx.withdraw", "horn.cornu.rally"]);
  assert.deepEqual(even.horns, ["horn.carnyx.halt", "horn.cornu.halt"]);
  assert.ok(won.cheers.length > 1 && won.cheers[0].gain > 1.5 * lost.cheers[0].gain && even.cheers.length === 0);
});

test("cheering at the end is not cut off when the picture stands still", () => {
  const recording = staged({ winner: 0 }), { director } = watch(recording, { from: 6, to: 8 });
  for (let i = 0; i < 60; i++) {
    const s = director.update({ recording, time: 8, mode: "watch", ear: above() }, 1 / 30);
    assert.ok(!s.cut && !s.shots.length);
  }
});

test("many calls at once leave room for the weightiest", () => {
  const at = { x: 500, y: 350 }, charges = [0, 1].map((unit): Happening => ({ time: 5, kind: "charge", unit, foe: 2, at }));
  const losses = [0, 1].map((unit): Happening => ({ time: 5.6, kind: "break", unit, foe: 2, at })), others = [2, 3].map((unit): Happening => ({ time: 5.6, kind: "charge", unit, foe: 0, at }));
  const { shots } = watch(staged({ happenings: [...charges, ...losses, ...others] }), { from: 4, to: 7 });
  const ours = named(shots, "horn").filter((s) => s.slot === "horn0").map((s) => s.sound);
  assert.deepEqual(ours, ["horn.carnyx.charge", "horn.carnyx.withdraw"]);
  assert.ok(named(shots, "dismay").length);
  assert.ok(new Set(shots.map((s) => s.slot).filter((s) => s?.startsWith("cry"))).size <= 3);
});

test("cries and horns push the surf back for a while", () => {
  const { scores } = watch(happening("break", 0), { from: 4, to: 9.9 });
  assert.equal(scores[0].duck, 1);
  assert.ok(Math.min(...scores.map((s) => s.duck)) < 0.7);
  assert.equal(scores.at(-1)!.duck, 1);
});

test("a stranger's army is heard as well", () => {
  const strangers: Scenario = { ...field, units: field.units.map((u) => ({ ...u, people: "scythian" })) };
  assert.ok(watch(happening("break", 1), { from: 4, director: new Director(strangers) }).shots.length);
});

test("sounds from the picture's right come from the right, whichever way it looks", () => {
  const pan = (right: number) => new Director(field).update({ recording: staged({}), time: 0, mode: "watch", ear: { x: 300, y: 350, height: 100, right } }, 0).land.river.pan;
  assert.ok(pan(0) < -0.3 && pan(Math.PI) > 0.3);
});

function planning() {
  const director = new Director(field);
  const show = (recording: Recording, seconds: number) => {
    const scores: Score[] = [];
    for (let t = 0; t < seconds; t += 0.02) scores.push(director.update({ recording, time: 0, mode: "plan", ear: above(700) }, 0.02));
    return { shots: scores.flatMap((s) => s.shots.map((x) => x.sound)), pencil: scores.map((s) => s.land.pencil.gain > 0), scores };
  };
  return { director, show };
}
const placed = (unit: number, x: number) => staged({ changes: Array.from({ length: 4 }, (_, i) => (i === unit ? { at: { x, y: 330 } } : undefined)), winner: 1 });

test("while a plan is drawn there is a pencil, and at rest one sound for what was moved", () => {
  const { show } = planning();
  const first = show(staged({}), 1);
  assert.ok(!first.shots.length && !first.pencil.includes(true), "the first plan is not a change");
  for (let i = 1; i < 10; i++) {
    const s = show(placed(0, 500 + 5 * i), 0.1);
    assert.ok(s.pencil.every(Boolean) && !s.shots.length);
  }
  assert.deepEqual(show(placed(0, 545), 1).shots, ["settle.foot"]);
});

test("the sound of a rested drag fits the unit", () => {
  for (const [unit, sound] of [[0, "settle.foot"], [1, "settle.horse"]] as const) {
    const { show } = planning();
    show(staged({}), 0.5);
    const after = placed(unit, 700), s = show(after, 1);
    assert.deepEqual(s.shots, [sound]);
    assert.ok(s.scores.every(isStill));
    assert.equal(s.pencil.at(-1), false);
  }
});

test("a new path alone is a tick of the pencil", () => {
  const { show } = planning();
  show(staged({}), 0.5);
  assert.deepEqual(show(staged({ winner: 0 }), 1).shots, ["pencilTick"]);
});

test("coming back from the battle to the plan is quiet, and cuts what was sounding", () => {
  const { director, show } = planning(), recording = happening("break", 0);
  show(recording, 0.5);
  watch(recording, { from: 4, to: 5.2, director });
  const back = show(recording, 1);
  assert.ok(back.scores[0].cut);
  assert.deepEqual(back.shots, []);
  assert.ok(back.scores.every(isStill));
});

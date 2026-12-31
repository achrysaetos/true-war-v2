import assert from "node:assert/strict";
import { test } from "node:test";
import type { Area, Happening, Recording, Scenario, Side, Unit } from "../../shared/types.ts";
import { countryOf } from "./country.ts";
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
  const ready = new Set(soundsFor(field, countryOf(field.ground)).names);
  for (const kind of KINDS) for (const side of [0, 1] as const) {
    const { shots } = watch(happening(kind, side), { from: 4, to: 7 });
    assert.ok(named(shots, "").some((s) => s.gain > 0.02), `${kind} ${side}`);
    for (const s of shots) assert.ok(ready.has(s.sound), s.sound);
  }
});

test("single blows, feet and hooves are ready too", () => {
  const ready = new Set(soundsFor(field, countryOf(field.ground)).names);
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
  assert.ok(named(mine, "dismay")[0].gain > 0.8 * named(mine, "giveWay")[0].gain && !named(theirs, "dismay").length);
  assert.equal(named(mine, "cheer")[0].sound, "cheer.roman");
  assert.equal(named(theirs, "cheer")[0].sound, "cheer.gaul");
  assert.ok(named(theirs, "cheer")[0].gain > 1.5 * named(mine, "cheer")[0].gain);
  assert.equal(named(heard("destroyed", 0), "horn").length, 0);
});

test("a break is heard once, however unevenly the pictures come", () => {
  let n = 0;
  for (const beat of [() => 0.016, () => 0.09, () => [0.01, 0.3, 0.05, 0.7][n++ % 4], () => 0.2]) assert.equal(named(watch(happening("break", 0), { from: 4, to: 9, beat }).shots, "dismay").length, 1);
});

test("two units that meet are one crash, and those already at it are no news to each other", () => {
  const met = (unit: number, foe: number, time: number): Happening => ({ time, kind: "contact", unit, foe, at: { x: 500, y: 350 } });
  const { shots } = watch(staged({ seconds: 30, happenings: [met(0, 2, 3), met(2, 0, 3.2), met(0, 2, 6), met(1, 2, 8), met(3, 0, 11), met(3, 1, 14), met(0, 2, 28.5)] }), { to: 29 });
  assert.equal(named(shots, "crash").length, 4);
});

/** A charge that strikes at second 5, told as the rules do: first that it struck, then where. */
const charge = (unit: number, foe: number, where: "contact" | "flank" | "rear") => staged({ seconds: 10, happenings: (["charge", where] as const).map((kind) => ({ time: 5, kind, unit, foe, at: { x: 500, y: 350 } })), changes: Array.from({ length: 4 }, (_, i) => (i === unit ? (t: number) => ({ doing: t < 5 ? "charge" : "fight", foe }) : undefined)) });

test("a charge that strikes home is one blow above everything else, from high up too", () => {
  for (const height of [60, 300, 900]) for (const [unit, foe] of [[1, 2], [3, 0]]) for (const where of ["contact", "flank", "rear"] as const) {
    const { shots, scores } = watch(charge(unit, foe, where), { from: 4.5, to: 6, height }), blows = named(shots, "strike.horse");
    assert.equal(blows.length, 1);
    assert.ok(blows[0].key && shots.every((s) => s.gain <= blows[0].gain), `from ${height} m`);
    assert.equal(named(shots, "crash").length, 0);
    assert.ok(Math.min(...scores.map((s) => s.duck)) < 0.4);
  }
  assert.equal(named(watch(charge(0, 2, "rear"), { from: 4.5, to: 6 }).shots, "strike.foot").length, 1);
});

test("men who run shout even if they never strike, and those who spring from hiding shout as they strike", () => {
  const runs = staged({ changes: [(t) => ({ doing: t > 3 && t < 5 ? "charge" : "stand", foe: 2 })] });
  assert.equal(named(watch(runs, { from: 2, to: 7 }).shots, "cry").length, 1);
  const springs = staged({ happenings: [{ time: 5, kind: "charge", unit: 0, foe: 2, at: { x: 500, y: 350 } }] });
  assert.equal(named(watch(springs, { from: 4, to: 7 }).shots, "cry").length, 1);
});

test("foot that runs at a front clashes, and nothing steps back for it", () => {
  const { shots } = watch(charge(0, 2, "contact"), { from: 4.5, to: 6 });
  assert.deepEqual([...named(shots, "strike"), ...named(shots, "crash")].map((s) => [s.sound, s.key, s.turns]), [["strike.foot", false, false]]);
});

test("whoever breaks gives way with the same sound, far above a unit that wavers", () => {
  for (const side of [0, 1] as const) for (const height of [60, 900]) {
    const gone = named(watch(happening("break", side), { from: 4, to: 8, height }).shots, "giveWay"), shaken = watch(happening("waver", side), { from: 4, to: 8, height }).shots;
    assert.equal(gone.length, 1);
    assert.ok(gone[0].key && shaken.every((s) => !s.key && s.gain < 0.65 * gone[0].gain));
  }
});

test("the last break does not cover how the battle ended", () => {
  const { shots } = watch({ ...happening("break", 1), outcome: { winner: 0, time: 5.2, why: "", lost: [0, 0] } }, { from: 4, to: 8 });
  assert.ok(named(shots, "horn.carnyx.rally")[0].gain > 0.7 * named(shots, "giveWay")[0].gain);
});

test("riders who catch the beaten make them cry out", () => {
  const { shots } = watch(staged({ seconds: 12, changes: [undefined, (t) => ({ doing: t < 4 ? "stand" : "pursue", foe: 3 }), undefined, { doing: "rout" }] }), { from: 3, to: 11 });
  assert.ok(named(shots, "hurt").length);
});

test("an army that chases a beaten one yells now and then, and not without end", () => {
  const chase = (decided: number) => ({ ...staged({ seconds: 24, changes: [0, 1].map((i) => (t: number) => ({ doing: t < 2 ? "stand" : "pursue", foe: i + 2 }) as const) }), outcome: { winner: 0 as const, time: decided, why: "", lost: [0, 0] as [number, number] } });
  const yells = (decided: number) => named(watch(chase(decided), { from: 1, to: 22 }).shots, "cry").length;
  assert.ok(yells(1.5) >= 3 && yells(1.5) < 0.6 * yells(24), `${yells(1.5)} of ${yells(24)}`);
});

test("nothing strikes once the battle is decided", () => {
  const hit = (["contact", "charge", "rear"] as const).map((kind, i): Happening => ({ time: 6 + i, kind, unit: 1, foe: 3, at: { x: 640, y: 350 } }));
  const heard = (decided: number) => watch({ ...staged({ seconds: 12, happenings: hit }), outcome: { winner: 0, time: decided, why: "", lost: [0, 0] } }, { from: 3, to: 10 }).shots.filter((s) => /^(crash|strike)/.test(s.sound));
  assert.ok(heard(11).length === 3 && heard(5).length === 0);
});

/** How loud these scores are in all. */
const all = ({ scores, shots }: { scores: Score[]; shots: Shot[] }) => Math.hypot(...scores.flatMap((s) => Object.values(s.beds).flat().map((l) => l.gain / Math.sqrt(scores.length))), ...shots.map((s) => s.gain));

test("a battle starts quiet, grows to its height and falls away", () => {
  const grows = staged({ seconds: 90, changes: [0, 1, 2, 3].map((i) => (t: number) => ({ foe: (i + 2) % 4, morale: 0.7, hit: "front", doing: t < 60 && t > 10 + 12 * i ? "fight" : "stand" })), winner: 0 });
  for (const height of [60, 900]) {
    const [early, middle, late, after] = [5, 20, 55, 85].map((from) => all(watch(grows, { from, to: from + 3, height })));
    assert.ok(early < middle && middle < 0.7 * late && after < 0.4 * late, [early, middle, late, after].join(" "));
  }
});

test("a line that walks up to the enemy is heard to come nearer, falls silent and then runs", () => {
  /** Walks 1.5 m a second from 150 m away and runs the last 20. */
  const gap = (t: number) => Math.max(0, t < 80 ? 150 - 1.5 * t : 30 - 4 * (t - 80)), doing = (t: number) => (t < 80 ? "march" : gap(t) > 0 ? "charge" : "fight");
  const recording = staged({ seconds: 100, changes: [(t) => ({ at: { x: 500, y: 350 - gap(t) }, doing: doing(t), foe: 2 }), undefined, { at: { x: 500, y: 362 }, foe: 0 }], happenings: [{ time: 87.6, kind: "charge", unit: 0, foe: 2, at: { x: 500, y: 356 } }] });
  for (const height of [60, 900]) {
    const at = (from: number) => watch(recording, { from, to: from + 2, height }), [far, middle, near] = [20, 55, 77].map((t) => at(t).scores.at(-1)!);
    assert.ok(loud(far, "closing") < loud(middle, "closing") && 1.5 * loud(middle, "closing") < loud(near, "closing"));
    assert.ok(loud(far, "murmur") > 1.2 * loud(near, "murmur"));
    assert.ok(all(at(79.5)) > 1.3 * all(at(77)), "the run breaks out of the walk");
  }
});

test("the same fight is loudest beside it and fainter the higher the picture", () => {
  const [beside, above, far] = [30, 250, 900].map((height) => all(watch(fight(0), { from: 8, to: 11, height })));
  assert.ok(beside > 1.4 * above && above > 1.3 * far, [beside, above, far].join(" "));
});

test("everyday noise steps back while a unit breaks", () => {
  const at = { x: 500, y: 350 }, meets = (time: number): Happening => ({ time, kind: "contact", unit: 1, foe: 3, at }), falls: Happening = { time: 5, kind: "break", unit: 0, foe: 2, at };
  const crash = (happenings: Happening[]) => named(watch(staged({ seconds: 10, happenings }), { from: 4, to: 8 }).shots, "crash")[0].gain;
  assert.ok(crash([falls, meets(6)]) < 0.4 * crash([meets(6)]));
});

test("a pursuit is heard from its first yell until it ends, from high up too", () => {
  const hunt = staged({ seconds: 20, changes: [undefined, (t) => ({ doing: t < 4 ? "stand" : t < 14 ? "pursue" : "stand", foe: 2, at: { x: 640, y: 330 + 10 * Math.min(10, Math.max(0, t - 4)) } }), (t) => ({ doing: t < 3 ? "stand" : "rout" })] });
  const yells = (from: number, to: number) => named(watch(hunt, { from, to }).shots, "cry.numidian");
  assert.equal(yells(2, 3.8).length, 0);
  assert.equal(yells(2, 4.5).length, 1);
  assert.ok(yells(2, 13.9).length >= 3 && named(watch(hunt, { from: 2, to: 13.9, height: 900 }).shots, "gallop").every((s) => s.key && s.gain > 0.1));
  assert.equal(yells(14.5, 19).length, 0);
  assert.ok(named(watch(hunt, { from: 6, to: 8, height: 60 }).shots, "hurt").length === 0, "nobody cries out who is not caught");
  assert.ok(loud(watch(hunt, { from: 6, to: 8 }).scores.at(-1)!, "hoovesFar") > 0.05);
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

/** The staged field with other units on it, or other ground under it. */
const changed = (units: Partial<Unit>[], ground: Partial<Scenario["ground"]> = {}): Scenario => ({ ...field, ground: { ...field.ground, ...ground }, units: field.units.map((u, i) => ({ ...u, ...units[i] })) });
const HOST = changed([{ kind: "elephants", people: "war-elephant" }, { kind: "horseArcher", people: "horse-archer" }, { kind: "chariots", people: "scythed-chariot" }, { kind: "engines", people: "scorpion" }]);

test("beasts, chariots, drums, arrows and engines have their own sounds, and the battle has them ready", () => {
  const ready = new Set(soundsFor(HOST, countryOf(HOST.ground)).names), director = () => new Director(HOST);
  const { shots, scores } = watch(staged({ changes: [(t) => ({ doing: "charge", foe: 2, at: { x: 500, y: 330 + 3 * t } }), { doing: "shoot", foe: 2 }, (t) => ({ doing: "charge", foe: 0, at: { x: 640, y: 370 - 8 * t } }), { doing: "shoot", foe: 0 }] }), { to: 7.9, height: 60, director: director() });
  for (const bed of ["treads", "drums", "arrows", "wheels"] as const) {
    assert.ok(loud(scores.at(-1)!, bed) > 0.01, bed);
    assert.ok(ready.has(bed), bed);
  }
  for (const what of ["tread", "patter.arrow", "volley.arrow", "engineShot"]) assert.ok(named(shots, what).length, what);
  const heard = [...shots, ...KINDS.flatMap((kind) => ([0, 1] as const).flatMap((side) => watch(happening(kind, side), { from: 4, to: 7, director: director() }).shots))];
  assert.ok(named(heard, "trumpeting").length && !named(heard, "cry.libyan").length);
  for (const s of heard) assert.ok(ready.has(s.sound), s.sound);
});

test("a plain battle is not made to wait for sounds it never needs", () => {
  const { names } = soundsFor(changed(field.units.map(() => ({ kind: "heavy", people: "legionary" }))), countryOf(field.ground));
  for (const rare of ["treads", "wheels", "drums", "arrows", "engineShot", "hoof", "crash.horse", "rain", "waves", "leaves"] as const) assert.ok(!names.includes(rare), rare);
});

test("rain, sea and leaves are heard where they are", () => {
  const strip = (kind: Area["kind"], x: number): Area => ({ kind, outline: [{ x, y: 0 }, { x: x + 80, y: 0 }, { x: x + 80, y: 700 }, { x, y: 700 }] });
  const coast = changed([], { areas: [strip("sea", 0), strip("woods", 900)] }), wet = countryOf(coast.ground, 0.7);
  const at = (x: number, height = 60, country = wet) => new Director(coast, country).update({ recording: staged({}), time: 0, mode: "plan", ear: { x, y: 350, height, right: 0 } }, 0).land;
  assert.ok(at(100).waves.gain > 2 * at(900).waves.gain && at(940).leaves.gain > 2 * at(300).leaves.gain);
  assert.ok(at(500).rain.gain > at(500, 900).rain.gain && at(500, 900).rain.gain > 0.05);
  assert.equal(at(500, 60, countryOf(coast.ground)).rain.gain, 0);
  assert.equal(at(500).cicadas.gain, 0, "no cicada sings in the rain");
  assert.equal(at(500).river.gain, 0);
  const { names } = soundsFor(coast, wet);
  for (const name of ["rain", "waves", "leaves"] as const) assert.ok(names.includes(name), name);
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

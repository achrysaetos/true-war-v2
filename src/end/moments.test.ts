import assert from "node:assert/strict";
import { test } from "node:test";
import type { Happening, Recording, Scenario, Side, UnitState } from "../shared/types.ts";
import { moments, nameOf, tell, type Words } from "./moments.ts";

/** Two horse and two foot against three foot and a horse, 80 metres apart in a row. */
const names: [Side, string][] = [[0, "Horse"], [0, "Gauls"], [1, "Legion 1"], [1, "Legion 2"], [1, "Legion 3"], [1, "Roman cavalry"]];
const units = names.map(([side, name]) => ({ id: name, side, name, kind: name.endsWith("orse") ? ("cavalry" as const) : ("heavy" as const), people: "", men: name.endsWith("orse") ? 200 : 600 }));
const scenario = { units, ground: { areas: [] }, armies: [{ name: "Carthage", strength: 8000 }, { name: "Rome", strength: 20000 }] } as unknown as Scenario;
const at = (unit: number) => ({ x: unit * 80, y: 0 });
const happen = (time: number, kind: Happening["kind"], unit: number, foe = -1): Happening => ({ time, kind, unit, foe, at: at(unit) });

const AHEAD = { front: [30, 0], flank: [0, 60], rear: [-30, 0] };
/** Who fights whom, from which side of the other, from when until when. Everyone faces right. */
type Fight = [striker: number, struck: number, side: keyof typeof AHEAD, from: number, to: number];

function battle(winner: Side | null, fights: Fight[], happenings: Happening[], morale = [1, 1, 1, 1, 1, 1]): Recording {
  const frames = Array.from({ length: 201 }, (_, time) =>
    units.map((_, i): UnitState => {
      const fight = fights.find(([striker, , , from, to]) => striker === i && time >= from && time <= to);
      const [x, y] = fight ? AHEAD[fight[2]] : [0, 0];
      const where = at(fight ? fight[1] : i);
      return { at: { x: where.x + x, y: where.y + y }, facing: 0, width: 40, depth: 10, men: 1, morale: morale[i], doing: fight ? "fight" : "stand", because: "hold", foe: fight ? fight[1] : -1, hit: null, passed: 0 };
    }),
  );
  return { step: 1, frames, happenings, outcome: { winner, time: 200, why: "", lost: [0, 0] } };
}
const read = (words: Words) => words.map((w) => (typeof w === "number" ? nameOf(scenario, w) : w)).join("");
const story = (r: Recording) => moments(scenario, r).map((m) => { const { what, then } = tell(scenario, m); return [m.time, `${read(what)} ${read(then)}`.trim()]; });

const PINNED: Fight[] = [[1, 2, "front", 20, 109], [0, 2, "rear", 100, 109]];

test("a blow from behind outweighs the longer fight in front, and is credited with those who ran after it", () => {
  const r = battle(0, PINNED, [happen(109, "break", 2), happen(112, "break", 3), happen(120, "break", 4)]);
  assert.deepEqual(story(r), [[100, "the cavalry struck the legion 1 from behind. About 18,000 of Rome's 20,000 men broke within 20 seconds."]]);
});

test("the fight that set the striker free is told first", () => {
  const r = battle(0, [...PINNED, [0, 5, "front", 10, 40]], [happen(40, "break", 5), happen(109, "break", 2), happen(112, "break", 3)]);
  assert.deepEqual(story(r), [
    [40, "the cavalry beat the Roman cavalry face to face. the Roman cavalry broke after 30 seconds."],
    [100, "the cavalry struck the legion 1 from behind. About 12,000 of Rome's 20,000 men broke within 12 seconds."],
  ]);
});

test("a ring that closes slowly is one moment, shown when most of those who closed it are at work", () => {
  const r = battle(0, [[0, 2, "rear", 60, 90], [1, 3, "rear", 80, 110]], [happen(90, "break", 2), happen(110, "break", 3)]);
  assert.deepEqual(story(r), [[80, "the cavalry and the Gauls struck the legion 1 and the legion 2 from behind. About 12,000 of Rome's 20,000 men broke within 50 seconds."]]);
});

test("cavalry beaten on a wing are not mixed with the infantry struck soon after", () => {
  const r = battle(0, [[0, 5, "flank", 60, 70], [1, 4, "flank", 75, 90]], [happen(70, "break", 5), happen(90, "break", 4)]);
  assert.deepEqual(story(r), [[75, "the Gauls struck the legion 3 in the flank. the legion 3 broke after 15 seconds."]]);
});

test("a side attack beaten off long before is not what broke a unit", () => {
  const r = battle(0, [[0, 2, "flank", 10, 30], [1, 2, "front", 40, 100]], [happen(100, "break", 2)]);
  assert.deepEqual(story(r), [[100, "the Gauls beat the legion 1 face to face. the legion 1 broke after 60 seconds."]]);
});

test("the winner's own broken units decided nothing", () => {
  const r = battle(1, [[0, 2, "flank", 20, 30], [3, 1, "front", 50, 51]], [happen(30, "break", 2), happen(50, "charge", 3, 1), happen(51, "break", 1)]);
  assert.deepEqual(story(r), [[50, "the legion 2 charged the Gauls head on. the Gauls broke at once."]]);
});

test("a battle in which nobody broke points at the enemy who nearly did, and at whoever hurt him", () => {
  const shaken = [0.1, 1, 0.6, 0.3, 1, 1];
  assert.deepEqual(story(battle(null, [[0, 3, "front", 0, 200]], [], shaken)), [[0, "the cavalry came close to breaking the legion 2."]]);
  assert.deepEqual(story(battle(null, [], [], shaken)), [[0, "the legion 2 came close to breaking."]]);
  assert.deepEqual(story(battle(null, [], [])), []);
});

test("a charge that breaks a unit between two frames is known from the news, and one nobody saw from the rules", () => {
  assert.deepEqual(story(battle(0, [], [happen(48, "charge", 0, 2), happen(50, "break", 2, 0)])), [[48, "the cavalry charged the legion 1 head on. the legion 1 broke after 2 seconds."]]);
  assert.deepEqual(story(battle(0, [], [happen(50, "break", 2, 0)])), [[50, "the cavalry broke the legion 1."]]);
});

test("a unit that has run since is not said to have broken anyone", () => {
  const r = battle(0, [], [happen(50, "break", 2, 0)]);
  r.frames[50][0].doing = "rout";
  assert.deepEqual(story(r), []);
});

test("arrows are shown while most of the archers shoot, and infantry who give ground are not said to shoot", () => {
  const pairs = [[1, 2], [0, 3]];
  const r = battle(0, [], [happen(60, "break", 2, 1), happen(80, "break", 3, 0)]);
  const doing = (from: number, to: number, what: UnitState["doing"]) => r.frames.slice(from, to).forEach((f) => pairs.forEach(([u, foe]) => Object.assign(f[u], { doing: what, foe })));
  doing(40, 61, "shoot");
  r.frames.slice(61, 81).forEach((f) => Object.assign(f[0], { doing: "shoot", foe: 3 }));
  assert.deepEqual(story(r), [[60, "the Gauls and the cavalry shot down the legion 1 and the legion 2. About 12,000 of Rome's 20,000 men broke within 40 seconds."]]);

  const back = battle(0, [], [happen(60, "break", 2, 1)]);
  back.frames.slice(40, 61).forEach((f) => Object.assign(f[1], { doing: "fallBack", foe: 2 }));
  assert.match(String(story(back)[0][1]), /^the Gauls beat the legion 1 face to face/);
});

test("the same units are not told twice, and nothing after the end counts", () => {
  const twice: Fight[] = [[0, 2, "rear", 20, 30], [0, 3, "rear", 120, 130]];
  const same = { ...scenario, units: units.map((u, i) => (i === 3 ? { ...u, name: "Legion 1" } : u)) };
  const r = battle(0, twice, [happen(30, "break", 2), happen(130, "break", 3)]);
  assert.equal(moments(scenario, r).length, 2);
  assert.equal(moments(same, r).length, 1);
  r.outcome.time = 100;
  assert.equal(moments(scenario, r).length, 1);
});

test("units of one name are named once", () => {
  const r = battle(0, [[0, 2, "rear", 60, 70], [1, 3, "rear", 60, 70]], [happen(70, "break", 2), happen(70, "break", 3)]);
  const same = { ...scenario, units: units.map((u, i) => (i === 3 ? { ...u, name: "Legion 1" } : u)) };
  assert.equal(tell(same, moments(same, r)[0]).what.length, 6);
});

test("a wing is named once, however many of its units took part", () => {
  const r = battle(0, [[0, 2, "rear", 60, 70], [1, 3, "rear", 60, 70]], [happen(70, "break", 2), happen(70, "break", 3)]);
  const winged = { ...scenario, groups: { foot: { name: "Right legions" } }, units: units.map((u, i) => (i === 2 || i === 3 ? { ...u, group: "foot" } : u)) } as Scenario;
  const { what, then } = tell(winged, moments(winged, r)[0]), say = (words: Words) => words.map((w) => (typeof w === "number" ? nameOf(winged, w) : w)).join("");
  assert.equal(`${say(what)} ${say(then)}`, "the cavalry and the Gauls struck the right legions from behind. the right legions broke after 10 seconds.");
});

test("whoever broke the unit of the general is told before a larger body, once his army gave up for want of him", () => {
  const fights: Fight[] = [[0, 5, "front", 20, 40], [1, 2, "flank", 60, 70], [1, 3, "flank", 120, 130]];
  const r = battle(0, fights, [happen(40, "break", 5), happen(70, "break", 2), happen(130, "break", 3)]);
  const wide = { ...scenario, units: units.map((u, i) => (i === 4 ? { ...u, men: 4000 } : u)) };
  const kept = { ...wide, armies: [wide.armies[0], { ...wide.armies[1], general: "Paullus" }], groups: { horse: { name: "Roman cavalry", leader: { name: "Paullus", with: "Roman cavalry" } } } } as Scenario;
  assert.ok(!moments(wide, r).some((m) => m.broken.includes(5)));
  const found = moments(kept, r).find((m) => m.broken.includes(5))!;
  assert.match(String(tell(kept, found).then.at(-1)), /Paullus fell with them\.$/);
});

test("those who marched off as ordered are not counted among the men who broke or stood", () => {
  const r = battle(0, [[0, 2, "rear", 60, 70], [1, 3, "rear", 60, 70]], [happen(70, "break", 2), happen(70, "break", 3)]);
  const before = moments(scenario, r)[0];
  r.frames.forEach((f, i) => i > 40 && Object.assign(f[4], { doing: "gone", because: "path" }));
  const men = (m: typeof before) => Number(/of Rome's ([\d,]+) men/.exec(String(tell(scenario, m).then))![1].replace(",", ""));
  assert.ok(men(moments(scenario, r)[0]) < men(before));
});

/** The same battle with something changed in its frames, which stand a second apart. */
const altered = (r: Recording, change: (frame: UnitState[], time: number) => void) => (r.frames.forEach(change), r);

test("a general who fell is told of although his side had only to hold out, unless it fights to the last", () => {
  const groups = { gone: { name: "Legion 3", leader: { name: "Varro", with: "Legion 3" } } };
  const guarded = (last?: true) => ({ ...scenario, groups, goal: { holds: 1, until: 300, ...(last && { last }) }, armies: [scenario.armies[0], { ...scenario.armies[1], general: "Varro" }], units: units.map((u) => (u.name === "Legion 3" ? { ...u, men: 60, group: "gone" } : u)) }) as unknown as Scenario;
  const r = battle(0, [[0, 2, "rear", 60, 70], [1, 4, "front", 100, 130]], [happen(70, "break", 2), happen(130, "break", 4)]);
  const fell = (s: Scenario) => moments(s, r).some((m) => /Varro fell/.test(String(tell(s, m).then)));
  assert.deepEqual([fell(guarded()), fell(guarded(true))], [true, false]);
});

test("whoever a unit fought is named although he looked to another enemy as it broke", () => {
  const r = altered(battle(0, [[1, 3, "front", 20, 100]], [happen(100, "break", 2)]), (f, t) => {
    if (t < 20 || t > 100) return;
    f[1].at = { x: f[2].at.x + 10, y: 0 };
    Object.assign(f[2], { doing: "fight", foe: 1, hit: "front" });
  });
  assert.deepEqual(story(r), [[100, "the Gauls beat the legion 1 face to face. the legion 1 broke after 80 seconds."]]);
});

test("men straight out of hiding are told apart from the same men in a later fight", () => {
  const hidden = (r: Recording) => altered(r, (f, t) => void (t < 40 && (f[1].hidden = true)));
  const [ambush, later] = [[], [[1, 3, "front", 45, 60]] as Fight[]].map((before) => hidden(battle(0, [...before, [1, 2, "flank", 70, 90]], [happen(90, "break", 2)])));
  assert.match(String(story(ambush)), /the Gauls came out of hiding and struck the legion 1 in the flank/);
  assert.match(String(story(later)), /the Gauls struck the legion 1 in the flank/);
});

test("climbing a rampart is told, but not of the men who were posted on it", () => {
  const edge = [[-300, 50], [600, 50], [600, 70], [-300, 70]].map(([x, y]) => ({ x, y }));
  const walled = { ...scenario, ground: { areas: [{ kind: "rampart", outline: edge }] } } as unknown as Scenario;
  const says = (r: Recording) => String(tell(walled, moments(walled, r)[0]).what);
  const r = () => battle(0, [[1, 2, "flank", 70, 90]], [happen(90, "break", 2)]);
  assert.match(says(r()), /climbed the rampart and struck/);
  assert.doesNotMatch(says(altered(r(), (f, t) => void (t < 70 && (f[1].at = { x: 2 * 80, y: 60 })))), /climbed/);
});

test("elephants that ran wild through their own side are blamed for it", () => {
  const herd = { ...scenario, units: units.map((u, i) => (i === 5 ? { ...u, name: "Elephants", kind: "elephants" as const, men: 20 } : u)) } as unknown as Scenario;
  const r = altered(battle(0, [[1, 2, "front", 60, 90]], [happen(80, "break", 5), happen(90, "break", 2)]), (f, t) => void (t >= 80 && Object.assign(f[5], { doing: "rout", at: { ...f[2].at } })));
  const [m] = moments(herd, r);
  assert.equal(m.blow, "trampled");
  assert.equal(tell(herd, m).what.map((w) => (typeof w === "number" ? nameOf(herd, w) : w)).join(""), "the elephants ran wild and trampled the legion 1.");
});

test("the end of a long line before a unit is not said to strike its flank when the rules say it is hit in front", () => {
  const said = (hit: UnitState["hit"]) => String(story(altered(battle(0, [[1, 2, "flank", 60, 90]], [happen(90, "break", 2)]), (f) => void (f[2].hit = hit))));
  assert.match(said("flank"), /in the flank/);
  assert.match(said("front"), /face to face/);
});

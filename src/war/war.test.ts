import assert from "node:assert/strict";
import { test } from "node:test";
import { simulate } from "../rules/simulate.ts";
import { heads, type Scenario } from "../shared/types.ts";
import { hannibal } from "./hannibal.ts";
import { after, field, marchOn, muster, type Progress, type Roll, rollBefore } from "./war.ts";

const chapter = hannibal.chapters.at(-1)!;
const fight = (s: Scenario) => simulate(s, [s.armies[0].plan, s.armies[1].plan]);
const own = (s: Scenario, ids: string[]) => s.units.filter((u) => ids.includes(u.id));
const standing = (strength: number, marks = 0) => ({ strength, marks, deeds: [] });

for (const { battle, units } of hannibal.chapters)
  test(`every unit at ${battle.title} belongs to one lasting body`, () => {
    const side = battle.armies.findIndex((a) => a.name === hannibal.army);
    assert.deepEqual(Object.values(units).flat().sort(), battle.units.filter((u) => u.side === side).map((u) => u.id).sort());
    for (const id in units) assert.ok(hannibal.bodies[id], `${id} has no name`);
  });

test("a whole army without marks fights the battle as it is", () => {
  const { rows } = muster(hannibal, chapter, {}, []);
  assert.deepEqual(fight(field(hannibal, chapter, rows)).frames, fight(chapter.battle).frames);
});

test("a worn body stands as wide and thinner, and its marks make it stronger", () => {
  const { rows } = muster(hannibal, chapter, { horse: standing(0.5, 2) }, []);
  const [was, now] = [chapter.battle, field(hannibal, chapter, rows)].map((s) => own(s, chapter.units.horse));
  now.forEach((u, i) => {
    assert.equal(u.men, was[i].men / 2);
    assert.equal(u.companies!.files, was[i].companies!.files);
    assert.ok(u.companies!.ranks < was[i].companies!.ranks);
    assert.ok(Math.abs(u.quality! - 1.2) < 1e-9);
  });
  assert.ok(field(hannibal, chapter, rows).armies[0].strength < chapter.battle.armies[0].strength);
});

test("new men go to the bodies in the order they were chosen, until there are none, and cost a mark", () => {
  const roll: Roll = { gauls: standing(0.8, 2), horse: standing(0.5, 1), "libyans-left": standing(0.5) };
  const { rows, left } = muster(hannibal, { ...chapter, joined: { men: 5000, who: "" } }, roll, ["horse", "gauls", "libyans-left"]);
  const [horse, gauls, libyans] = ["horse", "gauls", "libyans-left"].map((id) => rows.find((r) => r.id === id)!);
  assert.equal(left, 0);
  assert.equal(horse.old + horse.fresh, horse.places);
  assert.equal(gauls.fresh, 5000 - horse.fresh);
  assert.equal(libyans.fresh, 0);
  assert.deepEqual([horse.marks, gauls.marks, libyans.marks], [0, 1, 0]);
});

test("after a battle a body has the men it was seen to have left, and a mark unless it broke or stood by", () => {
  const { rows } = muster(hannibal, chapter, {}, []);
  const scenario = field(hannibal, chapter, rows);
  const recording = fight(scenario);
  const roll = after({}, chapter, rows, scenario, recording);
  for (const [id, ids] of Object.entries(chapter.units)) {
    const units = scenario.units.flatMap((u, i) => (ids.includes(u.id) ? [{ u, end: recording.frames.at(-1)![i], i }] : []));
    const men = units.reduce((n, { u, end }) => n + (heads(scenario, u) * end.men) / u.men, 0);
    assert.ok(Math.abs(roll[id].strength * rows.find((r) => r.id === id)!.places - men) < 1, id);
    if (units.every(({ i }) => recording.happenings.some((h) => h.kind === "break" && h.unit === i))) assert.equal(roll[id].marks, 0, `${id} broke`);
    if (units.every(({ i }) => recording.frames.every((f) => f[i].doing === "stand"))) assert.equal(roll[id].marks, 0, `${id} stood by`);
    assert.equal(roll[id].deeds.length, 1);
  }
});

test("fighting an earlier battle again forgets what came after it", () => {
  const roll: Roll = { horse: standing(0.9) };
  const progress: Progress = { rolls: [{ horse: standing(0.5) }, { horse: standing(0.4) }], filled: [[], ["horse"], ["gauls"]] };
  const next = marchOn(progress, 0, roll);
  assert.deepEqual(next, { rolls: [roll], filled: [[]] });
  assert.equal(rollBefore(next, 1), roll);
});

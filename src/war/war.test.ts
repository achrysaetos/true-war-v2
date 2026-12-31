import assert from "node:assert/strict";
import { test } from "node:test";
import { simulate } from "../rules/simulate.ts";
import { heads, type Scenario } from "../shared/types.ts";
import { deed } from "./deeds.ts";
import { hannibal } from "./hannibal.ts";
import { after, field, marchOn, muster, type Progress, type Roll, rollBefore } from "./war.ts";

const chapter = hannibal.chapters.find((c) => c.battle.id === "cannae")!;
const fight = (s: Scenario) => simulate(s, [s.armies[0].plan, s.armies[1].plan]);
/** The units in which a body stands. */
const unitsOf = (id: string) => chapter.units[id].map((u) => (typeof u === "string" ? u : u[0]));
const own = (s: Scenario, id: string) => s.units.filter((u) => unitsOf(id).includes(u.id));
const standing = (strength: number, marks = 0) => ({ strength, marks, deeds: [] });

for (const { battle, units, next } of hannibal.chapters)
  test(`the lasting bodies at ${battle.title} are its units, each whole`, () => {
    const side = battle.armies.findIndex((a) => a.name === hannibal.army);
    const held = new Map<string, number>();
    for (const [unit, share] of Object.values(units).flat().map((u): [string, number] => (typeof u === "string" ? [u, 1] : u))) held.set(unit, (held.get(unit) ?? 0) + share);
    for (const [unit, share] of held) {
      assert.equal(battle.units.find((u) => u.id === unit)?.side, side, unit);
      assert.equal(share, 1, unit);
    }
    assert.deepEqual(Object.keys(next).sort(), Object.keys(units).sort(), "each has something to do");
    for (const id in units) assert.ok(hannibal.bodies[id], `${id} has no name`);
  });

test("a whole army without marks fights the battle as it is", () => {
  const { rows } = muster(hannibal, chapter, {}, []);
  assert.deepEqual(fight(field(hannibal, chapter, rows)).frames, fight(chapter.battle).frames);
});

test("a worn body stands as wide and thinner, and is no better a fighter for its marks", () => {
  const { rows } = muster(hannibal, chapter, { horse: standing(0.5, 2) }, []);
  const [was, now] = [chapter.battle, field(hannibal, chapter, rows)].map((s) => own(s, "horse"));
  now.forEach((u, i) => {
    assert.equal(u.men, was[i].men / 2);
    assert.equal(u.companies!.files, was[i].companies!.files);
    assert.ok(u.companies!.ranks < was[i].companies!.ranks);
    assert.equal(u.quality, was[i].quality);
  });
  assert.ok(field(hannibal, chapter, rows).armies[0].strength < chapter.battle.armies[0].strength);
});

test("new men go to the bodies in the order they were chosen, until there are none", () => {
  const roll: Roll = { boii: standing(0.5, 2), horse: standing(0.5, 1), "libyans-1": standing(0.5) };
  const { rows, left } = muster(hannibal, { ...chapter, joined: 5000 }, roll, ["horse", "boii", "libyans-1"]);
  const [horse, boii, libyans] = ["horse", "boii", "libyans-1"].map((id) => rows.find((r) => r.id === id)!);
  assert.equal(left, 0);
  assert.equal(horse.old + horse.fresh, horse.places);
  assert.equal(boii.fresh, 5000 - horse.fresh);
  assert.equal(libyans.fresh, 0);
  assert.deepEqual([horse.marks, boii.marks, libyans.marks], [1, 2, 0]);
});

test("after a battle a body has lost those who fell and as many wounded, and has a mark unless it broke or stood by", () => {
  const { rows } = muster(hannibal, chapter, {}, []);
  const scenario = field(hannibal, chapter, rows);
  const recording = fight(scenario);
  const roll = after({}, chapter, rows, scenario, recording);
  for (const row of rows.filter((r) => chapter.units[r.id].every((u) => typeof u === "string"))) {
    const units = scenario.units.flatMap((u, i) => (unitsOf(row.id).includes(u.id) ? [{ u, end: recording.frames.at(-1)![i], i }] : []));
    const men = units.reduce((n, { u, end }) => n + (heads(scenario, u) * end.men) / u.men, 0);
    const { strength, marks, deeds } = roll[row.id];
    const fell = row.places - men, wounded = men - strength * row.places;
    assert.ok(wounded <= fell && wounded > fell * 0.5, `${row.name}: ${fell} fell, ${wounded} wounded`);
    if (units.every(({ i }) => recording.happenings.some((h) => h.kind === "break" && h.unit === i))) assert.equal(marks, 0, `${row.name} broke`);
    if (units.every(({ i }) => recording.frames.every((f) => f[i].doing === "stand"))) assert.equal(marks, 0, `${row.name} stood by`);
    assert.equal(deeds.length, 1);
  }
  const gone = (id: string) => 1 - roll[id].strength;
  assert.ok(gone("iberians") > Math.min(gone("boii"), gone("insubres")) && gone("iberians") < Math.max(gone("boii"), gone("insubres")), "those who stand mixed with others share their losses");
});

test("fighting an earlier battle again forgets what came after it", () => {
  const roll: Roll = { horse: standing(0.9) };
  const progress: Progress = { rolls: [{ horse: standing(0.5) }, { horse: standing(0.4) }], filled: [[], ["horse"], ["boii"]] };
  const next = marchOn(progress, 0, roll);
  assert.deepEqual(next, { rolls: [roll], filled: [[]] });
  assert.equal(rollBefore(next, 1), roll);
});

test("light cavalry that leads an enemy about all battle long has done its part", () => {
  const worn = field(hannibal, chapter, muster(hannibal, chapter, { numidians: standing(0.62, 2) }, []).rows);
  const one = worn.units.findIndex((u) => u.id === "numidians-1");
  const foe = worn.units.findIndex((u) => u.id === "allied-horse-1");
  const { outcome, step, frames, ...rest } = fight(worn);
  const evading = frames.map((f) => f.map((u, i) => (i === one ? { ...u, doing: "fallBack" as const, because: "evades" as const, foe } : u)));
  assert.deepEqual(deed(worn, { outcome, step, frames: evading, ...rest, happenings: [] }, [one]), { what: "Drew off the allied cavalry", earns: true });
});

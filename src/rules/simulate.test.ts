import assert from "node:assert/strict";
import { test } from "node:test";
import { battles } from "../battles/all.ts";
import { cannae } from "../battles/cannae.ts";
import type { Area, Kind, Order, Plan, Recording, Scenario, Side, Unit, UnitState, Vec } from "../shared/types.ts";
import { Battle, TICK } from "./battle.ts";
import { decide } from "./choose.ts";
import { measure, touch } from "./contact.ts";
import { settle } from "./ending.ts";
import { RULES } from "./kinds.ts";
import { aim } from "./missiles.ts";
import { push } from "./push.ts";
import { hurt, shatter } from "./rout.ts";
import { watch } from "./sight.ts";
import { simulate } from "./simulate.ts";
import { atan2, cos, sin } from "./trig.ts";
import { march } from "./walk.ts";
import { why } from "./why.ts";

const UP = Math.PI / 2;
const v = (x: number, y: number): Vec => ({ x, y });
type Put = { id: string; side: Side; at: Vec; kind?: Kind; men?: number; width?: number; ambush?: boolean; column?: boolean; facing?: number; path?: Vec[]; end?: Order["end"]; target?: string };

/** Fights on an empty field, 800 m by 600 m, with side 0 below. */
const field = (...put: Put[]) => battle([], ...put);

function battle(areas: Area[], ...put: Put[]) {
  const units: Unit[] = put.map(({ id, side, kind = "heavy", men = 400, ambush, column }) => ({ id, side, name: id, kind, people: "gaul", men, ambush, column }));
  const plans: [Plan, Plan] = [[], []];
  for (const { id, side, at, width = 40, facing = side ? -UP : UP, path = [], end, target } of put) {
    plans[side].push({ unit: id, start: { at, facing, width }, path, ...(end && { end }), ...(target && { target }) });
  }
  const army = (side: Side, low: number) => ({ name: side ? "Red" : "Blue", general: "", story: "", strength: 1000, zone: { min: v(0, low), max: v(800, low + 250) }, plan: plans[side] });
  const scenario: Scenario = {
    id: "field", title: "", date: "", scale: 1,
    ground: { width: 800, height: 600, areas }, armies: [army(0, 0), army(1, 350)], units,
  };
  const recording = simulate(scenario, plans);
  const track = (id: string) => recording.frames.map((f) => f[units.findIndex((u) => u.id === id)]);
  const when = (id: string, kind: string) => recording.happenings.find((h) => h.kind === kind && units[h.unit].id === id)?.time ?? Infinity;
  return { recording, track, when, scenario };
}
const at = (r: Recording, track: Recording["frames"][number], time: number) => track[Math.round(time / r.step)];
const near = (a: number, b: number, by: number, what: string) => assert.ok(Math.abs(a - b) <= by, `${what}: ${a} is not within ${by} of ${b}`);

const plans = () => structuredClone([cannae.armies[0].plan, cannae.armies[1].plan]) as [Plan, Plan];

test("our own sines and angles agree with the usual ones", () => {
  for (let a = -7; a < 7; a += 0.137) {
    near(sin(a), Math.sin(a), 1e-9, `sin ${a}`);
    near(cos(a), Math.cos(a), 1e-9, `cos ${a}`);
    near(atan2(Math.sin(a), Math.cos(a)), Math.atan2(Math.sin(a), Math.cos(a)), 1e-9, `angle ${a}`);
  }
});

test("the same plans give the same battle and are left as they were", () => {
  const mine = plans();
  const first = simulate(cannae, mine);
  assert.deepEqual(mine, plans());
  assert.deepEqual(simulate(cannae, plans()), first);
});

test("neither side has an advantage: a mirrored battle is a draw", () => {
  const turned = (p: Vec) => v(800 - p.x, 600 - p.y);
  const half: Put[] = [
    { id: "foot", side: 0, at: v(350, 200), path: [v(350, 450)] },
    { id: "deep", side: 0, at: v(410, 200), width: 24, path: [v(420, 450)] },
    { id: "horse", side: 0, kind: "cavalry", at: v(600, 180), width: 60, path: [v(620, 400), v(400, 480)] },
    { id: "slings", side: 0, kind: "skirmisher", at: v(380, 240), width: 90, path: [v(380, 300)] },
  ];
  const other = half.map((p): Put => ({ ...p, id: `${p.id}'`, side: 1, at: turned(p.at), path: p.path?.map(turned) }));
  const { recording } = field(...half, ...other);
  assert.equal(recording.outcome.winner, null);
  near(recording.outcome.lost[0], recording.outcome.lost[1], 1, "men lost");
});

test("a unit walks through its points and ends the way it was drawn", () => {
  const { recording, track } = field(
    { id: "a", side: 0, at: v(100, 100), path: [v(100, 200), v(200, 200)], end: { facing: -UP, width: 60 } },
    { id: "far", side: 1, at: v(700, 550) },
  );
  const path = track("a").filter((_, i) => i * recording.step < 100);
  for (const p of [v(100, 200), v(200, 200)]) assert.ok(path.some((s) => Math.hypot(s.at.x - p.x, s.at.y - p.y) < 5));
  const end = path.findLast((s) => s.because === "hold")!;
  near(end.at.x, 200, 1, "x");
  near(end.facing, -UP, 0.01, "facing");
  near(end.width, 60, 0.1, "width");
});

test("along an arrow without a bend a unit keeps the front drawn for its end, and round a corner it looks where it goes", () => {
  const far: Put = { id: "far", side: 1, at: v(700, 550) };
  const way = (put: Partial<Put>, areas: Area[] = []) => {
    const { track, recording } = battle(areas, { id: "a", side: 0, at: v(300, 100), width: 60, end: { facing: UP, width: 60 }, ...put }, far);
    const until = track("a").findIndex((s, k) => k > 5 && s.because === "hold");
    return { turned: Math.max(...track("a").slice(0, until).map((s) => Math.abs(s.facing - UP))), arrived: track("a")[until], step: recording.step };
  };
  for (const to of [v(500, 100), v(100, 120), v(420, 220), v(300, 180)]) {
    const { turned, arrived } = way({ path: [to] });
    assert.ok(turned < 0.01, `turned by ${turned} on its way to ${to.x},${to.y}`);
    near(arrived.at.x, to.x, 1.5, "x");
    near(arrived.at.y, to.y, 1.5, "y");
  }
  assert.ok(way({ path: [v(300, 250), v(500, 250)] }).turned > 1.4, "a bent arrow turns it");
  // A gate 24 m wide lets no line of 60 m through with its front to the side.
  const wall = (y: number, h: number): Area => ({ kind: "cliff", outline: [v(400, y), v(410, y), v(410, y + h), v(400, y + h)] });
  assert.ok(way({ facing: 0, end: { facing: 0, width: 60 }, path: [v(550, 100)] }, [wall(0, 88), wall(112, 200)]).turned > 1, "ground in the way");
});

test("skirmishers who are to form a front do not swing round to every enemy they shoot at", () => {
  const { track } = field(
    { id: "a", side: 0, at: v(400, 100), kind: "skirmisher", men: 200, path: [v(400, 300)], end: { facing: UP, width: 40 } },
    { id: "left", side: 1, at: v(330, 160), kind: "engines" }, { id: "right", side: 1, at: v(470, 165), kind: "engines" },
  );
  const shoots = track("a").filter((s) => s.doing === "shoot" && s.because === "path");
  assert.ok(shoots.length > 5, "it shoots on its way");
  for (const s of shoots) near(s.facing, UP, 0.02, "facing");
});

test("friends whose arrows cross walk through each other without delay", () => {
  const alone = field({ id: "a", side: 0, at: v(100, 100), path: [v(300, 100)] }, { id: "far", side: 1, at: v(700, 550) });
  const crossed = field(
    { id: "a", side: 0, at: v(100, 100), path: [v(300, 100)] },
    { id: "b", side: 0, at: v(200, 20), path: [v(200, 220)] },
    { id: "far", side: 1, at: v(700, 550) },
  );
  assert.equal(crossed.when("a", "arrive"), alone.when("a", "arrive"));
});

test("a unit held in front breaks much sooner when it is also struck from the side", () => {
  const front: Put[] = [
    { id: "anvil", side: 0, at: v(400, 250) },
    { id: "victim", side: 1, at: v(400, 300), path: [v(400, 100)] },
    { id: "rest", side: 1, at: v(780, 590), men: 1000 },
  ];
  const alone = field(...front).when("victim", "break");
  const flanked = field(...front, { id: "hammer", side: 0, at: v(480, 290), facing: Math.PI, path: [v(300, 290)] }).when("victim", "break");
  assert.ok(flanked < alone * 0.6, `${flanked} against ${alone}`);
});

test("the deeper of two equal units drives the other back", () => {
  const { recording, track } = field(
    { id: "deep", side: 0, at: v(400, 200), width: 24, path: [v(400, 500)] },
    { id: "wide", side: 1, at: v(400, 300), width: 60 },
  );
  assert.ok(at(recording, track("wide"), 60).at.y > 305);
});

test("a wide unit alone beats a deep one of as many men", () => {
  const { recording } = field({ id: "deep", side: 0, at: v(400, 200), width: 20, path: [v(400, 500)] }, { id: "wide", side: 1, at: v(400, 300), width: 50 });
  assert.equal(recording.outcome.winner, 1);
});

test("horse does little to the front of foot, and much to its back while it fights", () => {
  const foot: Put[] = [
    { id: "foot", side: 1, at: v(400, 300) },
    { id: "rest", side: 1, at: v(780, 590), men: 1000 },
  ];
  const front = field({ id: "horse", side: 0, kind: "cavalry", men: 250, at: v(400, 150), path: [v(400, 500)] }, ...foot);
  const back = field(
    { id: "horse", side: 0, kind: "cavalry", men: 250, at: v(400, 500), facing: -UP, path: [v(400, 100)] },
    { id: "anvil", side: 0, at: v(400, 275), path: [v(400, 500)] },
    ...foot,
  );
  const harm = ({ recording, track }: ReturnType<typeof field>, from: number) => at(recording, track("foot"), from - 1).morale - at(recording, track("foot"), from + 10).morale;
  assert.ok(harm(back, back.when("horse", "rear")) > 5 * harm(front, front.when("horse", "contact")));
});

test("a waiting unit strikes an enemy who passes within its ring", () => {
  const { track } = field(
    { id: "waits", side: 0, at: v(340, 300), facing: 0 },
    { id: "passes", side: 1, at: v(405, 420), path: [v(405, 50)] },
  );
  assert.ok(track("waits").some((s) => s.because === "strikes"));
  assert.ok(track("passes").some((s) => s.hit === "flank"));
});

test("horse that waits behind a friend rides round him to the open side of the enemy he fights", () => {
  const { track } = field(
    { id: "foot", side: 0, at: v(400, 300), men: 600, width: 40 },
    { id: "horse", side: 0, at: v(425, 235), kind: "cavalry", width: 40 },
    { id: "red", side: 1, at: v(400, 330), men: 600, width: 40, path: [v(400, 200)] },
  );
  assert.ok(track("horse").some((s) => s.doing === "fight" && s.because === "strikes"));
  assert.ok(track("red").some((s) => s.hit === "flank" || s.hit === "rear"));
});

test("foot that holds its place does not leave it for horse riding past", () => {
  const { track } = field(
    { id: "spears", side: 0, kind: "spears", at: v(400, 250) },
    { id: "horse", side: 1, kind: "lancer", at: v(200, 300), facing: 0, path: [v(700, 300)] },
  );
  for (const s of track("spears").slice(0, 100)) assert.ok(s.at.y < 255, `it went to ${s.at.y}`);
});

test("a waiting unit turns to horse about to reach it, though the horse goes for its neighbour", () => {
  const { recording, track, when } = field(
    { id: "left", side: 0, kind: "spears", at: v(270, 200), width: 50 },
    { id: "right", side: 0, kind: "spears", at: v(325, 200), width: 50 },
    { id: "horse", side: 1, kind: "lancer", at: v(450, 420), width: 50, path: [v(450, 200), v(300, 120)] },
  );
  const met = Math.min(...["contact", "flank", "rear"].map((kind) => when("horse", kind)));
  assert.ok(Math.sin(at(recording, track("right"), met - 0.4).facing) < -0.7, "it showed him its back");
});

test("archers driven to the edge of the field turn to face in time, and stay with that", () => {
  const { recording, track, when } = field(
    { id: "archers", side: 0, kind: "skirmisher", at: v(400, 60) },
    { id: "foot", side: 1, at: v(400, 200), target: "archers", path: [v(400, 60)] },
  );
  const struck = when("foot", "contact");
  assert.ok(struck < 90, "nobody reached them");
  const last = at(recording, track("archers"), struck - 0.4);
  assert.ok(Math.sin(last.facing) > 0.9, `they faced ${last.facing}`);
  assert.equal(last.doing, "stand");
});

test("a unit whose arrow points backwards waits to be struck, then gives ground along it", () => {
  const { recording, track, when } = field(
    { id: "gives", side: 0, at: v(400, 250), path: [v(400, 200)] },
    { id: "comes", side: 1, at: v(400, 400), path: [v(400, 50)] },
  );
  const met = when("comes", "contact");
  assert.equal(at(recording, track("gives"), met - 2).at.y, 250);
  const later = at(recording, track("gives"), met + 30);
  assert.equal(later.doing, "fallBack");
  assert.ok(later.at.y < 235 && later.facing > 1);
});

test("nobody chases: after breaking its enemy a unit goes on along its arrow", () => {
  const { track, when } = field(
    { id: "horse", side: 0, kind: "cavalry", men: 400, width: 60, at: v(200, 200), path: [v(200, 400), v(500, 400)] },
    { id: "loses", side: 1, kind: "cavalry", men: 150, width: 60, at: v(200, 400), path: [v(200, 200)] },
    { id: "rest", side: 1, at: v(780, 590), men: 1000 },
  );
  assert.ok(when("loses", "break") < when("horse", "arrive"));
  assert.ok(track("horse").some((s) => Math.hypot(s.at.x - 500, s.at.y - 400) < 2));
});

test("light horse slips away from heavier horse, and strikes an enemy who is busy", () => {
  const chased = field(
    { id: "light", side: 0, kind: "lightCavalry", men: 160, width: 60, at: v(400, 350) },
    { id: "heavy", side: 1, kind: "cavalry", men: 200, width: 60, at: v(400, 550), target: "light" },
  );
  assert.ok(chased.when("heavy", "contact") > 35 && chased.when("heavy", "rear") > 35);
  const behind = field(
    { id: "light", side: 0, kind: "lightCavalry", men: 160, width: 60, at: v(550, 300), path: [v(550, 420), v(400, 385)] },
    { id: "anvil", side: 0, at: v(400, 250), path: [v(400, 300)] },
    { id: "legion", side: 1, at: v(400, 340), path: [v(400, 100)] },
  );
  assert.ok(behind.when("light", "rear") < 90);
});

test("a target is followed wherever it goes", () => {
  const { recording } = field(
    { id: "hunter", side: 0, kind: "cavalry", men: 300, at: v(100, 100), target: "prey" },
    { id: "prey", side: 1, at: v(700, 500), path: [v(500, 300), v(700, 100)] },
  );
  assert.ok(recording.happenings.some((h) => h.unit === 0 && h.foe === 1 && ["contact", "flank", "rear"].includes(h.kind)));
});

test("two armies that both wait still fight, because the horn sounds", () => {
  const { recording, track } = field({ id: "a", side: 0, at: v(200, 100), men: 800, width: 60 }, { id: "b", side: 1, at: v(600, 500) });
  assert.ok(track("a").some((s) => s.because === "horn"));
  assert.equal(recording.outcome.winner, 0);
  assert.ok(recording.outcome.time < RULES.evening);
});

/** A box of ground. */
const box = (kind: Area["kind"], x: number, y: number, wide: number, high: number): Area => ({ kind, outline: [v(x, y), v(x + wide, y), v(x + wide, y + high), v(x, y + high)] });

test("a unit goes through a narrow gate in a column and takes up its own front again", () => {
  const { recording, track, when } = battle(
    [box("sea", 0, 300, 300, 40), box("wall", 300, 319, 40, 2), box("wall", 345, 319, 55, 2), box("cliff", 400, 300, 400, 40)],
    { id: "a", side: 0, at: v(500, 150), path: [v(500, 500)] },
    { id: "far", side: 1, at: v(750, 550) },
  );
  const path = track("a").filter((_, f) => f * recording.step < when("a", "arrive"));
  for (let f = 1; f < path.length; f++) {
    const [was, is] = [path[f - 1].at, path[f].at];
    if (was.y < 320 && is.y >= 320) assert.ok(is.x > 340 && is.x < 345 && path[f].width < 8, `through the wall at ${is.x}, ${path[f].width} wide`);
  }
  near(path.at(-1)!.at.y, 500, 2, "y");
  near(path.at(-1)!.width, 40, 0.1, "width");
});

test("a unit that holds a wall lasts longer than one in the open", () => {
  const put: Put[] = [
    { id: "holds", side: 0, at: v(400, 296) },
    { id: "comes", side: 1, at: v(400, 420), men: 500, path: [v(400, 300)] },
    { id: "rest", side: 0, at: v(20, 20), men: 1000 },
    { id: "far", side: 1, at: v(780, 580), men: 20 },
  ];
  const wall = battle([box("wall", 0, 303, 800, 1.5)], ...put);
  assert.ok(wall.track("comes").some((s) => s.hit === "front"));
  assert.ok(wall.when("holds", "break") > field(...put).when("holds", "break") + 20);
});

test("horse archers fetch new arrows as long as camels carry them", () => {
  const put: Put[] = [
    { id: "archers", side: 0, kind: "horseArcher", men: 100, width: 60, at: v(400, 200), target: "square" },
    { id: "square", side: 1, at: v(400, 350), men: 600 },
  ];
  const camels: Put = { id: "camels", side: 0, kind: "camels", men: 40, at: v(400, 80) };
  const volleys = ({ recording }: ReturnType<typeof field>) => recording.happenings.filter((h) => h.kind === "volley").length;
  assert.equal(volleys(field(...put)), 1);
  assert.ok(volleys(field(...put, camels)) >= 3);
});

test("horse archers sent at one enemy each shoot from a place of their own, and keep still there", () => {
  const ids = ["one", "two", "three"];
  const { recording, track } = field(...ids.map((id, i): Put => ({ id, side: 0, kind: "horseArcher", men: 100, width: 80, at: v(400, 60 + i * 40), target: "square" })), { id: "square", side: 1, at: v(400, 400), men: 900 });
  const tracks = ids.map(track);
  const end = Math.round(60 / recording.step), start = Math.round(45 / recording.step);
  for (const [i, t] of tracks.entries()) {
    for (const f of [start, end]) assert.equal(t[f].doing, "shoot", ids[i]);
    near(t[start].at.x, t[end].at.x, 1, `${ids[i]} keeps its place`);
    for (const other of tracks.slice(i + 1)) assert.ok(Math.hypot(t[end].at.x - other[end].at.x, t[end].at.y - other[end].at.y) > 15, "two of them stand in one place");
  }
});

test("horse archers move aside with their front to the enemy when he shifts", () => {
  const { recording, track } = field(
    { id: "archers", side: 0, kind: "horseArcher", men: 100, width: 60, at: v(400, 200), target: "square" },
    { id: "square", side: 1, at: v(400, 340), men: 900, path: [v(520, 340)] },
  );
  const foe = track("square");
  track("archers").slice(0, Math.round(80 / recording.step)).forEach((s, i) => {
    near(s.facing, Math.atan2(foe[i].at.y - s.at.y, foe[i].at.x - s.at.x), 0.3, `front after ${i * recording.step} s`);
  });
});

test("javelin men go home round an enemy who stands in their way", () => {
  const { track } = field(
    { id: "javelins", side: 0, kind: "skirmisher", men: 150, at: v(400, 420), target: "foe" },
    { id: "foe", side: 1, at: v(400, 500), men: 900 },
    { id: "between", side: 1, at: v(400, 300), men: 900, width: 60 },
  );
  const home = track("javelins").filter((s) => s.because === "spent");
  assert.ok(home.length && home.at(-1)!.doing === "gone", "it left the field");
  for (const s of home) assert.ok(Math.hypot(s.at.x - 400, s.at.y - 300) > 30, "it walked through the enemy");
});

test("engines beside a fight do not keep horse from helping", () => {
  const { track } = field(
    { id: "engine", side: 1, kind: "engines", men: 20, at: v(300, 300) },
    { id: "foe", side: 1, at: v(500, 300), men: 600 },
    { id: "friend", side: 0, at: v(500, 200), men: 600, path: [v(500, 285)] },
    { id: "horse", side: 0, kind: "cavalry", men: 300, at: v(300, 200) },
  );
  assert.ok(track("horse").some((s) => s.because === "next"), "it never went");
});

test("horse archers stay out of the reach of enemies who shoot less far", () => {
  const { recording, track } = field(
    { id: "archers", side: 0, kind: "horseArcher", men: 100, width: 60, at: v(400, 150), target: "square" },
    { id: "square", side: 1, at: v(400, 450), men: 600 },
    { id: "slingers", side: 1, kind: "skirmisher", at: v(400, 420), men: 100 },
  );
  assert.equal(at(recording, track("archers"), 60).men, 100);
  assert.ok(at(recording, track("slingers"), 60).men < 100);
});

test("a unit whose arrow ends at the edge of the field marches off and counts no more", () => {
  const { recording, track } = field(
    { id: "goes", side: 0, at: v(100, 100), men: 2000, path: [v(1, 100)] },
    { id: "stays", side: 0, at: v(400, 200), men: 100 },
    { id: "comes", side: 1, at: v(400, 300), men: 600, path: [v(400, 100)] },
  );
  assert.equal(track("goes").at(-1)!.doing, "gone");
  assert.equal(recording.outcome.winner, 1);
  assert.ok(recording.outcome.time < 200);
});

/** Plans nobody would draw, from a fixed list of numbers. */
function wild(seed: number): Plan {
  const next = () => (seed = (seed * 1103515245 + 12345) % 2147483648) / 2147483648;
  const { zone, plan } = cannae.armies[0];
  return plan.map(({ unit, start }) => ({
    unit,
    start: { at: v(zone.min.x + next() * (zone.max.x - zone.min.x), zone.min.y + next() * (zone.max.y - zone.min.y)), facing: UP + next() * 2 - 1, width: start.width },
    path: Array.from({ length: Math.floor(next() * 4) }, () => v(130 + next() * 780, 40 + next() * 620)),
  }));
}

test("however wild the plans, hardly a battle lasts until evening, nobody marches on the spot, and every moment can be explained", () => {
  // An army sent to all corners of the field may still have a few units fighting then.
  let late = 0;
  for (let seed = 1; seed <= 25; seed++) {
    const both: [Plan, Plan] = [wild(seed), cannae.armies[1].plan];
    const { frames, step, outcome } = simulate(cannae, both);
    if (outcome.time >= RULES.evening) late++;
    cannae.units.forEach((unit, i) => {
      let still = 0;
      for (let f = 1; f < frames.length; f++) {
        const [was, is] = [frames[f - 1][i], frames[f][i]];
        assert.ok(Number.isFinite(is.at.x + is.at.y + is.facing + is.men + is.morale), `${unit.id} got lost in plan ${seed}`);
        const moved = Math.hypot(is.at.x - was.at.x, is.at.y - was.at.y) + Math.abs(sin((is.facing - was.facing) / 2));
        still = (is.doing === "march" || is.doing === "charge") && moved < 0.01 ? still + step : 0;
        assert.ok(still < 5, `${unit.id} marches on the spot at ${f * step} in plan ${seed}`);
        assert.ok(why(cannae, both[unit.side], i, is).endsWith("."));
      }
    });
  }
  assert.ok(late <= 3, `${late} of 25 battles went on until evening`);
});

test("new orders change a battle only from their moment on, and nothing when they are none", () => {
  const [mine, theirs] = plans();
  const first = simulate(cannae, [mine, theirs]);
  const frame = 150;
  const time = frame * first.step;
  const at = cannae.units.findIndex((u) => u.id.startsWith("hasdrubal"));
  const { at: from, facing, width } = first.frames[frame][at];
  const turned = simulate(cannae, [mine, theirs], [{ time, orders: [{ unit: cannae.units[at].id, start: { at: from, facing, width }, path: [v(from.x, 60)] }] }]);
  assert.deepEqual(turned.frames.slice(0, frame + 1), first.frames.slice(0, frame + 1));
  assert.notDeepEqual(turned.frames[frame + 1][at], first.frames[frame + 1][at]);
  assert.deepEqual(simulate(cannae, [mine, theirs], [{ time, orders: [] }]), first);
});

const TURNS: [string, Omit<Order, "unit" | "start">, (from: UnitState, to: UnitState) => boolean][] = [
  ["turns about and marches back at once", { path: [v(300, 60)] }, (_, to) => to.at.y < 70],
  ["halts where it stands", { path: [] }, (from, to) => Math.hypot(to.at.x - from.at.x, to.at.y - from.at.y) < 3 && to.doing === "stand"],
  ["turns and widens on the spot", { path: [], end: { facing: 0, width: 70 } }, (from, to) => Math.abs(to.facing) < 0.02 && Math.abs(to.width - 70) < 0.1 && Math.hypot(to.at.x - from.at.x, to.at.y - from.at.y) < 3],
];
for (const [what, order, holds] of TURNS)
  test(`a unit on the march that gets new orders ${what}`, () => {
    const { scenario } = field({ id: "a", side: 0, at: v(300, 100), path: [v(300, 240)] }, { id: "far", side: 1, at: v(700, 560), path: [v(780, 480), v(700, 400), v(780, 560)] });
    const plans = scenario.armies.map((a) => a.plan) as [Plan, Plan];
    const from = simulate(scenario, plans).frames[25][0];
    const { frames } = simulate(scenario, plans, [{ time: 10, orders: [{ unit: "a", start: { at: from.at, facing: from.facing, width: from.width }, ...order }] }]);
    assert.ok(holds(from, frames[100][0]), JSON.stringify(frames[100][0]));
  });

test("a unit in a fight that is called back gives ground at once, and a broken one hears nothing", () => {
  const { scenario, recording } = field({ id: "a", side: 0, at: v(300, 200), men: 200 }, { id: "b", side: 1, at: v(300, 350), men: 600, path: [v(300, 100)] });
  const plans = scenario.armies.map((a) => a.plan) as [Plan, Plan];
  const back = (time: number) => {
    const from = recording.frames[Math.round(time / recording.step)][0];
    return simulate(scenario, plans, [{ time, orders: [{ unit: "a", start: { at: from.at, facing: from.facing, width: from.width }, path: [v(300, 60)] }] }]);
  };
  const met = recording.happenings.find((h) => h.kind === "contact")!.time;
  const time = Math.ceil((met + 4) / recording.step) * recording.step;
  assert.equal(back(time).frames[Math.round(time / recording.step) + 3][0].doing, "fallBack");
  const broke = recording.happenings.find((h) => h.kind === "break")!.time;
  assert.deepEqual(back(Math.ceil((broke + 1) / recording.step) * recording.step), recording);
});

test("however hard a unit is struck, it falters for some seconds before it runs", () => {
  const { recording, track, when } = field(
    { id: "bows", side: 0, kind: "bowmen", men: 100, at: v(400, 200) },
    { id: "front", side: 1, kind: "lancer", men: 600, at: v(400, 400), path: [v(400, 210)] },
    { id: "rear", side: 1, kind: "lancer", men: 600, at: v(400, 40), facing: UP, path: [v(400, 40), v(400, 45), v(400, 190)] },
    { id: "far", side: 0, at: v(60, 60), men: 2000 },
  );
  const steady = track("bows").findLastIndex((s) => s.morale > 0.9) * recording.step;
  assert.ok(when("bows", "break") - steady > 15, `it ran ${when("bows", "break") - steady} s after it was steady`);
  assert.ok(when("bows", "break") - when("bows", "waver") > 4);
});

test("in a beaten army the steady march off in good order, and nobody follows them", () => {
  const { recording, track, when } = field(
    { id: "breaks", side: 0, at: v(100, 200), men: 600 }, { id: "steady", side: 0, at: v(500, 200), men: 200 },
    { id: "foe", side: 1, at: v(100, 330), men: 1800, path: [v(100, 200)] }, { id: "behind", side: 1, at: v(100, 40), facing: UP, men: 900, path: [v(100, 40), v(100, 45), v(100, 200)] },
  );
  near(recording.outcome.time, when("breaks", "break"), 0.5, "the end");
  const last = track("steady").at(-1)!;
  assert.deepEqual([last.doing, last.because, last.men], ["march", "over", 200]);
  assert.ok(last.at.y < 190);
});

/** Share of a beaten unit cut down once the battle is decided. Its enemies stand round it from the start, and it breaks at once. */
function cutDown(...foes: Put[]) {
  const { scenario } = field({ id: "a", side: 0, at: v(400, 300), men: 400 }, ...foes);
  const war = new Battle(scenario, [scenario.armies[0].plan, scenario.armies[1].plan]);
  war.bodies[0].health = 0;
  for (let tick = 1; tick <= RULES.after / TICK; tick++) {
    war.time = tick * TICK;
    for (const step of [measure, touch, watch, decide, march, push, hurt, shatter, settle]) step(war);
  }
  assert.equal(war.winner, 1);
  return 1 - war.bodies[0].men / 400;
}

test("once an army has broken the winners chase it: the fast catch more, and whoever is surrounded suffers most", () => {
  const around = (kind: Kind): Put[] => [
    { id: "n", side: 1, kind, at: v(400, 345), facing: -UP }, { id: "s", side: 1, kind, at: v(400, 255), facing: UP },
    { id: "w", side: 1, kind, at: v(345, 300), facing: 0 }, { id: "e", side: 1, kind, at: v(455, 300), facing: Math.PI },
  ];
  const [north] = around("heavy");
  const far = { ...north, at: v(400, 360) };
  const [foot, horse, none, ring] = [cutDown(far), cutDown({ ...far, kind: "cavalry" }), cutDown({ ...far, at: v(400, 550) }), cutDown(...around("heavy"))];
  assert.equal(none, 0);
  assert.ok(horse > foot + 0.1 && ring > foot + 0.1, JSON.stringify({ foot, horse, ring }));
});

test("the chase never begins before the battle is decided, and costs the winners nobody", () => {
  for (const b of battles) {
    const { frames, step, outcome } = simulate(b, [b.armies[0].plan, b.armies[1].plan]);
    const end = Math.ceil(outcome.time / step);
    frames.forEach((f, k) => k < end && assert.ok(f.every((s) => s.because !== "over"), b.id));
    b.units.forEach((u, i) => u.side === outcome.winner && assert.equal(frames.at(-1)![i].men, frames[end + 1][i].men, "the winners lose nobody more"));
  }
});

test("fright alone makes a unit falter, but not run", () => {
  const { scenario } = field({ id: "a", side: 0, at: v(400, 200) }, { id: "b", side: 1, at: v(400, 500) });
  const war = new Battle(scenario, [scenario.armies[0].plan, scenario.armies[1].plan]);
  const [b] = war.bodies;
  const suffer = (seconds: number) => {
    for (let t = 0; t < seconds; t += TICK) hurt(war);
    shatter(war);
    return b.health / b.fresh;
  };
  for (let friends = 0; friends < 3; friends++) {
    war.frights[0] = b.fresh / 2;
    suffer(20);
  }
  near(b.health / b.fresh, RULES.falters.below, 0.001, "morale after the fright");
  assert.equal(b.men, b.unit.men);
  b.harm = b.fresh / 2;
  assert.ok(suffer(TICK) > 0.2, "one blow takes some seconds to tell");
  b.harm = b.fresh / 2;
  suffer(20);
  assert.equal(b.because, "broken");
});

test("trained men hold longer than raw ones, and lose more of their number before they run", () => {
  const { scenario } = field({ id: "a", side: 0, at: v(400, 200) }, { id: "b", side: 1, at: v(400, 500) });
  const after = [0.8, 1, 1.1, 1.2, 1.4].map((quality) => {
    const [mine, his] = scenario.units;
    const war = new Battle({ ...scenario, units: [{ ...mine, quality }, his] }, [scenario.armies[0].plan, scenario.armies[1].plan]);
    const [b] = war.bodies;
    let seconds = 0;
    for (; b.health > 0; seconds += TICK) {
      b.harm = 1;
      hurt(war);
    }
    return { seconds, lost: 1 - b.men / b.unit.men };
  });
  for (const [i, { seconds, lost }] of after.slice(1).entries()) assert.ok(seconds > after[i].seconds && lost > after[i].lost);
  assert.ok(after.every(({ lost }) => lost > 0.05 && lost < 0.23));
});

test("armour helps against everybody, and a shield only against what comes from in front", () => {
  /** What ten seconds under javelins from in front or from behind cost, as a loss. */
  const left = (armour: Unit["armour"], shield: Unit["shield"], behind: boolean) => {
    const { scenario } = field({ id: "a", side: 0, at: v(400, 200) }, { id: "b", side: 1, kind: "skirmisher", at: v(400, 270) });
    const [mine, his] = scenario.units;
    const [plan, theirs] = scenario.armies.map((a) => structuredClone(a.plan));
    if (behind) plan[0].start.facing *= -1;
    const war = new Battle({ ...scenario, units: [{ ...mine, armour, shield }, his] }, [plan, theirs]);
    for (let t = 0; t < 10; t += TICK) aim(war, 1, war.bodies[1]);
    return -war.bodies[0].harm;
  };
  for (const behind of [false, true]) assert.ok(left("none", "none", behind) < left("light", "none", behind) && left("good", "none", behind) < left("full", "none", behind));
  assert.ok(left("none", "none", false) < left("none", "small", false) && left("none", "small", false) < left("none", "large", false));
  assert.equal(left("none", "large", true), left("none", "none", true));
});

test("the same men have the same skill in every battle, between 0.8 and 1.4", () => {
  const seen = new Map<string, number>();
  for (const { units } of battles) for (const { people, quality = 1 } of units) {
    assert.ok(quality >= 0.8 && quality <= 1.4, people);
    assert.equal(seen.get(people) ?? quality, quality, people);
    seen.set(people, quality);
  }
});

test("horse rides down the enemy it has broken, and then goes on with its order", () => {
  const { track } = field(
    { id: "horse", side: 0, kind: "cavalry", men: 900, width: 60, at: v(200, 200), path: [v(200, 330), v(200, 420), v(600, 420)] },
    { id: "breaks", side: 1, kind: "cavalry", at: v(200, 320), men: 60 }, { id: "far", side: 1, at: v(700, 560), men: 900 },
  );
  const horse = track("horse"), rides = horse.filter((s) => s.because === "chases");
  near(rides.length * 0.4, RULES.rideDown, 0.5, "seconds of pursuit");
  assert.ok(rides.every((s) => s.doing === "pursue"));
  assert.equal(horse[horse.findLastIndex((s) => s.because === "chases") + 1].because, "path");
});

test("pikes hold their front, and fall fast when their back is struck or their ground is broken", () => {
  const pikes: Put = { id: "pikes", side: 0, kind: "pikes", at: v(400, 200) };
  const foe: Put = { id: "foe", side: 1, at: v(400, 330), men: 800, path: [v(400, 200)] };
  const behind: Put = { id: "behind", side: 1, at: v(400, 40), facing: UP, path: [v(400, 40), v(400, 45), v(400, 200)] };
  const ford: Area = { kind: "ford", outline: [v(300, 150), v(500, 150), v(500, 250), v(300, 250)] };
  assert.equal(battle([], pikes, foe).when("pikes", "break"), Infinity);
  assert.ok(battle([], pikes, foe, behind).when("pikes", "break") < 110);
  const crossing = battle([ford], pikes, foe);
  assert.ok(crossing.track("pikes").some((s) => s.ragged) && crossing.when("pikes", "break") < Infinity);
});

test("chariots charge once, foot in front too, and then go home", () => {
  const { track, when, recording } = field({ id: "cars", side: 0, kind: "chariots", at: v(400, 200), men: 12, path: [v(400, 500)] }, { id: "foot", side: 1, at: v(400, 380) });
  assert.ok(when("cars", "charge") < 30);
  const [before, after] = [-2, 2].map((s) => at(recording, track("foot"), when("cars", "charge") + s).morale);
  assert.ok(before - after > 0.05, `${before} ${after}`);
  assert.ok(track("cars").some((s) => s.because === "done"));
  assert.equal(recording.happenings.filter((h) => h.kind === "charge" && h.unit === 0).length, 1);
});

test("an arrow that steps back and then goes ahead is a march, and one that ends behind is not", () => {
  const { track } = field({ id: "round", side: 0, at: v(300, 200), path: [v(300, 150), v(420, 150), v(420, 300)] }, { id: "back", side: 0, at: v(100, 200), path: [v(100, 100)] }, { id: "far", side: 1, at: v(700, 580) });
  assert.ok(track("round").some((s) => Math.hypot(s.at.x - 420, s.at.y - 300) < 2));
  assert.equal(track("back")[50].at.y, 200);
});

test("horse with the edge of the field at its back does not turn to and fro before elephants", () => {
  const { track } = field({ id: "horse", side: 0, kind: "cavalry", at: v(400, 40) }, { id: "beast", side: 1, kind: "elephants", men: 20, at: v(400, 200), path: [v(400, 10)] });
  const names = track("horse").map((s) => s.because).filter((b, i, all) => b !== all[i - 1]);
  assert.ok(names.filter((b) => b === "shies").length <= 1, names.join(" "));
});

test("horse will not go near elephants", () => {
  const { track, recording } = field({ id: "horse", side: 0, kind: "cavalry", at: v(400, 200) }, { id: "beast", side: 1, kind: "elephants", men: 20, at: v(400, 380), path: [v(400, 100)] });
  assert.ok(track("horse").some((s) => s.because === "shies"));
  const [a, b] = [track("horse"), track("beast")];
  const close = a.filter((s, i) => i * recording.step < 40 && Math.hypot(s.at.x - b[i].at.x, s.at.y - b[i].at.y) < 25);
  assert.equal(close.length, 0);
});

test("broken elephants trample the friends behind them", () => {
  const { recording, when, track } = field({ id: "beast", side: 0, kind: "elephants", men: 20, at: v(400, 200), path: [v(400, 330)] }, { id: "friend", side: 0, at: v(400, 120) }, { id: "foe", side: 1, at: v(400, 340), men: 900 });
  const broke = when("beast", "break");
  assert.ok(at(recording, track("friend"), broke + 1).morale - at(recording, track("friend"), broke + 25).morale > 0.03);
});

test("bowmen keep their place and shoot, and then fight whoever reaches them", () => {
  const { track } = field({ id: "bows", side: 0, kind: "bowmen", at: v(400, 200) }, { id: "foe", side: 1, at: v(400, 400), path: [v(400, 100)] });
  const doing = new Set(track("bows").slice(0, 200).map((s) => s.doing));
  assert.ok(doing.has("shoot") && doing.has("fight") && !doing.has("fallBack"), [...doing].join());
});

test("engines never leave their place", () => {
  const { track } = field({ id: "engine", side: 0, kind: "engines", men: 20, at: v(400, 100) }, { id: "friend", side: 0, at: v(200, 100) }, { id: "foe", side: 1, at: v(400, 400) });
  for (const s of track("engine").filter((s) => s.doing !== "rout" && s.doing !== "gone")) near(Math.hypot(s.at.x - 400, s.at.y - 100), 0, 1, "moved");
  assert.ok(track("foe").some((s) => s.men < 400));
});

test("an army gives up sooner once its general has fallen", () => {
  const { scenario } = field({ id: "guard", side: 1, at: v(200, 300), men: 200 }, { id: "rest", side: 1, at: v(500, 550), men: 330 }, { id: "a", side: 0, at: v(200, 200), men: 900, path: [v(200, 330)] });
  const fight = (extra: Partial<Scenario>) => simulate({ ...scenario, ...extra, armies: [scenario.armies[0], { ...scenario.armies[1], general: "Darius" }], groups: { g: { name: "Guard", leader: { name: "Darius", with: "guard" } } } }, scenario.armies.map((a) => a.plan) as [Plan, Plan]);
  const fell = fight({});
  assert.match(fell.outcome.why, /Darius had fallen/);
  assert.ok(fell.happenings.some((h) => h.kind === "general"));
});

test("a fresh wing that never fought does not win for an army that has broken", () => {
  const { scenario } = field(...[0, 1, 2, 3].flatMap((n) => [{ id: `a${n}`, side: 0 as const, at: v(100 + 150 * n, 200) }, { id: `b${n}`, side: 1 as const, at: v(100 + 150 * n, 500) }]));
  /** Side 0 holds on by a thread everywhere, one of its four units has run, and so many of the others'. */
  const ends = (ran: number, time: number) => {
    const war = new Battle(scenario, [scenario.armies[0].plan, scenario.armies[1].plan]);
    war.time = time;
    for (const b of war.bodies) {
      const n = Number(b.unit.id[1]);
      if (n < (b.unit.side ? ran : 1)) b.fled = 0;
      else if (b.unit.side === 0) b.health = b.fresh * 0.1;
    }
    settle(war);
    return war.winner;
  };
  assert.equal(ends(2, 100), 0, "half of them have broken");
  assert.equal(ends(2, RULES.evening), 0, "evening has come");
});

test("whoever only has to hold out keeps his place when the horn sounds", () => {
  const { scenario } = field({ id: "a", side: 0, at: v(400, 100) }, { id: "b", side: 1, at: v(400, 400) }, { id: "slingers", side: 0, kind: "skirmisher", at: v(400, 360) });
  const { frames } = simulate({ ...scenario, goal: { holds: 1, until: 150 } }, scenario.armies.map((a) => a.plan) as [Plan, Plan]);
  assert.ok(frames.some(([a]) => a.because === "horn"));
  assert.ok(frames.every(([, b]) => b.because !== "horn"));
});

test("whoever has to win and never attacks has lost, and no horn sends him forward", () => {
  const { scenario } = field({ id: "a", side: 0, at: v(400, 100) }, { id: "b", side: 1, at: v(400, 400) });
  const { frames, outcome } = simulate({ ...scenario, goal: { holds: 1, until: 150 } }, scenario.armies.map((a) => a.plan) as [Plan, Plan]);
  assert.equal(outcome.winner, 1);
  assert.match(outcome.why, /never attacked/);
  assert.ok(frames.every(([a]) => a.because !== "horn"));
});

test("a target means nothing to a unit that cannot strike", () => {
  for (const kind of ["camels", "baggage"] as const) {
    const { track } = field({ id: "a", side: 0, kind, at: v(200, 100), target: "b" }, { id: "friend", side: 0, at: v(500, 200) }, { id: "b", side: 1, at: v(500, 400) });
    assert.ok(track("a").every((s) => s.because !== "target"));
  }
});

const far: Put = { id: "far", side: 1, at: v(780, 580), men: 20 };

test("foot behind a rampart holds off three times its number for a while, and horse cannot climb it", () => {
  const rampart = box("rampart", 0, 306, 800, 6);
  const put: Put[] = [{ id: "guards", side: 0, at: v(400, 296), men: 200 }, { id: "comes", side: 1, at: v(400, 420), men: 600, path: [v(400, 250)] }, far, { id: "rest", side: 0, at: v(20, 20), men: 400 }];
  const held = battle([rampart], ...put).when("guards", "break");
  assert.ok(held > field(...put).when("guards", "break") * 1.7, `${held}`);
  const { track } = battle([rampart], { id: "horse", side: 1, kind: "cavalry", at: v(400, 420), path: [v(400, 200)] }, { id: "other", side: 0, at: v(20, 20) });
  assert.ok(track("horse").slice(0, 300).every((s) => s.at.y > 300));
});

test("men who lie hidden keep still until the first of their side fights, and then strike hard", () => {
  const put: Put[] = [
    { id: "bait", side: 0, at: v(400, 300), men: 600 },
    { id: "hidden", side: 0, at: v(480, 200), ambush: true, path: [v(420, 380)], target: "comes" },
    { id: "comes", side: 1, at: v(400, 520), men: 600, path: [v(400, 200)] },
  ];
  const { recording, track, when } = field(...put);
  const met = when("bait", "contact");
  const [hidden, comes] = [track("hidden"), track("comes")];
  for (const s of hidden.slice(1, Math.floor(met / recording.step))) assert.ok(s.hidden && s.because === "lurks" && s.at.x === 480);
  assert.ok(comes.slice(0, Math.floor(met / recording.step)).every((s) => s.foe !== 1));
  assert.ok(!hidden.at(-1)!.hidden && when("hidden", "charge") < Infinity);
});

test("nobody goes for men in the woods before he is close, and in fog nobody sees far", () => {
  const woods = box("woods", 300, 100, 200, 100);
  const put: Put[] = [{ id: "bows", side: 1, kind: "skirmisher", at: v(400, 250), men: 100 }, { id: "a", side: 0, at: v(400, 170) }];
  assert.ok(battle([], ...put).track("bows").slice(0, 10).some((s) => s.doing === "shoot"));
  const { track } = battle([woods], ...put);
  assert.ok(track("bows").slice(0, 10).every((s) => s.doing !== "shoot") && track("a")[5].hidden);
  const { scenario } = field(...put);
  const plans = scenario.armies.map((a) => a.plan) as [Plan, Plan];
  assert.ok(simulate({ ...scenario, ground: { ...scenario.ground, fog: { sight: 40 } } }, plans).frames.slice(0, 10).every(([bows]) => bows.doing !== "shoot"));
});

test("a marching column struck from the side becomes a line that faces its enemy, without moving", () => {
  const { track, when } = field({ id: "column", side: 0, at: v(400, 200), facing: 0, width: 12, men: 600, column: true, path: [v(700, 200)] }, { id: "foe", side: 1, at: v(440, 330), path: [v(440, 150)] }, far);
  const formed = track("column").findIndex((s, i, all) => i > 0 && s.width > all[i - 1].width + 20);
  const [before, after] = [track("column")[formed - 1], track("column")[formed]];
  near(Math.hypot(before.at.x - after.at.x, before.at.y - after.at.y), 0, 1.5, "moved");
  // A quarter turn first, and then it keeps its front to him as he comes.
  const [turned, foe] = [track("column")[formed + 5], track("foe")[formed + 5]];
  near(turned.facing, atan2(foe.at.y - turned.at.y, foe.at.x - turned.at.x), 0.03, "faces him");
  near(after.width, before.depth, 1, "as wide as it was long");
  assert.ok(formed * 0.4 < when("column", "contact"));
});

test("a marching column that meets an enemy ahead widens before him", () => {
  const { track } = field({ id: "column", side: 0, at: v(400, 100), width: 12, men: 600, column: true, path: [v(400, 500)] }, { id: "foe", side: 1, at: v(400, 380), path: [v(400, 100)] });
  assert.ok(track("column").some((s) => s.doing === "fight" && s.width > 30 && Math.abs(s.facing - UP) < 0.1));
});

test("whoever is sent against men behind a rampart storms it", () => {
  const rampart = box("rampart", 0, 306, 800, 6);
  const { track, when } = battle([rampart], { id: "guards", side: 0, at: v(400, 296), men: 200 }, { id: "comes", side: 1, at: v(400, 420), men: 900, path: [v(400, 330)], target: "guards" }, far, { id: "rest", side: 0, at: v(20, 20), men: 400 });
  assert.ok(when("comes", "contact") < 60 && when("guards", "break") < Infinity);
  assert.ok(track("comes").some((s) => s.doing === "fight"));
});

test("a second line stays behind the friend who fights before it, and steps in when he breaks", () => {
  const { track, when, recording } = field(
    { id: "first", side: 0, at: v(400, 270), men: 300 },
    { id: "second", side: 0, at: v(400, 235), men: 600 },
    { id: "comes", side: 1, at: v(400, 400), men: 900, path: [v(400, 200)] },
    far,
  );
  const [met, broke] = [when("first", "contact"), when("first", "break")];
  assert.ok(met < broke && broke < Infinity);
  for (let t = met; t < broke; t += recording.step) {
    const [a, b] = [at(recording, track("first"), t), at(recording, track("second"), t)];
    assert.ok(b.at.y < a.at.y && b.doing !== "fight", `${t}`);
  }
  assert.ok(track("second").some((s) => s.doing === "fight"));
});

test("a battle does not depend on the order in which the units are listed", () => {
  const put: Put[] = [
    { id: "a", side: 0, at: v(340, 200), path: [v(340, 420)] },
    { id: "b", side: 0, at: v(400, 200), path: [v(420, 420)], men: 500 },
    { id: "c", side: 0, at: v(380, 160), path: [v(380, 420)] },
    { id: "d", side: 1, at: v(350, 420), path: [v(360, 180)], men: 600 },
    { id: "e", side: 1, at: v(430, 430), path: [v(410, 180)], men: 450 },
    { id: "f", side: 1, kind: "cavalry", at: v(560, 430), path: [v(480, 200)] },
  ];
  const [one, other] = [field(...put), field(...put.toReversed())];
  for (const { id } of put) {
    const [a, b] = [one.track(id).at(-1)!, other.track(id).at(-1)!];
    near(Math.hypot(a.at.x - b.at.x, a.at.y - b.at.y), 0, 0.01, id);
    assert.equal(one.when(id, "break"), other.when(id, "break"));
  }
});

test("whoever fights before a gate does not press his whole front through the wall, and gets through the gate once his enemy draws off", () => {
  const walls = [box("wall", 0, 300, 394, 3), box("wall", 406, 300, 394, 3)];
  const { track } = battle(walls,
    { id: "guards", side: 0, at: v(400, 325), men: 400, width: 10, facing: UP, path: [v(400, 230)] },
    { id: "comes", side: 1, at: v(400, 420), men: 500, width: 30, path: [v(400, 150)] },
    far, { id: "rest", side: 0, at: v(20, 20), men: 400 });
  // Only while the guards draw off: later they push him back.
  const comes = track("comes").slice(0, track("guards").findLastIndex((s) => s.doing === "fallBack"));
  // Wherever it lies across the wall, it has given up most of what does not fit through the gate of 12 m, and a few metres still go as it narrows.
  for (const [k, s] of comes.entries()) if (s.doing !== "rout" && s.at.y - s.depth / 2 < 299 && s.at.y + s.depth / 2 > 304) assert.ok(s.width <= 12 / RULES.gate + 3, `${s.width} m wide in the wall, at frame ${k}`);
  assert.ok(comes.some((s) => s.doing === "fight") && comes.at(-1)!.at.y < 290);
});

test("a unit that waits says whether it had an arrow, and only the player is told of his own orders", () => {
  const { recording, scenario } = field({ id: "waits", side: 0, at: v(100, 100) }, { id: "came", side: 0, at: v(300, 100), path: [v(300, 120)] }, { id: "red", side: 1, at: v(100, 580) });
  const says = (i: number) => why(scenario, scenario.armies[scenario.units[i].side].plan, i, recording.frames[20][i]);
  assert.equal(says(0), "You drew no arrow for it, so it holds its place.");
  assert.equal(says(1), "It has come to the end of its arrow and waits there.");
  assert.equal(says(2), "Holding its place, as ordered.");
});

test("before the first step a unit says what it is about to do", () => {
  const { recording, scenario } = field({ id: "goes", side: 0, at: v(100, 100), path: [v(100, 200)] }, { id: "gives", side: 0, at: v(300, 100), path: [v(300, 50)] }, { id: "hunts", side: 0, at: v(500, 100), target: "red" }, { id: "red", side: 1, at: v(100, 580) });
  const says = [0, 1, 2].map((i) => why(scenario, scenario.armies[0].plan, i, recording.frames[0][i]));
  assert.deepEqual(says, ["About to follow its arrow.", "Waiting for the enemy. Then it gives ground slowly, as you ordered.", "About to go for red, as you ordered."]);
});

test("no unit says it has come to the end of its arrow while it stands far from there", () => {
  for (const battle of battles) {
    const { frames } = simulate(battle, [battle.armies[0].plan, battle.armies[1].plan]);
    battle.units.forEach(({ id, side }, i) => {
      const { plan } = battle.armies[side];
      const end = plan.find((o) => o.unit === id)?.path.at(-1);
      for (const f of frames) if (end && why(battle, plan, i, f[i]).includes("the end of its arrow")) assert.ok(Math.hypot(f[i].at.x - end.x, f[i].at.y - end.y) < 31, `${id} at ${battle.id}`);
    });
  }
});

test("in no battle does a unit that has gone for the next enemy ride back to the end of its arrow", () => {
  for (const battle of battles) {
    const { frames } = simulate(battle, [battle.armies[0].plan, battle.armies[1].plan]);
    battle.units.forEach(({ id }, i) => {
      const went = frames.findIndex((f) => f[i].because === "next");
      assert.ok(went < 0 || frames.slice(went).every((f) => f[i].because !== "returns"), `${id} at ${battle.id}`);
    });
  }
});

test("foot marches from afar, walks near the enemy and charges the last metres", () => {
  const { recording, track, when } = field({ id: "comes", side: 0, at: v(400, 100), path: [v(400, 420)] }, { id: "waits", side: 1, at: v(400, 400) });
  const paces = track("comes").map((s, f, all) => ({ s, pace: f ? Math.hypot(s.at.x - all[f - 1].at.x, s.at.y - all[f - 1].at.y) / recording.step : 0 }));
  const met = Math.round(when("comes", "contact") / recording.step);
  const [charge, walk] = [paces.findIndex(({ s }) => s.doing === "charge"), paces.findIndex(({ pace }, f) => f > 5 && pace < 2.5)];
  assert.ok(walk > 0 && charge > walk && met > charge, `walks at ${walk}, charges at ${charge}, strikes at ${met}`);
  near(paces[walk - 2].pace, 3, 0.01, "march");
  near(paces[charge - 2].pace, 3 * RULES.foot.walks, 0.01, "walk");
  near(paces[charge + 2].pace, 3 * RULES.foot.charges, 0.01, "charge");
  assert.ok(track("comes")[charge].foe === 1 && (met - charge) * recording.step < 6);
});

test("two lines on the same ground do no more harm than one", () => {
  const hurt = (...more: Put[]) => {
    const { recording, track } = field({ id: "red", side: 1, at: v(400, 322), men: 2000, width: 40 }, { id: "blue", side: 0, at: v(400, 300) }, ...more);
    return 1 - at(recording, track("red"), 8).morale;
  };
  const [one, two] = [hurt(), hurt({ id: "second", side: 0, at: v(400, 299) })];
  assert.ok(one > 0 && two < one * 1.1, `${two} against ${one}`);
});

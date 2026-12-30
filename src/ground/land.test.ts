import assert from "node:assert/strict";
import { test } from "node:test";
import { PACE } from "../rules/kinds.ts";
import { within } from "./areas.ts";
import { groundOf, heightsOf, type Point } from "./land.ts";
import { LANDS, type LandName } from "./lands.ts";

const names = Object.keys(LANDS) as LandName[];
/** Whether a body may stand at a place of the land, in its own real metres. */
const open = (land: LandName, p: Point) => !LANDS[land].areas.some((a) => !PACE[a.kind].foot && within(a.outline, p));

/** Metres of the shortest open way between two places, by squares of 5 m, or Infinity. `shut` bars more ground. */
function way(land: LandName, from: Point, to: Point, shut: (p: Point) => boolean = () => false): number {
  const { size } = LANDS[land], step = 5, cols = Math.floor(size[0] / step) + 1, rows = Math.floor(size[1] / step) + 1;
  const at = (i: number): Point => [(i % cols) * step - size[0] / 2, Math.floor(i / cols) * step - size[1] / 2], cell = ([x, y]: Point) => Math.round((y + size[1] / 2) / step) * cols + Math.round((x + size[0] / 2) / step);
  const far = new Map([[cell(from), 0]]), next = [cell(from)], end = cell(to);
  for (const i of next) {
    if (i === end) return far.get(i)! * step;
    const c = i % cols, r = Math.floor(i / cols);
    for (const j of [c > 0 ? i - 1 : -1, c < cols - 1 ? i + 1 : -1, r > 0 ? i - cols : -1, r < rows - 1 ? i + cols : -1])
      if (j >= 0 && !far.has(j) && open(land, at(j)) && !shut(at(j))) far.set(j, far.get(i)! + 1), next.push(j);
  }
  return Infinity;
}

for (const name of names)
  test(`${name}: heights pass through their points, and areas have few corners`, async () => {
    const land = LANDS[name], { size, cell, unit } = land, { heights } = await land.heights(), first = heights.split(" ", 2).map(Number), height = heightsOf(land, heights);
    assert.ok(Math.abs(height(-size[0] / 2 + cell, -size[1] / 2) - first[1] * unit) < 1e-9);
    const ground = groundOf(name, 3.6, 500, 300);
    assert.ok(ground.areas.reduce((n, a) => n + a.outline.length, 0) < 700);
    for (const { outline } of ground.areas) for (const p of outline) assert.ok(p.x >= -40.001 && p.x <= 540.001 && p.y >= -40.001 && p.y <= 340.001);
  });

test("a place of the land lies at the same place of the field at any scale", () => {
  const inside = (scale: number, width: number, height: number, [x, y]: Point) =>
    groundOf("cannae", scale, width, height).areas.filter((a) => a.kind === "river").some((a) => within(a.outline.map((p): Point => [p.x, p.y]), [x / scale + width / 2, y / scale + height / 2]));
  for (const [scale, width, height] of [[3.6, 1000, 700], [2, 1500, 1000]]) {
    assert.ok(inside(scale, width, height, [-1138, -34]));
    assert.ok(!inside(scale, width, height, [-1090, -34]));
  }
});

test("Cannae: the river cannot be crossed, and both armies have dry ground between it and the hill", () => {
  assert.equal(way("cannae", [-945, -300], [-1400, -300], ([x, y]) => Math.abs(x) > 1600 || Math.abs(y) > 1300), Infinity);
  for (const p of [[-945, -300], [-725, -390], [880, -300], [-850, 300], [845, 300]] as Point[]) assert.ok(open("cannae", p));
});

test("Carrhae: the stream can be waded", () => {
  assert.ok(way("carrhae", [0, 0], [0, 1100]) < 1300);
});

test("Thermopylae: the only way past the wall is its gate, unless one comes over the mountain", () => {
  const gate: (p: Point) => boolean = ([x, y]) => Math.abs(x - 2) < 6 && y > 0 && y < 45;
  assert.ok(way("thermopylae", [-330, -42], [60, 25]) < 550);
  assert.equal(way("thermopylae", [-330, -42], [60, 25], gate), Infinity);
  assert.ok(way("thermopylae", [820, -300], [130, 70]) < 1500, "the Immortals' way down");
  assert.ok(open("thermopylae", [130, 25]), "the Kolonos");
});

test("the Hydaspes: one ford and pools on both sides of it", () => {
  const far = ([x, y]: Point) => Math.abs(x) > 1950 || Math.abs(y) > 1650;
  const bank = [-1200, -600, 0, 600, 1200].map((y) => way("hydaspes", [1000, y], [1850, y], far));
  assert.ok(bank.some(Number.isFinite), "somebody can wade over");
  const ford = LANDS.hydaspes.areas.find((a) => a.kind === "ford")!.outline;
  assert.equal(way("hydaspes", [1000, 0], [1850, 0], (p) => far(p) || within(ford, p)), Infinity);
});

test("the Trebia can be waded everywhere, and Trasimene's lake nowhere", () => {
  assert.ok(way("trebia", [900, 0], [2300, 0]) < 1600);
  assert.ok(!open("trasimene", [0, -1700]));
  assert.ok(way("trasimene", [-1900, -1700], [-600, -1000]) < 3000, "the narrows between the hill and the lake");
});

test("a field may lie off the middle of its land", () => {
  const marsh = (middle?: { x: number; y: number }) => groundOf("marathon", 2, 1300, 1160, middle).areas.find((a) => a.kind === "marsh");
  assert.equal(marsh({ x: 0, y: -600 }), undefined);
  const there = marsh({ x: 0, y: 1500 })!, first = LANDS.marathon.areas.find((a) => a.kind === "marsh")!.outline[0];
  assert.ok(there.outline.some((p) => Math.hypot(p.x - (first[0] / 2 + 650), p.y - ((first[1] - 1500) / 2 + 580)) < 0.01));
});

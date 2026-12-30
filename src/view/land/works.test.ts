import assert from "node:assert/strict";
import { test } from "node:test";
import { dug, piecesOf, towersOf } from "./works.ts";

const wall = { line: [[-50, 0], [50, 0]] as [number, number][], ditch: [4, 2] as [number, number], bank: [6, 2] as [number, number], fence: 1.5, towers: 25 };

test("a bank rises left of its line and a ditch sinks right of it, and nothing else moves", () => {
  const cols = 121, heights = new Float32Array(cols * 41);
  dug(heights, cols, 1, [-60, -20], piecesOf([wall]));
  const at = (x: number, y: number): number => heights[(y + 20) * cols + x + 60]!;
  assert.equal(at(0, -2), -2);
  assert.ok(at(0, 2) > 1.4 && at(0, 2) <= 2);
  for (const [x, y] of [[0, 0], [0, 8], [0, -6], [-58, 0], [58, 0]]) assert.ok(Math.abs(at(x!, y!)) < 1e-6, `${x}, ${y}`);
});

test("towers stand behind the line, evenly along all of it", () => {
  const bent = { ...wall, line: [[0, 0], [40, 0], [40, 40]] as [number, number][] };
  assert.deepEqual(towersOf(piecesOf([bent])).map(({ at }) => at.map(Math.round)), [[0, 3], [25, 3], [37, 10], [37, 35]]);
  assert.equal(towersOf(piecesOf([{ line: wall.line }])).length, 0);
});

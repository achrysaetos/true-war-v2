import assert from "node:assert/strict";
import { test } from "node:test";
import { beside } from "./lettering.ts";

const half = { x: 60, y: 10 }, how = { clear: 5, far: 60, slack: 0 }, north = { x: 0, y: 1 }, south = { x: 0, y: -1 };
const line = (x: number, y: number, facing = 0) => ({ x, y, facing, width: 200, depth: 20 });

test("a name stands close behind its line", () => {
  const at = beside({ x: 0, y: 0 }, half, south, [line(0, 0)], [], how)!;
  assert.ok(at.x === 0 && at.y < -24 && at.y > -27, `${at.y}`);
});

test("a name between two lines belongs to the nearer one, or stands elsewhere", () => {
  assert.equal(beside({ x: 0, y: 0 }, half, south, [line(0, 0)], [line(0, -47)], how), undefined);
  assert.ok(beside({ x: 0, y: 0 }, half, south, [line(0, 0)], [line(0, -80)], how));
  assert.ok(beside({ x: 0, y: 0 }, half, north, [line(0, 0)], [line(0, -47)], how));
});

test("a name does not pass over others to stand far from its men", () => {
  assert.equal(beside({ x: 0, y: 0 }, half, south, [line(0, 0)], [line(0, -25), line(0, -50), line(0, -75)], how), undefined);
});

test("in a marching column each name stands by its own part", () => {
  const along = Math.PI / 4, column = [0, 1, 2].map((i) => ({ x: i * 150, y: i * 150, facing: along + Math.PI / 2, width: 200, depth: 20 }));
  const at = beside(column[1], half, south, [column[1]], [column[0], column[2]], how);
  assert.ok(at && at.y < 150 && at.y > 50, JSON.stringify(at));
});

test("a name longer than its men does not stand along somebody else's line", () => {
  const short = { ...line(0, 0), width: 40 }, next = { ...line(140, 18), width: 200 };
  assert.equal(beside({ x: 0, y: 0 }, half, { x: 1, y: 0 }, [short], [next], how), undefined);
});

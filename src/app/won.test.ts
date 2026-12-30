import assert from "node:assert/strict";
import { test } from "node:test";
import { newcomer, win, winAt } from "./won.ts";

test("a win with one's own plan is not lost to a later one with the general's", () => {
  const kept: Record<string, string> = {};
  Object.assign(globalThis, { localStorage: Object.assign(Object.create({ getItem: (k: string) => kept[k] ?? null, setItem(k: string, v: string) { this[k] = kept[k] = v; } })) });
  assert.equal(winAt("cannae"), undefined);
  assert.equal(newcomer(), true);
  win("cannae", "given");
  assert.equal(winAt("cannae"), "given");
  win("cannae", "drawn");
  win("cannae", "given");
  assert.equal(winAt("cannae"), "drawn");
  assert.equal(winAt("cannae-rome"), undefined);
  localStorage.setItem("plan-cannae", "{}");
  assert.equal(newcomer(), false);
});

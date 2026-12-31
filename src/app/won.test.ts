import assert from "node:assert/strict";
import { test } from "node:test";
import { comeBack, isBack, newcomer, win, winAt } from "./won.ts";

test("a win with one's own plan is not lost to a later one with the general's", () => {
  // Like the browser's, it lists what it holds and hides its methods.
  const localStorage: Record<string, unknown> = Object.create({
    getItem(this: Record<string, unknown>, name: string) { return this[name] ?? null; },
    setItem(this: Record<string, unknown>, name: string, value: string) { this[name] = value; },
  });
  Object.assign(globalThis, { localStorage });
  assert.equal(winAt("cannae"), undefined);
  assert.equal(newcomer(), true);
  win("cannae", "given");
  assert.equal(winAt("cannae"), "given");
  win("cannae", "drawn");
  win("cannae", "given");
  assert.equal(winAt("cannae"), "drawn");
  assert.equal(winAt("cannae-rome"), undefined);
  localStorage["plan-cannae"] = "{}";
  assert.equal(newcomer(), false);
});

test("a general is back until the plan he came back with is beaten", () => {
  comeBack("zama-2");
  comeBack("zama-2");
  assert.equal(isBack("zama"), true);
  assert.equal(isBack("zama-carthage"), false);
  win("zama-2", "drawn");
  assert.equal(isBack("zama"), false);
});

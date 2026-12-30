import assert from "node:assert/strict";
import { test } from "node:test";
import type { Vec } from "./types.ts";
import { gliding } from "./keys.ts";

test("the map moves while W, A, S or D is held, and stops when it is let go or the page is left", () => {
  const page = new EventTarget(), stop = new AbortController();
  Object.assign(globalThis, { addEventListener: page.addEventListener.bind(page), HTMLInputElement: class {}, HTMLTextAreaElement: class {} });
  const key = (name: string, code: string, more = {}) => page.dispatchEvent(Object.assign(new Event(name), { code, ...more }));
  const by = gliding(stop.signal, () => {}), still = (p: Vec) => !p.x && !p.y;
  assert.ok(still(by(0.01)));
  key("keydown", "KeyD");
  assert.equal(by(0.01).x, -9);
  key("keydown", "KeyW");
  const both = by(0.01);
  assert.ok(Math.abs(Math.hypot(both.x, both.y) - 9) < 1e-9, "two keys together are no faster");
  key("keyup", "KeyD");
  assert.deepEqual(by(0.01), { x: 0, y: 9 });
  page.dispatchEvent(new Event("blur"));
  assert.ok(still(by(0.01)));
  key("keydown", "KeyS", { ctrlKey: true });
  assert.ok(still(by(0.01)), "Ctrl and S saves the page");
  stop.abort();
  key("keydown", "KeyA");
  assert.ok(still(by(0.01)));
});

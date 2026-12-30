import assert from "node:assert/strict";
import test from "node:test";
import { every } from "../battles/all.ts";
import { Closer, beside, drawnUp, whole } from "./closer.ts";

const page = { x: 1280, y: 800 };
const near = (a: number, b: number) => assert.ok(Math.abs(a - b) < 1e-6, `${a} is not ${b}`);

test("the place under the pointer stays under it", () => {
  const closer = new Closer(() => page, every[0]), at = { x: 900, y: 300 };
  closer.zoom({ x: 500, y: 400 }, 2);
  const before = closer.back(at);
  closer.zoom(at, 1.7);
  near(closer.back(at).x, before.x);
  near(closer.back(at).y, before.y);
  near(closer.on(before).x, at.x);
});

test("it never shows past the whole field, and all the way out is exactly the whole field", () => {
  const closer = new Closer(() => page, every[0]);
  closer.zoom({ x: 1200, y: 40 }, 4);
  closer.zoom({ x: 0, y: 800 }, 0.4);
  const [a, b] = [closer.back({ x: 0, y: 0 }), closer.back(page)];
  assert.ok(a.x >= 0 && a.y >= 0 && b.x <= page.x && b.y <= page.y);
  closer.zoom({ x: 300, y: 500 }, 0.01);
  assert.equal(closer.times, 1);
  assert.deepEqual(closer.on({ x: 123, y: 45 }), { x: 123, y: 45 });
});

test("the whole field lies between the title and the bar below, in a wide window and a narrow one", () => {
  for (const page of [{ x: 1280, y: 800 }, { x: 390, y: 844 }]) {
    const { scale, middle } = whole(page, { x: 1300, y: 1300 }), half = 650 * scale;
    assert.ok(middle.y - half >= 76 - 1e-6 && middle.y + half <= page.y - 84 + 1e-6);
    assert.ok(middle.x - half >= 16 - 1e-6 && middle.x + half <= page.x - 16 + 1e-6);
  }
});

test("in every battle both armies stand clear of the story, on a map that still fits the page", () => {
  for (const battle of every) for (const page of [{ x: 1280, y: 800 }, { x: 1440, y: 900 }, { x: 1920, y: 1080 }]) {
    const words = { x: 430, y: 270 }, field = { x: battle.ground.width, y: battle.ground.height }, places = drawnUp(battle);
    const { scale, middle } = beside(page, field, words, places);
    for (const p of places) assert.ok(middle.x + p.x * scale > words.x || middle.y - p.y * scale > words.y, `${battle.id} at ${page.x}`);
    assert.ok(scale >= whole(page, field).scale * 0.7 - 1e-9 && middle.x + (field.x * scale) / 2 <= page.x - 15);
  }
});

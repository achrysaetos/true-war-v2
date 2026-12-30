import assert from "node:assert/strict";
import test from "node:test";
import { battles } from "../battles/all.ts";
import { Closer, beside, drawnUp, whole } from "./closer.ts";

const page = { x: 1280, y: 800 };
const near = (a: number, b: number) => assert.ok(Math.abs(a - b) < 1e-6, `${a} is not ${b}`);

test("the place under the pointer stays under it", () => {
  const closer = new Closer(() => page, battles[0]), at = { x: 900, y: 300 };
  closer.zoom({ x: 500, y: 400 }, 2);
  const before = closer.back(at);
  closer.zoom(at, 1.7);
  near(closer.back(at).x, before.x);
  near(closer.back(at).y, before.y);
  near(closer.on(before).x, at.x);
});

test("it never shows past the whole field, and all the way out is exactly the whole field", () => {
  const closer = new Closer(() => page, battles[0]);
  closer.zoom({ x: 1200, y: 40 }, 4);
  closer.zoom({ x: 0, y: 800 }, 0.4);
  const [a, b] = [closer.back({ x: 0, y: 0 }), closer.back(page)];
  assert.ok(a.x >= 0 && a.y >= 0 && b.x <= page.x && b.y <= page.y);
  closer.zoom({ x: 300, y: 500 }, 0.01);
  assert.equal(closer.times, 1);
  assert.deepEqual(closer.on({ x: 123, y: 45 }), { x: 123, y: 45 });
});

test("the whole field lies between the title and the bar below, in a wide window and a tall one", () => {
  for (const page of [{ x: 1280, y: 800 }, { x: 1000, y: 1400 }]) {
    const { scale, middle } = whole(page, { x: 1300, y: 1300 }), half = 650 * scale;
    assert.ok(middle.y - half >= 76 - 1e-6 && middle.y + half <= page.y - 84 + 1e-6);
    assert.ok(middle.x - half >= 16 - 1e-6 && middle.x + half <= page.x - 16 + 1e-6);
  }
});

test("in every battle both armies stand clear of the story, on a map that still fits the page", () => {
  for (const battle of battles) for (const page of [{ x: 1280, y: 800 }, { x: 1440, y: 900 }, { x: 1920, y: 1080 }]) {
    const words = { x: 430, y: 270 }, field = { x: battle.ground.width, y: battle.ground.height }, places = drawnUp(battle);
    const { scale, middle } = beside(page, field, words, places);
    for (const p of places) assert.ok(middle.x + p.x * scale > words.x || middle.y - p.y * scale > words.y, `${battle.id} at ${page.x}`);
    assert.ok(scale >= whole(page, field).scale * 0.7 - 1e-9 && middle.x + (field.x * scale) / 2 <= page.x - 15);
  }
});

test("on a phone, upright or sideways, the armies are all on the page and stand clear of a short story", () => {
  for (const battle of battles) for (const [page, words] of [[{ x: 390, y: 664 }, { x: 366, y: 190 }], [{ x: 750, y: 342 }, { x: 250, y: 250 }]]) {
    const closer = new Closer(() => page, battle), men = drawnUp(battle), { scale, middle } = whole(page, { x: battle.ground.width, y: battle.ground.height });
    closer.clearOf(words, men);
    const places = men.map((p) => closer.on({ x: middle.x + p.x * scale, y: middle.y - p.y * scale })), at = `${battle.id} at ${page.x}`;
    assert.ok(places.every((p) => p.x > 0 && p.x < page.x && p.y > 0 && p.y < page.y), `${at}: all on the page`);
    // The column in the forest is as long as a phone held sideways, and at Marathon the Persian horse stands a mile behind the rest: there the story lies over some until the first touch.
    if (!(page.x === 750 ? "teutoburg" : "marathon").includes(battle.id)) assert.ok(places.every((p) => p.x > words.x || p.y > words.y), `${at}: clear of the story`);
  }
});

test("a phone that is turned round shows both armies again", () => {
  let page = { x: 390, y: 664 };
  const closer = new Closer(() => page, battles[0]);
  closer.clearOf({ x: 0, y: 0 }, drawnUp(battles[0]));
  const { times } = closer;
  closer.zoom({ x: 10, y: 600 }, 5);
  page = { x: 664, y: 390 };
  assert.ok(closer.times < 5);
  page = { x: 390, y: 664 };
  closer.whole();
  closer.clearOf({ x: 0, y: 0 }, drawnUp(battles[0]));
  assert.equal(closer.times, times);
});

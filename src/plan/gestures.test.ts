import assert from "node:assert/strict";
import test from "node:test";
import type { Kind, Order, Scenario, Side, Vec } from "../shared/types.ts";
import { byUnit, givesGround, Hand, type Sheet } from "./gestures.ts";

const UP = Math.PI / 2;
const order = (unit: string, x: number, y: number, facing = UP): Order => ({ unit, start: { at: { x, y }, facing, width: 40 }, path: [] });
const unit = (id: string, side: Side, kind: Kind = "heavy") => ({ id, side, name: id, kind, people: "gaul", men: 400 });
const scenario: Scenario = {
  id: "t", title: "", date: "", story: "", scale: 1,
  ground: { width: 1000, height: 700, areas: [] },
  units: [unit("a", 0), unit("b", 0), unit("c", 0), unit("foe", 1)],
  armies: [
    { name: "", general: "", strength: 1000, zone: { min: { x: 0, y: 0 }, max: { x: 1000, y: 300 } }, plan: [order("a", 200, 200), order("b", 300, 200), order("c", 700, 100)] },
    { name: "", general: "", strength: 1000, zone: { min: { x: 0, y: 400 }, max: { x: 1000, y: 700 } }, plan: [order("foe", 200, 500, -UP)] },
  ],
};
const hand = new Hand(scenario, 1);
const fresh: Sheet = { orders: byUnit(scenario.armies[0].plan), picked: [] };
const v = (x: number, y: number): Vec => ({ x, y });
/** Presses at the first point, goes through the others and lets go. */
const drag = (sheet: Sheet, ...way: Vec[]) => {
  const grip = hand.feel(sheet, way[0]);
  return hand.drag(hand.press(sheet, grip), grip, way);
};
const near = (p: Vec, q: Vec, far = 6) => assert.ok(Math.hypot(p.x - q.x, p.y - q.y) <= far, `${JSON.stringify(p)} is not near ${JSON.stringify(q)}`);

test("dragging a unit inside our ground places it and nothing else", () => {
  const { orders } = drag(fresh, v(700, 100), v(600, 150));
  near(orders.c.start.at, v(600, 150), 0.01);
  assert.deepEqual(orders.c.path, []);
  assert.deepEqual([orders.a, orders.b], [fresh.orders.a, fresh.orders.b]);
});

test("a unit dragged onto the enemy stays home and attacks him", () => {
  const { orders } = drag(fresh, v(200, 200), v(200, 280), v(200, 400), v(200, 500));
  near(orders.a.start.at, v(200, 200), 0);
  near(orders.a.path.at(-1)!, v(200, 500));
  assert.equal(orders.a.target, "foe");
});

test("pulling the short arrow draws a march, and pulling it home strikes it out", () => {
  const tip = hand.tip(fresh.orders.c);
  const sent = drag(fresh, tip, v(700, 250), v(900, 250));
  near(sent.orders.c.path.at(-1)!, v(900, 250));
  assert.ok(sent.orders.c.path.length >= 2, "keeps the bend");
  const home = drag(sent, v(900, 250), v(700, 250), v(700, 105));
  assert.deepEqual(home.orders.c.path, []);
});

test("going back over the line rubs it out", () => {
  const { orders } = drag(fresh, hand.tip(fresh.orders.c), v(700, 450), v(700, 300));
  assert.equal(orders.c.path.length, 1);
  near(orders.c.path[0], v(700, 300));
});

test("an arrow grabbed in the middle is drawn anew from there", () => {
  const sent = drag(fresh, hand.tip(fresh.orders.c), v(700, 600));
  const bent = drag(sent, v(700, 350), v(850, 350));
  near(bent.orders.c.path[0], v(700, 350));
  near(bent.orders.c.path.at(-1)!, v(850, 350));
});

test("pulling an end widens the line and leaves the other end where it was", () => {
  const picked = hand.press(fresh, { on: "body", unit: "c" });
  const { orders } = drag(picked, v(732, 100), v(772, 100));
  assert.equal(orders.c.start.width, 80);
  near(orders.c.start.at, v(720, 100), 0.01);
  assert.equal(orders.c.start.facing, UP);
});

test("pulling an end round turns the line, with its front still in front", () => {
  const picked = hand.press(fresh, { on: "body", unit: "c" });
  const { orders } = drag(picked, v(732, 100), v(692, 60));
  assert.ok(Math.abs(orders.c.start.facing) < 1e-6, "right end pulled back: faces right");
  assert.ok(Math.abs(orders.c.start.width - 40) < 1e-6);
});

test("a box picks units, and what is done to one is done to all", () => {
  const boxed = drag(fresh, v(120, 100), v(380, 290));
  assert.deepEqual(boxed.picked, ["a", "b"]);
  const moved = drag(boxed, v(200, 200), v(250, 150));
  near(moved.orders.b.start.at, v(350, 150), 0.01);
  const sent = drag(boxed, hand.tip(boxed.orders.a), v(200, 500));
  near(sent.orders.b.path.at(-1)!, v(300, 500));
  assert.equal(sent.orders.a.target, "foe");
  assert.equal(sent.orders.b.target, undefined);
});

test("units never stand on each other or outside our ground", () => {
  const { orders } = drag(fresh, v(700, 100), v(305, 200));
  assert.ok(Math.abs(orders.c.start.at.x - 300) >= 40 || Math.abs(orders.c.start.at.y - 200) >= 12, JSON.stringify(orders.c.start));
  near(drag(fresh, v(700, 100), v(700, 310)).orders.c.start.at, v(700, 300), 0.01);
});

test("only an arrow that starts backwards gives ground", () => {
  const c = fresh.orders.c;
  assert.equal(givesGround({ ...c, path: [v(700, 40)] }), true);
  assert.equal(givesGround({ ...c, path: [v(800, 100)] }), false);
  assert.equal(givesGround(c), false);
});

test("an arrow drawn into or across a river stays on its own bank", () => {
  const river = [v(850, 0), v(900, 0), v(880, 350), v(900, 700), v(850, 700), v(830, 350)];
  const wide = new Hand({ ...scenario, ground: { ...scenario.ground, areas: [{ kind: "river", outline: river }] } }, 1);
  const sheet: Sheet = { orders: fresh.orders, picked: ["a", "c"] };
  const pull = (...way: Vec[]) => wide.drag(sheet, { on: "arrow", unit: "c", kept: [fresh.orders.c.start.at] }, way).orders;
  const dry = (path: Vec[]) => {
    for (let i = 1; i < path.length; i++) for (let k = 0; k <= 50; k++) {
      const p = v(path[i - 1].x + ((path[i].x - path[i - 1].x) * k) / 50, path[i - 1].y + ((path[i].y - path[i - 1].y) * k) / 50);
      assert.ok(!wide.wet(p), `${JSON.stringify(p)} is in the river`);
    }
  };
  for (const end of [v(865, 350), v(980, 350), v(990, 650)]) {
    const { c } = pull(v(700, 130), v(700, 300), end);
    dry([c.start.at, ...c.path]);
    assert.ok(c.path.at(-1)!.x < 850);
  }
  const along = pull(v(700, 130), v(860, 200), v(860, 600)).c.path;
  assert.ok(along.at(-1)!.y > 590, "slides along the bank with the hand");
  const home = pull(v(700, 130), v(980, 300), v(720, 300)).c.path;
  near(home.at(-1)!, v(720, 300));
  const { a, c } = pull(v(700, 130), v(360, 300), v(360, 500));
  dry([a.start.at, ...a.path]);
  dry([c.start.at, ...c.path]);
});

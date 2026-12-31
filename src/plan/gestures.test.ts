import assert from "node:assert/strict";
import test from "node:test";
import { thermopylae } from "../battles/thermopylae.ts";
import { led } from "../shared/led.ts";
import type { Kind, Order, Scenario, Side, Vec } from "../shared/types.ts";
import { parting } from "./geometry.ts";
import { byUnit, givesGround, Hand, type Sheet } from "./gestures.ts";

const UP = Math.PI / 2;
const order = (unit: string, x: number, y: number, facing = UP): Order => ({ unit, start: { at: { x, y }, facing, width: 40 }, path: [] });
const unit = (id: string, side: Side, kind: Kind = "heavy") => ({ id, side, name: id, kind, people: "gaul", men: 400 });
const scenario: Scenario = {
  id: "t", title: "", date: "", scale: 1,
  ground: { width: 1000, height: 700, areas: [] },
  units: [unit("a", 0), unit("b", 0), unit("c", 0), unit("foe", 1)],
  armies: [
    { name: "", general: "", story: "", strength: 1000, zone: { min: { x: 0, y: 0 }, max: { x: 1000, y: 300 } }, plan: [order("a", 200, 200), order("b", 300, 200), order("c", 700, 100)] },
    { name: "", general: "", story: "", strength: 1000, zone: { min: { x: 0, y: 400 }, max: { x: 1000, y: 700 } }, plan: [order("foe", 200, 500, -UP)] },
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
/** Picks these and lays out their front with the other button. */
const front = (sheet: Sheet, picked: string[], ...way: Vec[]) => hand.drag({ ...sheet, picked }, { on: "front" }, way);
const tip = ({ orders }: Sheet, id: string, by = hand) => by.tip(by.pieces(orders).find((p) => p.units.includes(id))!);
const near = (p: Vec, q: Vec, far = 6) => assert.ok(Math.hypot(p.x - q.x, p.y - q.y) <= far, `${JSON.stringify(p)} is not near ${JSON.stringify(q)}`);

test("a click with the other button on our ground sets a unit down there and does nothing else", () => {
  const { orders } = front(fresh, ["c"], v(600, 150));
  near(orders.c.start.at, v(600, 150), 0.01);
  assert.deepEqual(orders.c.path, []);
  assert.deepEqual([orders.a, orders.b], [fresh.orders.a, fresh.orders.b]);
});

test("the same click beyond our ground sends them there, and on an enemy it attacks him", () => {
  const [{ c }, { a }] = [front(fresh, ["c"], v(700, 500)).orders, front(fresh, ["a"], v(200, 500)).orders];
  near(c.start.at, v(700, 100), 0);
  near(c.path.at(-1)!, v(700, 500), 0.01);
  assert.deepEqual([c.target, a.target], [undefined, "foe"]);
  assert.equal(front(fresh, ["c"], v(705, 102)).orders.c, fresh.orders.c, "on themselves it changes nothing");
});

test("a drag from anywhere on a unit draws its march, on our ground too, and a tremble changes nothing", () => {
  for (const [x, y] of [[0, 0], [-18, 4], [18, -4]]) {
    const { c } = drag(fresh, v(700 + x, 100 + y), v(700 + x, 180 + y), v(700 + x, 250 + y)).orders;
    near(c.start.at, v(700, 100), 0);
    near(c.path.at(-1)!, v(700, 250));
    assert.deepEqual(c.end, { facing: c.start.facing, width: c.start.width }, "on a straight march they keep their front");
  }
  const sent = drag(fresh, v(700, 100), v(700, 250));
  assert.equal(drag(sent, v(700, 100), v(706, 103)).orders.c, sent.orders.c);
  assert.deepEqual(drag(sent, v(700, 100), v(700, 200), v(700, 100)).orders.c.path, [], "there and back they stay");
});

test("a unit dragged onto the enemy stays home and attacks him", () => {
  const { orders } = drag(fresh, v(200, 200), v(200, 280), v(200, 400), v(200, 500));
  near(orders.a.start.at, v(200, 200), 0);
  near(orders.a.path.at(-1)!, v(200, 500));
  assert.equal(orders.a.target, "foe");
});

test("pulling the short arrow draws a march, and pulling it home strikes it out", () => {
  const own = tip(fresh, "c");
  const sent = drag(fresh, own, v(700, 250), v(900, 250));
  near(sent.orders.c.path.at(-1)!, v(900, 250));
  assert.ok(sent.orders.c.path.length >= 2, "keeps the bend");
  const home = drag(sent, v(900, 250), v(700, 250), v(700, 105));
  assert.deepEqual(home.orders.c.path, []);
});

test("going back over the line rubs it out", () => {
  const { orders } = drag(fresh, tip(fresh, "c"), v(700, 450), v(700, 300));
  assert.equal(orders.c.path.length, 1);
  near(orders.c.path[0], v(700, 300));
});

test("a hand that goes back a little beside a bent line rubs it out too", () => {
  const sent = drag(fresh, tip(fresh, "c"), v(700, 300), v(850, 450), v(850, 650));
  const { orders } = drag(sent, v(850, 650), v(830, 470), v(700, 320), v(500, 330));
  assert.ok(orders.c.path.every((p) => p.x <= 712), JSON.stringify(orders.c.path));
  near(orders.c.path.at(-1)!, v(500, 330));
});

test("a bent arrow pulled back from its end to somebody else goes there without the old way round", () => {
  const sent = drag(fresh, tip(fresh, "c"), v(700, 350), v(800, 420), v(870, 500));
  const { orders } = drag(sent, v(870, 500), v(680, 400));
  assert.ok(orders.c.path.every((p) => p.x <= 730), JSON.stringify(orders.c.path));
  near(orders.c.path.at(-1)!, v(680, 400));
});

test("an arrow pulled by its middle bends there and still ends where it did", () => {
  const sent = drag(fresh, tip(fresh, "c"), v(700, 600));
  const bent = drag(sent, v(700, 350), v(850, 340), v(850, 350));
  assert.equal(bent.orders.c.path.length, 2);
  near(bent.orders.c.path[0], v(850, 350));
  near(bent.orders.c.path[1], v(700, 600));
  const again = drag(bent, v(845, 360), v(500, 350));
  assert.equal(again.orders.c.path.length, 2, "the corner goes with the hand");
});

test("a unit that gives ground keeps its way back when it is placed elsewhere", () => {
  const giving = drag(fresh, tip(fresh, "a"), v(200, 100));
  const moved = front(giving, ["a"], v(400, 250));
  near(moved.orders.a.path[0], v(400, 150));
});

test("bringing arrows to an enemy is no attack", () => {
  const camels = { ...scenario, units: scenario.units.map((u) => (u.id === "a" ? { ...u, kind: "camels" as const } : u)) };
  const one = new Hand(camels, 1);
  const grip = one.feel(fresh, v(200, 200));
  const { orders } = one.drag(one.press(fresh, grip), grip, [v(200, 200), v(200, 500)]);
  assert.equal(orders.a.target, undefined);
  assert.equal(orders.a.path.length, 1);
});

test("a front laid out on our ground runs along the stroke, faces left of it and is as wide", () => {
  const { c } = front(fresh, ["c"], v(500, 200), v(580, 201)).orders;
  near(c.start.at, v(540, 200 - hand.block(c).depth / 2), 0.6);
  assert.ok(Math.abs(c.start.width - 80) < 0.1);
  assert.equal(c.start.facing, UP);
  const down = front(fresh, ["c"], v(500, 200), v(500, 120)).orders.c.start;
  assert.ok(Math.abs(down.facing) < 1e-6, "drawn downwards they face right");
  const back = front(fresh, ["c"], v(580, 200), v(500, 200)).orders.c.start;
  assert.ok(Math.abs(Math.abs(back.facing + UP) % (2 * Math.PI)) < 1e-6, "drawn from right to left they face down");
});

test("an army that looks down the page faces down when its front is drawn from left to right", () => {
  const { armies: [ours, theirs] } = scenario, turned = (a: typeof ours) => ({ ...a, plan: a.plan.map((o) => ({ ...o, start: { ...o.start, facing: -o.start.facing } })) });
  const over = new Hand({ ...scenario, armies: [turned(ours), turned(theirs)] }, 1);
  const { a, b } = over.drag({ orders: byUnit(turned(ours).plan), picked: ["a", "b"] }, { on: "front" }, [v(300, 200), v(500, 200)]).orders;
  assert.equal(a.start.facing, -UP);
  assert.ok(a.start.at.x < b.start.at.x && a.start.at.y > 200);
  near(v(a.start.at.x - a.start.width / 2, 0), v(300, 0), 0.5);
});

test("a front laid out beyond our ground is formed at the end of a march", () => {
  const { c } = front(fresh, ["c"], v(600, 500), v(600, 420)).orders;
  near(c.start.at, v(700, 100), 0);
  assert.ok(Math.abs(c.end!.facing) < 1e-6 && Math.abs(c.end!.width - 80) < 0.01);
  near(c.path.at(-1)!, v(600, 460), 12);
  const led = front(drag(fresh, tip(fresh, "c"), v(700, 250), v(900, 250), v(900, 500)), ["c"], v(870, 510), v(930, 510)).orders.c;
  assert.ok(led.path.length > 2, "by the way that was drawn there");
  near(led.path.at(-1)!, v(900, 510), 12);
  const bent = drag({ orders: { ...fresh.orders, c }, picked: ["c"] }, v(650, 278), v(800, 300)).orders.c;
  assert.ok(bent.path.length > 1 && bent.end, "a bend on the way leaves the front");
  assert.equal(front(fresh, ["a"], v(180, 500), v(220, 500)).orders.a.target, "foe");
});

test("a box picks units, and what is done to one is done to all", () => {
  const boxed = drag(fresh, v(120, 100), v(380, 290));
  assert.deepEqual(boxed.picked, ["a", "b"]);
  const moved = front(fresh, boxed.picked, v(300, 150));
  near(moved.orders.b.start.at, v(350, 150), 0.01);
  const sent = drag(boxed, tip(boxed, "a"), v(200, 500));
  near(sent.orders.b.path.at(-1)!, v(200, 500));
  assert.equal(sent.orders.a.target, "foe");
  assert.equal(sent.orders.b.target, "foe");
});

test("units never stand on each other or outside our ground", () => {
  const { orders } = front(fresh, ["c"], v(325, 204));
  assert.ok(Math.abs(orders.c.start.at.x - 300) >= 40 || Math.abs(orders.c.start.at.y - 200) >= 12, JSON.stringify(orders.c.start));
  near(front(fresh, ["c"], v(700, 310)).orders.c.start.at, v(700, 300), 0.01);
});

test("only an arrow that starts backwards gives ground", () => {
  const c = fresh.orders.c;
  assert.equal(givesGround(c.start, [v(700, 40)]), true);
  assert.equal(givesGround(c.start, [v(800, 100)]), false);
  assert.equal(givesGround(c.start, []), false);
  assert.equal(givesGround(c.start, [v(700, 40), v(700, 900)]), false, "a step back on the way ahead is a march");
});

test("an arrow drawn into or across a river stays on its own bank", () => {
  const river = [v(850, 0), v(900, 0), v(880, 350), v(900, 700), v(850, 700), v(830, 350)];
  const wide = new Hand({ ...scenario, ground: { ...scenario.ground, areas: [{ kind: "river", outline: river }] } }, 1);
  const sheet: Sheet = { orders: fresh.orders, picked: ["a", "c"] };
  const pull = (...way: Vec[]) => wide.drag(sheet, { on: "arrow", unit: "c", kept: [fresh.orders.c.start.at] }, way).orders;
  const dry = (path: Vec[]) => {
    for (let i = 1; i < path.length; i++) for (let k = 0; k <= 50; k++) {
      const p = v(path[i - 1].x + ((path[i].x - path[i - 1].x) * k) / 50, path[i - 1].y + ((path[i].y - path[i - 1].y) * k) / 50);
      assert.ok(!wide.isBarred(p), `${JSON.stringify(p)} is in the river`);
    }
  };
  for (const end of [v(865, 350), v(980, 350), v(990, 650)]) {
    const { c } = pull(v(700, 130), v(700, 300), end);
    dry([c.start.at, ...c.path]);
    assert.ok(c.path.at(-1)!.x < 850);
  }
  const along = pull(v(700, 130), v(860, 200), v(860, 600)).c.path;
  assert.ok(along.at(-1)!.y > 580, "slides along the bank with the hand");
  const home = pull(v(700, 130), v(980, 300), v(720, 300)).c.path;
  near(home.at(-1)!, v(720, 300));
  const { a, c } = pull(v(700, 130), v(360, 300), v(360, 500));
  dry([a.start.at, ...a.path]);
  dry([c.start.at, ...c.path]);
});

/** A line of five with gaps and a bowed middle, a second line behind it, and an enemy line of three. */
const rank = [0, 1, 2, 3, 4];
const drawnUp: Scenario = {
  ...scenario,
  units: [...rank.map((i) => ({ ...unit(`front-${i}`, 0), group: "line" })), ...rank.map((i) => ({ ...unit(`rear-${i}`, 0), group: "line" })), unit("rider", 0, "cavalry"),
    ...[0, 1, 2].map((i) => ({ ...unit(`foe-${i}`, 1), group: "foes" }))],
  armies: [
    { ...scenario.armies[0], plan: [...rank.map((i) => order(`front-${i}`, 400 + i * 50, 200 + 10 * (2 - Math.abs(i - 2)))), ...rank.map((i) => order(`rear-${i}`, 400 + i * 50, 170)), order("rider", 100, 100)] },
    { ...scenario.armies[1], plan: [0, 1, 2].map((i) => order(`foe-${i}`, 450 + i * 50, 600, -UP)) },
  ],
};
const general = new Hand(drawnUp, 1);
const start: Sheet = { orders: byUnit(drawnUp.armies[0].plan), picked: [] };
const line = [...rank.map((i) => `front-${i}`), ...rank.map((i) => `rear-${i}`)];
const pull = (sheet: Sheet, ...way: Vec[]) => {
  const grip = general.feel(sheet, way[0]);
  return general.drag(general.press(sheet, grip), grip, way);
};
/** The whole line, laid out with the other button. */
const lay = (sheet: Sheet, ...way: Vec[]) => general.drag({ ...sheet, picked: line }, { on: "front" }, way);
const offsets = ({ orders }: Sheet, ids = line) => ids.map((id) => [orders[id].start.at.x - orders[ids[0]].start.at.x, orders[id].start.at.y - orders[ids[0]].start.at.y].map(Math.round));

test("one click moves a whole line with its gaps, its bow and its second line", () => {
  const moved = lay(start, v(600, 170));
  assert.deepEqual(offsets(moved), offsets(start));
  near(moved.orders["front-2"].start.at, v(600, 197), 8);
  assert.equal(moved.orders.rider, start.orders.rider);
});

test("a second click takes out one unit, which then acts alone while the rest stay a line", () => {
  const all = general.click(start, "front-0");
  assert.deepEqual(all.picked, line);
  const one = general.click(all, "front-0");
  assert.deepEqual(one.picked, ["front-0"]);
  assert.deepEqual(general.click(one, "front-0").picked, line);
  const sent = general.drag(one, { on: "front" }, [v(300, 200)]);
  near(sent.orders["front-0"].start.at, v(300, 200), 8);
  near(sent.orders["front-1"].start.at, start.orders["front-1"].start.at, 0);
  assert.deepEqual(general.together(sent.orders, "front-0"), ["front-0"]);
  assert.equal(general.together(sent.orders, "front-1").length, 9);
});

test("a line sent round a bend wheels, and arrives as the same line facing the new way", () => {
  const sent = pull(start, tip(start, "front-2", general), v(500, 450), v(850, 450));
  const end = (id: string) => sent.orders[id].path.at(-1)!;
  assert.ok(end("front-0").y - end("front-4").y > 190, "the left end is now the upper end");
  assert.ok(Math.abs(end("front-0").x - end("front-4").x) < 12);
  assert.ok(end("front-1").x > end("rear-1").x + 25, "the second line is still behind");
  assert.ok(line.every((id) => !givesGround(sent.orders[id].start, sent.orders[id].path)));
});

test("a line pulled backwards gives ground side by side, without wheeling", () => {
  const { orders } = pull(start, tip(start, "front-2", general), v(500, 80));
  for (const id of line) {
    assert.ok(givesGround(orders[id].start, orders[id].path), id);
    assert.ok(Math.abs(orders[id].path.at(-1)!.x - orders[id].start.at.x) < 1);
  }
});

test("a line drawn onto an enemy line attacks along all of it", () => {
  const { orders } = pull(start, tip(start, "front-2", general), v(500, 600));
  assert.deepEqual(["front-0", "front-2", "front-4"].map((id) => orders[id].target), ["foe-0", "foe-1", "foe-2"]);
});

test("a line laid out again and again keeps its order, its bow and its lines, and comes back as it was", () => {
  const narrow = lay(start, v(400, 250), v(400 + 170, 250));
  const wide = lay(narrow, v(380, 226), v(620, 226));
  offsets(wide).forEach(([x, y], i) => near(v(x, y), v(...offsets(start)[i] as [number, number]), 1.5));
  const turned = lay(start, v(500, 280), v(500, 40)).orders;
  assert.ok(turned["front-0"].start.at.y > turned["front-4"].start.at.y + 190 && turned["front-1"].start.at.x > turned["rear-1"].start.at.x + 20);
});

test("lines picked together come up beside each other in their order, and gaps close when there is no room", () => {
  const all = { ...fresh, picked: ["a", "b", "c"] };
  const { a, b, c } = hand.drag(all, { on: "front" }, [v(300, 200), v(600, 200)]).orders;
  assert.ok(a.start.at.x < b.start.at.x && b.start.at.x < c.start.at.x);
  assert.equal(new Set([a, b, c].map((o) => Math.round(o.start.at.y))).size, 1);
  near(v(a.start.at.x - a.start.width / 2, 0), v(300, 0), 0.5);
  near(v(c.start.at.x + c.start.width / 2, 0), v(600, 0), 0.5);
  const tight = hand.drag(all, { on: "front" }, [v(300, 200), v(400, 200)]).orders;
  assert.ok(Object.values(tight).every((o) => o.start.at.x > 299 && o.start.at.x < 420), JSON.stringify(tight));
});

test("a line laid out narrow keeps its order and its second line clear of the first", () => {
  const { orders } = lay(start, v(420, 220), v(570, 220));
  const clear = (a: string, b: string) => orders[a].start.at.y - orders[b].start.at.y - general.block(orders[a]).depth / 2 - general.block(orders[b]).depth / 2;
  assert.ok(orders["front-0"].start.width < 30);
  for (const i of rank) assert.ok(clear(`front-${i}`, `rear-${i}`) > 0, `front-${i}`);
  const xs = rank.map((i) => orders[`front-${i}`].start.at.x);
  assert.deepEqual(xs, [...xs].sort((a, b) => a - b));
});

test("two lines side by side behind a third stay level when all are laid out together", () => {
  const wide = (o: Order, width: number): Order => ({ ...o, start: { ...o.start, width } });
  const lines: Sheet = { orders: byUnit([wide(order("a", 250, 200), 160), wide(order("b", 210, 150), 70), wide(order("c", 290, 150), 70)]), picked: [] };
  const { a, b, c } = front(lines, ["a", "b", "c"], v(500, 200), v(620, 200)).orders;
  near(v(0, b.start.at.y), v(0, c.start.at.y), 0.1);
  assert.ok(b.start.at.y < a.start.at.y && b.start.at.x < c.start.at.x);
});

test("a small unit can be grabbed from 14 pixels off, or 22 by touch, and the nearest one wins", () => {
  const far = new Hand(scenario, 10);
  const grab = (p: Vec) => far.feel(fresh, p);
  assert.deepEqual(grab(v(700 + 135, 100)), { on: "body", unit: "c" });
  assert.deepEqual(grab(v(700 + 210, 100)), { on: "ground" });
  far.touch = true;
  assert.deepEqual(grab(v(700 + 210, 100)), { on: "body", unit: "c" });
  assert.deepEqual([grab(v(245, 200)), grab(v(255, 200))].map((g) => "unit" in g && g.unit), ["a", "b"]);
});

test("an arrow pulled straight through a wall goes by its gate, and stops where there is no way", () => {
  const wall = (from: number, to: number) => ({ kind: "river" as const, outline: [v(800, from), v(802, from), v(802, to), v(800, to)] });
  const gated = new Hand({ ...scenario, ground: { ...scenario.ground, areas: [wall(0, 200), wall(210, 700)] } }, 1);
  const closed = new Hand({ ...scenario, ground: { ...scenario.ground, areas: [wall(-10, 1000)] } }, 1);
  const pull = (hand: Hand, ...way: Vec[]) => hand.drag({ ...fresh, picked: ["c"] }, { on: "arrow", unit: "c", kept: [v(700, 100)] }, way).orders.c.path;
  const round = pull(gated, v(700, 120), v(900, 120));
  near(round.at(-1)!, v(900, 120));
  const at = round.findIndex((p) => p.x > 801), [from, to] = [round[at - 1], round[at]];
  near(v(801, from.y + ((to.y - from.y) * (801 - from.x)) / (to.x - from.x)), v(801, 205), 6);
  near(pull(gated, v(700, 120), v(760, 205), v(900, 205)).at(-1)!, v(900, 205));
  assert.ok(pull(closed, v(700, 120), v(900, 120)).at(-1)!.x < 800);
});

test("an arrow counts as walked only up to whoever meets them first, unless they were sent against him", () => {
  const sent = drag(fresh, tip(fresh, "c"), v(700, 600));
  const piece = hand.pieces(sent.orders).find(({ units }) => units.includes("c"))!;
  const move = { unit: 2, id: "c", side: 0 as const, until: 9, arrives: 9, track: [v(700, 100), v(700, 300)], foe: { id: "foe", shunned: false } };
  assert.equal(hand.walked(piece, sent.orders.c, move), 200);
  assert.equal(hand.walked(piece, { ...sent.orders.c, target: "foe" }, move), undefined);
  assert.equal(hand.walked(piece, sent.orders.c, { ...move, foe: undefined }), undefined);
});

test("a unit placed beyond the start of its march still marches forward", () => {
  const sent = drag(fresh, tip(fresh, "a"), v(200, 240), v(320, 270), v(320, 600));
  const { a } = front(sent, ["a"], v(320, 290)).orders;
  assert.ok(!givesGround(a.start, a.path));
  near(a.path.at(-1)!, v(320, 600));
  const near1 = drag(fresh, tip(fresh, "a"), v(200, 250));
  const past = front(near1, ["a"], v(400, 290)).orders.a;
  assert.ok(!givesGround(past.start, past.path), "a march left wholly behind goes along");
});

test("whatever a hand does, nobody ends outside our ground or on a friend", () => {
  let seed = 5;
  const chance = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  for (let round = 0; round < 40; round++) {
    let sheet = start;
    for (let k = 0; k < 6; k++) {
      const spots = Object.values(sheet.orders).map((o) => o.start.at);
      const way = [spots[Math.floor(chance() * spots.length)]];
      for (let i = 0; i < 12; i++) way.push(v(way[i].x + (chance() - 0.5) * 120, way[i].y + (chance() - 0.5) * 120));
      const grip = k % 2 ? general.feel(sheet, way[0]) : { on: "front" } as const;
      sheet = general.drag(k % 2 ? general.press(sheet, grip) : general.reach({ ...sheet, picked: chance() < 0.3 ? sheet.picked : [] }, way[0]), grip, k % 4 ? way : way.slice(0, 1 + Math.floor(chance() * 12)));
      const all = Object.values(sheet.orders);
      const { min, max } = drawnUp.armies[0].zone;
      for (const [i, one] of all.entries()) {
        const { x, y } = one.start.at;
        assert.ok(x >= min.x - 0.1 && x <= max.x + 0.1 && y >= min.y - 0.1 && y <= max.y + 0.1, `${one.unit} at ${x}, ${y}`);
        for (const other of all.slice(0, i)) {
          const off = parting(general.block(one), general.block(other));
          assert.ok(!off || Math.hypot(off.x, off.y) < 1.6, `${one.unit} stands on ${other.unit}`);
        }
      }
    }
  }
});

test("a line goes by its own name, and a unit taken out of it by his", () => {
  const named = new Hand({ ...drawnUp, groups: { line: { name: "The line" } } }, 1);
  assert.equal(named.called(line), "The line");
  assert.equal(named.called(["front-0"]), "front-0");
  const alone = new Hand({ ...drawnUp, units: drawnUp.units.map((u) => (u.id === "front-0" ? { ...u, group: "guard" } : u)), groups: { guard: { name: "The guard" } } }, 1);
  assert.equal(alone.called(["front-0"]), "The guard");
});

test("engines are placed but never sent, alone or among others", () => {
  const one = new Hand({ ...scenario, units: scenario.units.map((u) => (u.id === "a" ? { ...u, kind: "engines" as const } : u)) }, 1);
  const pullOne = (sheet: Sheet, ...way: Vec[]) => {
    const grip = one.feel(sheet, way[0]);
    return one.drag(one.press(sheet, grip), grip, way);
  };
  assert.equal(pullOne(fresh, v(200, 200), v(200, 500)).orders.a, fresh.orders.a);
  const put = (...way: Vec[]) => one.drag({ ...fresh, picked: ["a"] }, { on: "front" }, way).orders.a;
  assert.equal(put(v(180, 500), v(220, 500)), fresh.orders.a);
  near(put(v(400, 250)).start.at, v(400, 250), 1);
  assert.notEqual(one.feel(fresh, tip(fresh, "a", one)).on, "arrow");
  const both = { ...fresh, picked: ["a", "b"] };
  const { a, b } = pullOne(both, v(300, 200), v(300, 500)).orders;
  assert.deepEqual([a.path, b.path.length], [[], 1]);
});

test("a group with ground of its own stays on it, and is sent to the ground of its army by an arrow", () => {
  const own = { min: v(0, 600), max: v(1000, 700) };
  const apart = { ...drawnUp, groups: { line: { name: "The line", zone: own } }, armies: drawnUp.armies.map((a, side) => (side ? { ...a, plan: [] } : { ...a, plan: a.plan.map((o) => (line.includes(o.unit) ? { ...o, start: { ...o.start, at: v(o.start.at.x, o.start.at.y + 450) } } : o)) })) as Scenario["armies"] };
  const general = new Hand(apart, 1), begin = { orders: byUnit(apart.armies[0].plan), picked: [] as string[] };
  const pull = (unit: string, by: Vec) => {
    const frame = general.pieces(begin.orders).find(({ units }) => units.includes(unit))!.frame.at;
    return general.drag(general.press(begin, { on: "body", unit }), { on: "front" }, [v(frame.x + by.x, frame.y + by.y)]).orders[unit];
  };
  const { at } = begin.orders[line[0]].start;
  const moved = pull(line[0], v(60, 25));
  assert.ok(moved.start.at.x > at.x + 50 && !moved.path.length);
  const sent = pull(line[0], v(0, -450));
  assert.ok(sent.path.length > 0 && sent.start.at.y >= own.min.y);
});

test("men who turn round to attack somebody behind them give no ground", () => {
  const behind = new Hand({ ...scenario, armies: [scenario.armies[0], { ...scenario.armies[1], plan: [order("foe", 200, 40, -UP)] }] }, 1);
  const { orders } = behind.drag({ ...fresh, picked: ["a"] }, { on: "arrow", unit: "a", kept: [v(200, 200)] }, [v(200, 190), v(200, 40)]);
  assert.equal(orders.a.target, "foe");
  assert.ok(!behind.givesGround(behind.pieces(orders).find(({ units }) => units.includes("a"))!));
});

test("where arrows end together, the hand takes that of whoever is picked", () => {
  const end = v(500, 600), both = { ...fresh.orders, a: { ...fresh.orders.a, path: [end] }, c: { ...fresh.orders.c, path: [end] } };
  for (const unit of ["a", "c"]) {
    const grip = hand.feel({ orders: both, picked: [unit] }, end);
    assert.ok(grip.on === "arrow" && grip.unit === unit);
  }
});

test("a march bent onto an enemy ends there and attacks him", () => {
  const sent = { orders: { ...fresh.orders, c: { ...fresh.orders.c, path: [v(700, 600)] } }, picked: ["c"] };
  const { c } = drag(sent, v(700, 350), v(200, 500)).orders;
  assert.equal(c.target, "foe");
  near(c.path.at(-1)!, v(200, 500));
});

test("the gap between two units of an enemy line belongs to that line", () => {
  const pair = new Hand({
    ...scenario, units: [...scenario.units.map((u) => (u.id === "foe" ? { ...u, group: "wing" } : u)), { ...unit("foe-2", 1), group: "wing" }],
    armies: [scenario.armies[0], { ...scenario.armies[1], plan: [order("foe", 200, 500, -UP), order("foe-2", 280, 500, -UP)] }],
  }, 1);
  const at = (x: number) => pair.drag({ ...fresh, picked: ["c"] }, { on: "arrow", unit: "c", kept: [v(700, 100)] }, [v(700, 130), v(x, 500)]).orders.c.target;
  assert.ok(at(240));
  assert.equal(at(330), undefined);
});

test("a hollow square laid out again is the same square, turned to its new front, and grows as a whole", () => {
  const sides = [order("a", 300, 170), order("b", 340, 130, 0), order("c", 300, 90, -UP), order("d", 260, 130, Math.PI)];
  const square = new Hand({ ...scenario, units: [...scenario.units, unit("d", 0)], armies: [{ ...scenario.armies[0], plan: sides }, scenario.armies[1]] }, 1);
  const sheet: Sheet = { orders: byUnit(sides), picked: ["a", "b", "c", "d"] };
  const middle = (all: Order["start"][]) => v(all.reduce((x, o) => x + o.at.x / 4, 0), all.reduce((y, o) => y + o.at.y / 4, 0));
  const looksOut = (all: Order["start"][], far: number) => all.forEach((o) => near(o.at, v(middle(all).x + far * Math.cos(o.facing), middle(all).y + far * Math.sin(o.facing)), 1));
  const width = 80 + square.block(sides[1]).depth;
  const down = square.drag(sheet, { on: "front" }, [v(600, 260), v(600, 260 - width)]).orders;
  assert.ok(Math.abs(down.a.start.facing) < 1e-6);
  looksOut(sides.map((o) => down[o.unit].start), 40);
  const wide = square.drag(sheet, { on: "front" }, [v(500, 280), v(500 + width * 1.5, 280)]).orders;
  looksOut(sides.map((o) => wide[o.unit].start), 60);
  const sent = square.drag(sheet, { on: "front" }, [v(500, 600), v(500 + width, 600)]).orders;
  looksOut(sides.map((o) => ({ at: sent[o.unit].path.at(-1)!, ...sent[o.unit].end! })), 40);
  const line = square.drag({ ...sheet, picked: ["a"] }, { on: "front" }, [v(600, 200), v(660, 200)]).orders.a.start;
  assert.ok(Math.abs(line.width - 60) < 0.1, "one side of it alone is a line");
});

test("several lines sent at an enemy line all end on it, each across from its own place", () => {
  const all = [...line, "rider"];
  for (const orders of [general.drag({ ...start, picked: all }, { on: "front" }, [v(500, 600)]).orders, pull({ ...start, picked: all }, v(500, 220), v(500, 420), v(500, 600)).orders]) {
    assert.ok(orders.rider.target === "foe-0" && line.every((id) => orders[id].target));
    near(orders.rider.path.at(-1)!, v(450, 600), 8);
    assert.ok(Math.abs(orders["front-2"].path.at(-1)!.x - 550) < 60);
  }
});

test("a march drawn past the cliffs of Thermopylae never leads through a place beyond the field", () => {
  const persia = led(thermopylae, 1), { width, height } = persia.ground, by = new Hand(persia, 1), orders = byUnit(persia.armies[0].plan);
  for (const { units, frame } of by.pieces(orders)) for (const [x, y] of [[-1, 0], [1, 0], [0, -1], [-0.7, -0.7], [0.7, -0.7], [-0.7, 0.7]]) {
    const way = Array.from({ length: 31 }, (_, k) => v(frame.at.x + (x * 400 * k) / 30 - y * 16 * Math.sin((k / 30) * Math.PI), frame.at.y + (y * 400 * k) / 30 + x * 16 * Math.sin((k / 30) * Math.PI)));
    const sent = by.drag({ orders, picked: units }, { on: "body", unit: units[0] }, way).orders;
    for (const id of units) for (const p of sent[id].path) assert.ok(p.x >= 0 && p.y >= 0 && p.x <= width && p.y <= height, `${id} by ${p.x}, ${p.y}`);
  }
});

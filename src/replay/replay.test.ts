import assert from "node:assert/strict";
import { test } from "node:test";
import { cannae } from "../battles/cannae.ts";
import { simulate } from "../rules/simulate.ts";
import type { Order, Plan } from "../shared/types.ts";
import { type Attempt, parting, stem } from "./attempts.ts";
import { differences } from "./difference.ts";
import { newOrders, standing, under } from "./standing.ts";

const plan = cannae.armies[0].plan;
const fight = ({ plan, turns }: Attempt) => simulate(cannae, [plan, cannae.armies[1].plan], turns);
const first: Attempt = { plan, turns: [], seen: true };
const recording = fight(first);
const frame = 100;
const time = frame * recording.step;
const horse = plan.find((o) => o.unit.startsWith("hasdrubal"))!.unit;
const change = (plan: Plan, unit: string, to: (o: Order) => Partial<Order>): Plan => plan.map((o) => (o.unit === unit ? { ...o, ...to(o) } : o));

test("a moment taken up without drawing anything gives no new orders", () => {
  const now = standing(cannae, first, recording, time).armies[0].plan;
  assert.deepEqual(newOrders(now, structuredClone(now)), []);
});

test("units on the march that are told to do what they were doing go on with it", () => {
  const orders = standing(cannae, first, recording, time).armies[0].plan;
  const again = fight({ plan, turns: [{ time, orders: orders.filter((o) => o.path.length && recording.frames[frame][cannae.units.findIndex((u) => u.id === o.unit)].doing === "march") }], seen: false });
  assert.deepEqual(differences(again.frames[frame + 20], recording.frames[frame + 20]), []);
});

test("only the unit that was redrawn gets new orders, and it goes there", () => {
  const now = standing(cannae, first, recording, time).armies[0].plan;
  const from = now.find((o) => o.unit === horse)!.start.at;
  const [order, ...more] = newOrders(now, change(now, horse, () => ({ path: [{ x: from.x, y: 60 }] })));
  assert.equal(order.unit, horse);
  assert.deepEqual(more, []);
  const next = fight({ plan, turns: [{ time, orders: [order] }], seen: false });
  const i = cannae.units.findIndex((u) => u.id === horse);
  assert.ok(next.frames[frame + 40][i].at.y < from.y - 30);
  assert.deepEqual(differences(next.frames[frame], recording.frames[frame]), []);
  assert.ok(differences(next.frames[frame + 40], recording.frames[frame + 40]).some((d) => d.unit === i));
});

test("a front drawn elsewhere becomes a march there, and one turned in its place none", () => {
  const now = standing(cannae, first, recording, time).armies[0].plan;
  const turned = newOrders(now, change(now, horse, (o) => ({ start: { ...o.start, facing: 1 }, path: [] })));
  assert.deepEqual([turned[0].path, turned[0].end?.facing], [[], 1]);
  const shifted = newOrders(now, change(now, horse, (o) => ({ start: { ...o.start, at: { x: o.start.at.x, y: o.start.at.y + 30 }, facing: 1 }, path: [] })));
  assert.deepEqual([shifted[0].path.length, shifted[0].end?.facing], [1, 1]);
});

test("a moment that has new orders already shows them, and they can be drawn again", () => {
  const before = standing(cannae, first, recording, time).armies[0].plan;
  const orders = newOrders(before, change(before, horse, (o) => ({ path: [{ x: o.start.at.x, y: 60 }] })));
  const second: Attempt = { plan, turns: [{ time, orders }], seen: true };
  const now = standing(cannae, second, fight(second), time).armies[0].plan;
  assert.deepEqual(now, before);
  assert.deepEqual(newOrders(now, under(now, { orders })), orders);
});

test("attempts part where their orders first differ, and grow from the one they stayed with longest", () => {
  const order = (y: number) => [{ ...plan[0], path: [{ x: 500, y }] }];
  const other: Attempt = { plan: change(plan, horse, () => ({ path: [] })), turns: [], seen: true };
  const early: Attempt = { plan, turns: [{ time: 20, orders: order(1) }], seen: true };
  const late: Attempt = { plan, turns: [{ time: 20, orders: order(1) }, { time: 60, orders: order(2) }], seen: true };
  assert.equal(parting(first, structuredClone(first)), null);
  assert.deepEqual(parting(first, other), { time: 0, units: [horse] });
  assert.equal(parting(early, late)!.time, 60);
  assert.equal(parting(late, first)!.time, 20);
  assert.deepEqual([stem([first, other, early, late], 3)!.from, stem([first, other, early], 2)!.from, stem([first], 0)], [2, 0, null]);
});

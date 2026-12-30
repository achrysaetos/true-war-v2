import assert from "node:assert/strict";
import { test } from "node:test";
import { corners, layout, widths } from "../shared/formation.ts";
import { simulate } from "../rules/simulate.ts";
import type { Plan, Side } from "../shared/types.ts";
import { cannae } from "./cannae.ts";
import { hannibal, trials } from "./cannae.plans.ts";
import { redraw } from "./trials.ts";

const unit = (id: string) => cannae.units.find((u) => u.id === id)!;

function fits(plan: Plan, side: Side) {
  const { min, max } = cannae.armies[side].zone;
  const bodies = plan.map(({ unit: id, start }) => {
    const limit = widths(unit(id));
    assert.ok(start.width >= limit.min && start.width <= limit.max, `${id} is ${start.width} m wide, allowed ${limit.min} to ${limit.max}`);
    const body = corners(start, layout(unit(id), start.width).depth);
    for (const p of body) assert.ok(p.x >= min.x && p.x <= max.x && p.y >= min.y && p.y <= max.y, `${id} stands outside its zone`);
    const [xs, ys] = [body.map((p) => p.x), body.map((p) => p.y)];
    return { id, left: Math.min(...xs), right: Math.max(...xs), low: Math.min(...ys), high: Math.max(...ys) };
  });
  // Every trial faces along the map's axes, so boxes are exact.
  for (const a of bodies)
    for (const b of bodies)
      if (a.id < b.id)
        assert.ok(a.right <= b.left + 0.1 || b.right <= a.left + 0.1 || a.high <= b.low + 0.1 || b.high <= a.low + 0.1, `${a.id} and ${b.id} stand on each other`);
}

test("every unit has one order", () => {
  for (const side of [0, 1] as const)
    assert.deepEqual(cannae.armies[side].plan.map((o) => o.unit).sort(), cannae.units.filter((u) => u.side === side).map((u) => u.id).sort());
});
test("Rome can stand where it starts", () => fits(cannae.armies[1].plan, 1));
for (const { name, plan } of trials) test(`the player can draw: ${name}`, () => fits(plan, 0));
// The good plans wait for the rules that version 1's formations need.
const todo = "balance on version 1's armies";
for (const { name, wins, plan } of trials.filter((t) => t.wins !== null))
  test(`${name}: ${wins ? "wins" : "loses"}`, wins ? { todo } : {}, () => {
    const { outcome } = simulate(cannae, [plan, cannae.armies[1].plan]);
    assert.equal(outcome.winner, wins ? 0 : 1, outcome.why);
  });

test("a player who copies Hannibal's trap by hand wins too", { todo }, () => {
  for (const off of [1, 5])
    for (let seed = 1; seed <= 10; seed++)
      assert.equal(simulate(cannae, [redraw(hannibal, seed, off), cannae.armies[1].plan]).outcome.winner, 0, `copy ${seed}, up to ${off} m off`);
});

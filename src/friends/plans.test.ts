import assert from "node:assert/strict";
import { test } from "node:test";
import { battles } from "../battles/all.ts";
import { byUnit, Hand, type Sheet } from "../plan/gestures.ts";
import type { Plan, Scenario, Vec } from "../shared/types.ts";
import { Reader, Writer } from "./bits.ts";
import { passPlan, plain } from "./plans.ts";

/** A plan as a player draws one: lines taken hold of, placed, turned and sent, the way the planning screen does it. */
function drawn(scenario: Scenario, seed: number, strokes: number): Plan {
  let s = seed * 7919 + 17;
  const next = () => (s = (s * 1103515245 + 12345) % 2147483648) / 2147483648;
  const { width, height } = scenario.ground;
  const hand = new Hand(scenario, width / 1200);
  let sheet: Sheet = { orders: byUnit(scenario.armies[0].plan), picked: [] };
  const walk = (from: Vec, far: number): Vec[] => {
    const [bends, turn] = [1 + Math.floor(next() * 3), next() * 6.28];
    return Array.from({ length: 30 * bends }, (_, i) => ({ x: from.x + Math.cos(turn + Math.floor(i / 30)) * i * far, y: from.y + Math.sin(turn + Math.floor(i / 30)) * i * far }));
  };
  for (let i = 0; i < strokes; i++) {
    const units = Object.keys(sheet.orders);
    const unit = units[Math.floor(next() * units.length)];
    sheet = hand.press({ ...sheet, picked: [] }, { on: "body", unit });
    if (next() < 0.25) sheet = hand.click(sheet, unit);
    const piece = hand.pieces(sheet.orders).find((p) => p.units.includes(unit))!;
    const roll = next();
    if (roll < 0.35) sheet = hand.drag(sheet, { on: "front" }, walk(sheet.orders[unit].start.at, 2).slice(-1));
    else if (roll < 0.5) sheet = hand.drag(sheet, { on: "front" }, walk(roll < 0.42 ? piece.frame.at : piece.path.at(-1) ?? { x: width / 2, y: height / 2 }, 1));
    else sheet = hand.drag(sheet, { on: "arrow", unit, kept: [piece.frame.at] }, [piece.frame.at, ...walk(piece.frame.at, 5)]);
  }
  assert.ok(width && height);
  return Object.values(sheet.orders);
}
const carried = (plan: Plan, scenario: Scenario) => {
  const pen = new Writer();
  passPlan(pen, scenario, 0, plan);
  return pen.text();
};
const bare = (plan: Plan) => plan.map(({ group, ...o }) => o);

for (const battle of battles)
  test(`a plan for ${battle.title} comes out of a link as it was fought`, () => {
    for (let seed = 0; seed < 60; seed++) {
      const rough = drawn(battle, seed, 1 + (seed % 9));
      const plan = plain(rough, battle);
      const text = carried(plan, battle);
      if (process.env.SIZES) console.log(battle.id, 1 + (seed % 9), text.length);
      assert.deepEqual(passPlan(new Reader(text), battle, 0), bare(plan));
      assert.deepEqual(plain(plan, battle), plan);
      plan.forEach((o, i) => {
        for (const [a, b] of [[o.start.at, rough[i].start.at], ...o.path.map((p, n) => [p, rough[i].path[n]])]) assert.ok(Math.hypot(a.x - b.x, a.y - b.y) < 1, `${o.unit} is where he was drawn`);
        assert.equal(!!o.end, !!rough[i].end, `${o.unit} forms the front that was drawn`);
      });
    }
  });

test("the plan a battle starts with takes next to nothing", () => {
  for (const battle of battles) assert.ok(carried(battle.armies[0].plan, battle).length <= 6);
});

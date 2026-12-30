import assert from "node:assert/strict";
import { test } from "node:test";
import { parting } from "../plan/geometry.ts";
import { simulate } from "../rules/simulate.ts";
import { corners, layout, widths } from "../shared/formation.ts";
import type { Order } from "../shared/types.ts";
import { battleOf } from "./general.ts";
import { hostOf, MOST, type Own, readOwn } from "./own.ts";
import { raise } from "./raise.ts";
import { ARMIES, GROUNDS, TROOPS } from "./stock.ts";

const armies = [...ARMIES.keys()], grounds = [...GROUNDS.keys()];

function stands(own: Own) {
  const { scenario } = raise(own);
  assert.equal(new Set(scenario.units.map((u) => u.id)).size, scenario.units.length);
  for (const { zone: { min, max }, plan } of scenario.armies) {
    const bodies = plan.map(({ unit, start }) => {
      const u = scenario.units.find((v) => v.id === unit)!, limit = widths(u), depth = layout(u, start.width).depth;
      assert.ok(start.width >= limit.min - 1e-6 && start.width <= limit.max + 1e-6, `${unit} is ${start.width} m wide`);
      for (const p of corners(start, depth)) assert.ok(p.x >= min.x && p.x <= max.x && p.y >= min.y && p.y <= max.y, `${unit} stands outside its zone`);
      return { ...start, depth, unit };
    });
    for (const a of bodies) for (const b of bodies) if (a.unit < b.unit) assert.ok(!parting(a, b), `${a.unit} and ${b.unit} stand on each other`);
  }
}

test("every army has room for itself on every field", () => {
  for (const ground of grounds) for (const army of armies) stands({ ground, hosts: [hostOf(army), hostOf(army)] });
});

test("the largest army of any one sort of soldier has room", () => {
  for (const ground of grounds) for (const people of TROOPS.keys()) {
    const host = { army: armies[0], bodies: [[people, MOST] as [string, number]] };
    stands({ ground, hosts: [host, host] });
  }
});

test("two armies never wear the same colors", () => {
  const { units } = raise({ ground: grounds[0], hosts: [hostOf(armies[1]), hostOf(armies[1])] }).scenario;
  const [ours, theirs] = [0, 1].map((side) => new Set(units.filter((u) => u.side === side).map((u) => u.people)));
  assert.ok([...ours].every((people) => !theirs.has(people)));
});

test("the enemy is ready for a plain advance, and follows what the player drew for him", () => {
  const own: Own = { ground: grounds[0], hosts: [hostOf("cannae/carthage"), hostOf("cannae/rome")] };
  const battle = battleOf(own), [mine, his] = battle.armies.map((a) => a.plan);
  assert.equal(simulate(battle, [mine, his]).outcome.winner, 1);
  const order: Order = { ...his[0], path: [{ x: 300, y: 600 }] };
  assert.deepEqual(battleOf({ ...own, enemy: [order] }).armies[1].plan[0], order);
});

test("two armies under one general are told apart, and an enemy forgets a target that is no longer there", () => {
  const own: Own = { ground: grounds[0], hosts: [hostOf("cannae/carthage"), hostOf("trebia/carthage")] }, { armies: [us, them] } = raise(own).scenario;
  assert.notEqual(us.name, them.name);
  assert.notEqual(us.general, them.general);
  const order: Order = { ...them.plan[0], path: [{ x: 300, y: 600 }], target: "own-nobody-1" };
  assert.deepEqual(raise({ ...own, enemy: [order] }).stands.ruled, [{ unit: order.unit, start: order.start, path: order.path }]);
});

test("a battle from outside is read whole or not at all", () => {
  const own: Own = { ground: grounds[0], hosts: [hostOf(armies[0]), hostOf(armies[1])] };
  assert.deepEqual(readOwn(JSON.parse(JSON.stringify(own))), own);
  const spoiled: unknown[] = [null, 3, {}, { ...own, ground: "constructor" }, { ...own, hosts: [own.hosts[0]] }, { ...own, enemy: [{ unit: "x" }] },
    { ...own, hosts: [own.hosts[0], { army: armies[1], bodies: [["legionary", MOST + 1]] }] }, { ...own, hosts: [own.hosts[0], { army: armies[1], bodies: [] }] }];
  for (const s of spoiled) assert.equal(readOwn(s), null, JSON.stringify(s));
});

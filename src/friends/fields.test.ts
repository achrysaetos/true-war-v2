import assert from "node:assert/strict";
import { test } from "node:test";
import { battleOf as thought } from "../own/general.ts";
import { hostOf, type Own } from "../own/own.ts";
import { raise } from "../own/raise.ts";
import { ARMIES, GROUNDS } from "../own/stock.ts";
import { type Letter, read, write } from "./letters.ts";
import { battleOf, between, nameOf, TODAY } from "./post.ts";

const grounds = [...GROUNDS.keys()];
const armies = [...ARMIES.keys()];
const pair = (n: number): Own => ({ ground: grounds[n % grounds.length], hosts: [hostOf(armies[n % armies.length]), hostOf(armies[(n * 5 + 2) % armies.length])] });

test("a dare in a battle of one's own arrives as the battle that was fought", () => {
  for (const n of [0, 3]) {
    const own = pair(n);
    // An enemy placed by hand travels with his plan.
    const moved = raise(own).scenario.armies[1].plan[0];
    const drawn = thought({ ...own, enemy: [{ ...moved, start: { ...moved.start, facing: moved.start.facing + 0.123 } }] });
    const battle = battleOf(TODAY, own)!;
    const [plan, foe] = [battle.armies[0].plan.map((o, i) => (i ? o : { ...o, path: [] })), TODAY.plain(drawn.armies[1].plan, battle, 1)];
    const letter: Letter = { kind: "dare", battle: nameOf(battle), side: 0, from: "Cal", plan, foe };
    const text = write(letter);
    if (process.env.SIZES) console.log(own.ground, text.length);
    const got = read("dare", text);
    assert.deepEqual(got, letter);
    assert.deepEqual(TODAY.plain(plan, { ...drawn, armies: [{ ...drawn.armies[0], plan: battle.armies[0].plan }, drawn.armies[1]] }), plan);
    // The enemy's plan changes by less than anyone can see, and so does what he does with it.
    foe.forEach((o, i) => assert.ok(Math.hypot(o.start.at.x - drawn.armies[1].plan[i].start.at.x, o.start.at.y - drawn.armies[1].plan[i].start.at.y) < 1));
  }
});

test("any mixture of soldiers finds its way into a letter and out again", () => {
  const people = armies.flatMap((a) => hostOf(a).bodies.map(([p]) => p));
  for (let n = 0; n < 12; n++) {
    const mixed = [...new Set([0, 1, 2].map((i) => people[(n * 7 + i * 3) % people.length]))].map((p, i): [string, number] => [p, 1 + ((n + i) % 5)]);
    const own = pair(n);
    const battle = nameOf(battleOf(TODAY, { ...own, hosts: [{ army: own.hosts[0].army, bodies: mixed }, own.hosts[1]] })!);
    const letter: Letter = { kind: "seal", battle, side: 0, from: "", seal: "0123456789abcdefghij" };
    assert.deepEqual(read("seal", write(letter)), letter);
  }
});

test("two armies of one people are told apart, whoever reads of them", () => {
  const rome = armies.find((a) => a.endsWith("rome"))!;
  const battle = battleOf(TODAY, { ground: grounds[0], hosts: [hostOf(rome), hostOf(rome)] })!;
  assert.deepEqual(battle.armies.map((a) => a.name), ["Rome", "Rebel Rome"]);
  assert.deepEqual(between(TODAY, battle, 1).armies.map((a) => a.name), ["Rebel Rome", "Rome"]);
});

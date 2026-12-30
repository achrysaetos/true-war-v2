import assert from "node:assert/strict";
import { test } from "node:test";
import { battles } from "../battles/all.ts";
import { trialsOf } from "../battles/trials.ts";
import { led } from "../shared/led.ts";
import { find, fits, unwrap, wrap } from "./envelope.ts";
import { type Letter, newKey, read, sealOf, write } from "./letters.ts";
import { plain } from "./plans.ts";

const sent = (l: Letter) => wrap({ kind: l.kind, rules: "test", text: write(l) });
const got = (word: string) => {
  const { kind, text } = unwrap(word)!;
  return read(kind, text);
};

test("every kind of letter arrives as it was sent", async () => {
  for (const battle of battles) for (const side of [0, 1] as const) for (const every of [1, 3]) {
    const [mine, theirs] = [battle.armies[side].plan, battle.armies[1 - side].plan].map((p, i) => plain(p.slice().map((o, n) => (n % every || every === 1 ? o : { ...o, path: [] })), led(battle, (i ? 1 - side : side) as 0 | 1)));
    const seat = { battle: battle.id, side, from: "Zoë 王" };
    const key = newKey();
    const seal = await sealOf("test", { ...seat, plan: mine, key });
    const all: Letter[] = [
      { kind: "dare", ...seat, plan: mine },
      { kind: "dare", ...seat, plan: mine, foe: theirs },
      { kind: "seal", ...seat, seal },
      { kind: "answer", ...seat, plan: mine, seal },
      { kind: "duel", ...seat, plan: mine, key, to: "" },
      { kind: "duel", ...seat, plan: mine, key, other: theirs, to: "Ana" },
    ];
    for (const l of all) assert.deepEqual(got(sent(l)), l);
  }
});

test("a letter that says next to nothing is read as well", () => {
  for (const { id, armies } of battles) {
    const l: Letter = { kind: "dare", battle: id, side: 0, from: "", plan: armies[0].plan };
    assert.deepEqual(got(sent(l)), l);
  }
});

test("a sensible plan fits in an address", async () => {
  for (const { id } of battles) {
    const { scenario, trials } = await trialsOf(id);
    for (const { name, plan } of trials) assert.ok(fits(sent({ kind: "dare", battle: id, side: 0, from: "Cal", plan: plain(plan, scenario) })), `${id}: ${name}`);
  }
});

test("a letter is found in a message and a damaged one is not", () => {
  const word = sent({ kind: "dare", battle: battles[0].id, side: 1, from: "Cal", plan: battles[0].armies[1].plan });
  assert.equal(find(`Cal: https://claude.ai/artifact/6w44xtn3WjJwTbackm8cQe#${word} beat this!`), word);
  assert.equal(find(`${word.slice(0, 9)}\n${word.slice(9)}`), word);
  assert.equal(unwrap(word.slice(0, -1)), null);
  assert.equal(unwrap("cannae"), null);
});

test("a seal fits one plan and one key", async () => {
  const { id, armies } = battles[0];
  const plan = { battle: id, side: 0 as const, plan: armies[0].plan, key: newKey() };
  const seal = await sealOf("test", plan);
  assert.equal(await sealOf("test", { ...plan }), seal);
  assert.notEqual(await sealOf("test", { ...plan, key: newKey() }), seal);
  assert.notEqual(await sealOf("test", { ...plan, plan: plan.plan.map((o) => ({ ...o, path: [] })) }), seal);
});

test("nonsense is refused, and never hangs or fills the memory", () => {
  let s = 1;
  for (let i = 0; i < 3000; i++) {
    const text = Array.from({ length: 5 + (i % 150) }, () => "0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz"[(s = (s * 48271) % 2147483647) % 62]).join("");
    try {
      const l = read((["dare", "seal", "answer", "duel"] as const)[i % 4], text);
      if ("plan" in l) for (const o of l.plan) assert.ok([o.start.at.x, o.start.at.y, o.start.facing, o.start.width, ...o.path.flatMap((p) => [p.x, p.y])].every(Number.isFinite));
    } catch (why) {
      if ((why as Error).name === "AssertionError") throw why;
    }
  }
});

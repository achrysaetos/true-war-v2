import assert from "node:assert/strict";
import { test } from "node:test";
import { battles } from "../battles/all.ts";
import { isPuzzle } from "../battles/puzzles.ts";
import { addressOf } from "../shared/led.ts";
import type { Side } from "../shared/types.ts";
import { keepOf, nextOf } from "./next.ts";

test("won battle by battle, an ending leads once to every battle and to each other side that is offered", () => {
  const won = new Set<string>(), seen: string[] = [];
  let [battle, side]: [(typeof battles)[number], Side] = [battles[0], 0];
  for (;;) {
    won.add(keepOf(battle, side));
    const next = nextOf(battle, side, (name) => (won.has(name) ? "drawn" : undefined));
    if (!next) break;
    assert.ok(!won.has(next.address.replace("/", "-")), `${next.address} is won already`);
    assert.ok(next.why && next.label);
    seen.push(next.address);
    const [id, other] = next.address.split("/");
    [battle, side] = [battles.find((b) => b.id === id)!, other ? 1 : 0];
  }
  assert.deepEqual(seen.filter((a) => !a.includes("/")), battles.slice(1).map((b) => b.id));
  assert.deepEqual(seen.slice(0, 3), ["thermopylae", "thermopylae/persia", "carrhae"]);
  assert.deepEqual(seen.filter((a) => a.includes("/")).toSorted(), battles.filter((b) => isPuzzle(b, 1)).map((b) => addressOf(b, 1)).toSorted());
});

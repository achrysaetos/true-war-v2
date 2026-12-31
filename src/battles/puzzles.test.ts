import assert from "node:assert/strict";
import { test } from "node:test";
import { addressOf } from "../shared/led.ts";
import { battles } from "./all.ts";
import { EASY, isPuzzle } from "./puzzles.ts";

test("every side kept for friends exists", () => {
  const others = battles.map((battle) => addressOf(battle, 1));
  assert.deepEqual([...EASY].filter((address) => !others.includes(address)), []);
});

test("the first side of every battle is offered against the computer", () => {
  assert.deepEqual(battles.filter((battle) => !isPuzzle(battle, 0)).map(({ id }) => id), []);
});

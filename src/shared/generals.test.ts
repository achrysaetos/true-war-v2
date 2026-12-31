import test from "node:test";
import assert from "node:assert/strict";
import { battles } from "../battles/all.ts";
import { generalsOf } from "./generals.ts";

const of = (id: string) => generalsOf(battles.find((b) => b.id === id)!);

test("a general is marked where his fall shortens the battle, and nowhere else", () => {
  assert.ok(of("gaugamela").every(Boolean));
  // Leonidas stands with his Spartans, and Xerxes watches from afar.
  assert.deepEqual(of("thermopylae"), ["spartans", undefined]);
  // Caesar is not on the field at Alesia, Vercingetorix is.
  assert.deepEqual(of("alesia").map(Boolean), [false, true]);
});

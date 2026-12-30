import assert from "node:assert/strict";
import { test } from "node:test";
import { cannae } from "../../battles/cannae.ts";
import { isKnown, peopleOf } from "./peoples.ts";

test("every people at Cannae has its own entry", () => {
  for (const { people } of cannae.units) assert.ok(isKnown(people), people);
});

test("an unknown people still has a cry and a horn", () => {
  for (const name of ["scythian", "", "constructor"]) assert.ok(peopleOf(name).cry && peopleOf(name).horn("charge"), name);
});

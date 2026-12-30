import assert from "node:assert/strict";
import { test } from "node:test";
import { battles } from "../../battles/all.ts";
import { KINDS } from "../../rules/kinds.ts";
import { Means } from "../footage.ts";
import { mannerOf } from "../people.ts";
import { weaponOf } from "./bodies.ts";
import { isKnown, peopleOf } from "./peoples.ts";

test("everyone in every battle has a voice of his own people", () => {
  for (const { units } of battles) for (const { people, companies } of units) for (const who of [people, ...(companies?.peoples ?? [])]) assert.ok(isKnown(who), who);
});

test("the year and the color of a soldier change nothing, except where another people has his name", () => {
  assert.equal(peopleOf("legionary-48~blue"), peopleOf("legionary"));
  assert.notEqual(peopleOf("allied-horse-371"), peopleOf("allied-horse"));
});

test("an unknown people still has a cry and a horn", () => {
  for (const name of ["scythian", "", "constructor"]) assert.ok(peopleOf(name).cry && peopleOf(name).horn("charge"), name);
});

test("what is heard to fly is what is seen to fly", () => {
  const seen = { javelin: Means.Javelin, sling: Means.Stone, arrow: Means.Arrow, bolt: undefined };
  // The archers of Carrhae are dressed as slingers, as in version 1, though version 1 gives them bows.
  for (const { units } of battles) for (const u of units) if (KINDS[u.kind].missile && u.kind !== "engines" && u.people !== "foot-archer-53") assert.equal(mannerOf(u).throws, seen[weaponOf(u)], u.people);
});

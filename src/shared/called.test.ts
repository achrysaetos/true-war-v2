import assert from "node:assert/strict";
import { test } from "node:test";
import { called, capital, kin, together } from "./called.ts";

test("names of units read well inside a sentence, and at its start", () => {
  const said = { "Front of the square": "the front of the square", "Rear centre horse archers": "the rear centre horse archers", "Lancers in mail": "the lancers in mail", "Publius's cohorts": "Publius's cohorts", "Gauls and Iberians": "the Gauls and Iberians", "Legions, left": "the legions on the left", "First Allies": "the first Allies" };
  for (const [name, words] of Object.entries(said)) assert.equal(called(name), words);
  assert.equal(capital(called("Lancers in mail")), "The lancers in mail");
});

test("names of one body of men fall together, and others stay apart", () => {
  assert.equal(together(["Front right Medes", "Rear right Medes"]), "Right Medes");
  assert.equal(together(["Left second line", "Centre second line"]), "Second line");
  assert.equal(together(["Rear centre horse archers", "Left horse archers"]), "Horse archers");
  assert.ok(!kin("Front of the square", "Rear of the square") && !kin("Left side of the square", "Right side of the square"));
  assert.ok(!kin("Right Libyans", "Right legions"));
});

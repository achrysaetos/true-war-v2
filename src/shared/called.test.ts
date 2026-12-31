import assert from "node:assert/strict";
import { test } from "node:test";
import { called, capital, whose } from "./called.ts";

test("names of units read well inside a sentence, and at its start", () => {
  const said = { "Front of the square": "the front of the square", "Rear centre horse archers": "the rear centre horse archers", "Lancers in mail": "the lancers in mail", "Publius's cohorts": "Publius's cohorts", "Gauls and Iberians": "the Gauls and Iberians", "Legions, left": "the legions on the left", "First Allies": "the first Allies", "Inner sea wing": "the inner sea wing", "Sea wing": "the sea wing", Middle: "the middle", "Allies beside the Spartans": "the allies beside the Spartans", "Tribe Antiochis": "the tribe Antiochis", "Arminius and his companions": "Arminius and his companions", "Cherusci, east": "the Cherusci in the east", "Citizens and Libyans": "the citizens and Libyans", "Tenth legion, second line": "the second line of the Tenth legion", "The King's cavalry, second line": "the second line of the King's cavalry", "Allies, left, second line": "the allies on the left" };
  for (const [name, words] of Object.entries(said)) assert.equal(called(name), words);
  assert.equal(capital(called("Lancers in mail")), "The lancers in mail");
});

test("what belongs to an army", () => {
  assert.deepEqual(["Rome", "Thebes", "The Greeks"].map(whose), ["Rome's", "Thebes's", "the Greeks'"]);
});

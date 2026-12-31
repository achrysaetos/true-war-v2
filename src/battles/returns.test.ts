import assert from "node:assert/strict";
import { test } from "node:test";
import { plain } from "../friends/plans.ts";
import { simulate } from "../rules/simulate.ts";
import { addressOf } from "../shared/led.ts";
import type { Plan, Side } from "../shared/types.ts";
import { battles } from "./all.ts";
import { standsClear } from "./checks.ts";
import { returns } from "./returns.ts";
import { brew, type Recipe, redraw, trialsOf } from "./trials.ts";

/** For every plan of a beaten general, in its order, one of the player's that beats it. */
const beatenBy: Record<string, Recipe[]> = {
  cannae: [{ "": "The middle gives half as much ground" }, { "": "Hasdrubal takes the legions in their right side", light: "at roman-horse" }, { "": "Hasdrubal takes the legions in their right side", "libyans-left": "Nobody moves", "libyans-right": "Horse charges the legions' front", centre: "hold" }],
  "thermopylae/persia": [{ "": "The Persians change places with the Medes", sacae: "The Medes and the Immortals do it alone", cissians: "The Immortals stop where the path meets the road", immortals: "at thebans" }],
  carrhae: [{ "": "own" }],
  "carrhae/rome": [{ "": "Publius with all his men at the archers in the centre" }, { "": "Only the front of the square opens, with all the horse" }],
  pydna: [{ "": "The men at the stream stand" }, { "": "Nobody moves" }, { "": "The first line gives ground too", velites: "at gauls", "horse-left": "at white", "horse-right": "Nobody moves" }],
  "pydna/macedon": [{ "": "The Guard meets the elephants, with the King's horse and the Cretans" }],
  marathon: [{ "": "Everybody at the inland wing", "inner-right": "at best" }, { "": "Everybody at the inland wing", "inner-right": "at best" }],
  trebia: [{ "": "Everyone straight ahead", "numidians-right": "hold", "heavy-left": "at triarii" }],
  "trebia/rome": [{ "": "The army waits by the river, its horse behind it" }, { "": "The army waits by the river, its horse behind it" }, { "": "The right allies go out to meet his horse" }],
  zama: [{ "": "Lanes, and everyone attacks at once" }],
  gaugamela: [{ "": "Alexander stays with the line" }, { "": "Alexander stays with the line" }, { "": "Only half the Companions ride out" }],
  pharsalus: [{ "": "own" }, { "": "The fourth line walks out against the horse" }, { "": "The third line bends back beside the fourth" }],
  trasimene: [{ "": "The Numidians ride at the middle of the column" }],
  "trasimene/rome": [{ "": "Nobody moves" }, { "": "Nobody moves" }],
  plataea: [{ "": "The Spartans fall back toward the others" }, { "": "The Spartans fall back toward the others", amompharetus: "The helots stand in front", athenians: "Only the Spartans charge, a mile from help" }, { "": "Everybody marches off to the temple", tegeans: "at artabazus", helots: "Only the Spartans charge, a mile from help" }],
  issus: [{ "": "Half the Companions ride along the sea" }],
  leuctra: [{ "": "own" }, { "": "Everyone waits at the back", horse: "hold", band: "at laconian-horse" }, { "": "Everyone waits at the back", horse: "hold", band: "at laconian-horse" }],
  alesia: [{ "": "own" }, { "": "Caesar's plan", labienus: "All the cohorts go to the inner line" }],
  "alesia/gaul": [{ "": "The last wave turns on the horse", besieged: "at fabius" }, { "": "The second and third waves climb beside the guards", besieged: "at reginus" }],
  teutoburg: [{ "": "Everyone straight ahead" }],
  "teutoburg/rome": [{ "": "The same, and the horse goes for the Chatti" }, { "": "Everyone stands and turns to the wood", cohort: "at companions" }, { "": "Two short lines, one behind the other", cohort: "Varus marches on", horse: "at bructeri", nineteen: "The same, with the auxiliaries behind the legions" }],
  hydaspes: [{ "": "All the foot waits for the elephants" }, { "": "own" }, { "": "Coenus follows Alexander" }],
};

for (const battle of battles) for (const side of [0, 1] as Side[]) {
  const address = addressOf(battle, side), general = battle.armies[1 - side].general;
  returns[address]?.forEach(({ name, plan }, i) => test(`${address}: ${general} comes back, ${name}`, async () => {
    const { scenario, trials } = await trialsOf(battle.id, side === 1), his = plain(plan, battle, (1 - side) as Side);
    const wins = (own: Plan, foe = his) => simulate(scenario, [own, foe]).outcome.winner === 0;
    standsClear(scenario, his);
    const mine = [scenario.armies[0].plan, ...trials.map((t) => t.plan)];
    assert.ok(mine.some((plan) => wins(plan, scenario.armies[1].plan) && !wins(plan)), "no plan that beat him before loses now");
    const answer = brew(scenario, trials, beatenBy[address][i]);
    standsClear(scenario, answer);
    assert.ok(wins(answer), "the plan that beat him no longer does");
    const copies = Array.from({ length: 8 }, (_, n) => wins(redraw(answer, n + 1, 5))).filter(Boolean).length;
    assert.ok(copies >= 5, `only ${copies} of 8 rough copies of it still beat him`);
  }));
}

import assert from "node:assert/strict";
import { test } from "node:test";
import { cannae } from "../battles/cannae.ts";
import { carrhae } from "../battles/carrhae.ts";
import { thermopylae } from "../battles/thermopylae.ts";
import { simulate } from "../rules/simulate.ts";
import { moment } from "../shared/moment.ts";
import { musterRoll } from "./bodies.ts";
import { Drill } from "./drill.ts";
import { STEP } from "./men.ts";
import { Dry } from "./dry.ts";
import { inksOf } from "./inks.ts";
import { WORDS } from "./footage.ts";

test("men who flee keep out of the sea, whether watched all along or taken up in the middle", () => {
  const { scale, armies, units } = thermopylae, course = simulate(thermopylae, [armies[0].plan, armies[1].plan]);
  const dry = new Dry(thermopylae), drill = new Drill(thermopylae), roll = musterRoll(thermopylae), words = new Uint32Array(drill.people * WORDS), places = new Float32Array(words.buffer);
  drill.take(course);
  const first = course.happenings.find((h) => h.kind === "break")!.time * scale;
  const broke = new Map(course.happenings.filter((h) => h.kind === "break").map((h) => [h.unit, h.time * scale]));
  let fled = 0;
  for (const from of [first - 2, first + 60]) {
    drill.raise(from);
    for (let t = 0; t < 40; t += STEP / 10) {
      drill.step(STEP);
      if (t % 5) continue;
      drill.write(words);
      moment(course, drill.tick / 10 / scale).forEach((s, u) => {
        // Whoever was driven to the water's edge in the fight has a moment to come out of it.
        if (s.doing !== "rout" || drill.tick / 10 < broke.get(u)! + 6) return;
        let wet = 0;
        for (let i = roll[u].first; i < roll[u].first + roll[u].count; i++) {
          if (((words[i * WORDS + 2] >>> 24) & 15) !== 0) continue;
          fled++;
          if (!dry.at(places[i * WORDS], places[i * WORDS + 1])) wet++;
        }
        assert.ok(wet <= Math.ceil(roll[u].count * 0.02), `${wet} of ${units[u].id} in the water at ${drill.tick / 10} s`);
      });
    }
  }
  assert.ok(fled > 100, `${fled} fled`);
});

test("each army is written in the color it wears", () => {
  const blue = "#2c4f93", red = "#a5352b";
  assert.deepEqual([cannae, carrhae, thermopylae].map(inksOf), [[blue, red], [blue, red], [red, blue]]);
});

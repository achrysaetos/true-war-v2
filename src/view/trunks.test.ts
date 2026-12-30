import assert from "node:assert/strict";
import { test } from "node:test";
import { cannae } from "../battles/cannae.ts";
import { groundOf } from "../ground/land.ts";
import { simulate } from "../rules/simulate.ts";
import { Drill, RATE, STEP } from "./drill.ts";
import { WORDS } from "./footage.ts";
import { scene } from "./scene.ts";

test("men who fight and flee among trees go round every trunk, and none of them leaps", () => {
  // Cannae's armies where the wood of the Teutoburg Forest is thickest
  const { width, height } = cannae.ground, wild = { ...cannae, ground: { ...cannae.ground, areas: [], land: "teutoburg" as const, middle: { x: 0, y: -700 } } };
  const { trees } = scene({ ...wild, ground: { ...groundOf("teutoburg", cannae.scale, width, height, wild.ground.middle), areas: [] } }).scenario;
  const course = simulate(wild, [cannae.armies[0].plan, cannae.armies[1].plan]), drill = new Drill(wild, trees), words = new Uint32Array(drill.people * WORDS), at = new Float32Array(words.buffer);
  drill.take(course);
  const cell = 4, by = new Map<string, number[]>();
  for (let i = 0; i < trees.length; i += 3) {
    const key = `${Math.floor(trees[i] / cell)} ${Math.floor(trees[i + 1] / cell)}`;
    by.set(key, [...(by.get(key) ?? []), i]);
  }
  let near = 0, men = 0, leaps = 0;
  const broken = course.happenings.find((h) => h.kind === "break")!.time * cannae.scale;
  for (const from of [20, broken + 5]) {
    drill.raise(from);
    let was: Float32Array | undefined;
    for (let k = 0; k < 40; k++) {
      drill.step(STEP);
      drill.write(words);
      for (let i = 0; i < drill.people * WORDS; i += WORDS) {
        if (((words[i + 2] >>> 24) & 15) !== 0) continue;
        men++;
        if (was && Math.hypot(at[i] - was[i], at[i + 1] - was[i + 1]) > (14 * STEP) / RATE + 0.5) leaps++;
        const c = Math.floor(at[i] / cell), r = Math.floor(at[i + 1] / cell);
        for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) for (const t of by.get(`${c + a} ${r + b}`) ?? []) {
          const room = Math.hypot(at[i] - trees[t], at[i + 1] - trees[t + 1]) - trees[t + 2];
          if (room < 1) near++;
          assert.ok(room > 0.1, `a man ${room} from the bark`);
        }
      }
      was = at.slice();
    }
  }
  assert.ok(near > 1000, `${near} came near a trunk`);
  assert.ok(leaps < men / 1e5, `${leaps} leaps of ${men}`);
});

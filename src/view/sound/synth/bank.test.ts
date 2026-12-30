import assert from "node:assert/strict";
import { test } from "node:test";
import { cannae } from "../../../battles/cannae.ts";
import { countryOf } from "../country.ts";
import { soundsFor } from "../cues.ts";
import { type SoundName, renderBank } from "./bank.ts";
import { peak, rms } from "./dsp.ts";

const wanted = soundsFor(cannae, countryOf(cannae.ground));
const bank = new Map<SoundName, Float32Array[]>();
for (const made of renderBank(wanted)) if (made) bank.set(...made);
const looped = ["wind", "river", "pencil", "clashNear", "clashFar", "roarMine", "roarTheirs", "alarm", "march", "rout", "hoovesNear", "hoovesFar", "murmur"] as const;

test("every sound is finite, audible and unclipped", () => {
  assert.deepEqual([...bank.keys()].sort(), [...wanted.names].sort());
  for (const [name, variants] of bank) for (const v of variants) {
    assert.ok(v.every(Number.isFinite), name);
    assert.ok(rms(v) > 0.001 && peak(v) <= 1.0001, `${name}: ${rms(v)} ${peak(v)}`);
  }
});

test("loops close without a click", () => {
  for (const name of looped) {
    const [v] = bank.get(name)!;
    let usual = 0;
    for (let i = 1; i < v.length; i++) usual = Math.max(usual, Math.abs(v[i] - v[i - 1]));
    assert.ok(Math.abs(v[0] - v[v.length - 1]) <= usual, name);
  }
});

test("the player's army roars higher than the enemy's, whoever they are", () => {
  /** How often the wave crosses the middle, which rises with its pitch. */
  const height = (v: Float32Array) => v.reduce((n, x, i) => n + (i && x > 0 !== v[i - 1] > 0 ? 1 : 0), 0) / v.length;
  const swapped = new Map([...renderBank({ names: ["roarMine", "roarTheirs"], armies: [wanted.armies[1], wanted.armies[0]] })].filter((m) => m !== null));
  for (const b of [bank, swapped]) assert.ok(height(b.get("roarMine")![0]) > 1.3 * height(b.get("roarTheirs")![0]));
});

test("the bank fits in memory", () => {
  const bytes = [...bank.values()].flat().reduce((n, v) => n + v.byteLength, 0);
  assert.ok(bytes < 60e6, `${(bytes / 1e6).toFixed(1)} MB`);
});

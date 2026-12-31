import assert from "node:assert/strict";
import { test } from "node:test";
import { cannae } from "../battles/cannae.ts";
import { hydaspes } from "../battles/hydaspes.ts";
import { thermopylae } from "../battles/thermopylae.ts";
import { simulate } from "../rules/simulate.ts";
import type { Scenario } from "../shared/types.ts";
import { Camera } from "./camera.ts";
import { Chronicle } from "./chronicle.ts";
import { Director } from "./director.ts";
import { flight, type Scene } from "./film.ts";
import { Muster } from "./muster.ts";
import { scene } from "./scene.ts";
import { tidings } from "./tidings.ts";

// the film is planned without the soldiers that a worker would place, and this place has no worker
Object.assign(globalThis, { Worker: class { postMessage(): void {} terminate(): void {} } });

/** The film of a battle fought by the commanders' own plans. */
const filmOf = async (battle: Scenario): Promise<readonly Scene[]> => {
  const { scenario, ground } = await scene(battle), muster = new Muster(battle, scenario, ground), course = simulate(battle, [battle.armies[0].plan, battle.armies[1].plan]);
  muster.watch(course, 0);
  const rec = new Chronicle(battle, course, muster), camera = new Camera({ x: 0, y: 0, lift: 0, distance: 1500, heading: 0, pitch: 1 }, () => 0, { x: 5000, y: 5000, far: 9000 });
  const { scenes } = new Director(rec, camera, tidings(battle, course, rec));
  muster.dispose();
  return scenes;
};
const films = await Promise.all([cannae, hydaspes, thermopylae].map(filmOf));

test("the camera is among the men before a general falls or an army breaks, and rises only afterwards", () => {
  const [film] = films;
  for (const matter of ["fall", "end"] as const) {
    const at = film.findIndex((s) => s.news.some((n) => n.matter === matter)), tick = film[at].news.find((n) => n.matter === matter)!.tick / 10;
    assert.ok(film[at].spot.distance < 40, `${matter} from ${film[at].spot.distance} m`);
    assert.ok(film[at].from < tick && film[at].to > tick, `${matter} at ${tick} s, seen from ${film[at].from} to ${film[at].to} s`);
  }
});

test("the camera is there before the lines meet, and stays until they have", () => {
  const [, , film] = films, there = film.find((s) => s.news.some((n) => n.matter === "lines"))!, tick = there.news.find((n) => n.matter === "lines")!.tick / 10;
  assert.ok(there.spot.distance < 60 && there.from < tick - 10 && there.to > tick, `at ${tick} s, seen from ${there.from} to ${there.to} s, ${there.spot.distance} m`);
});

test("scenes follow each other and leave the camera time to fly", () => {
  for (const film of films) film.slice(1).forEach((s, i) => {
    const before = film[i];
    assert.ok(s.from >= before.to && s.to > s.from, `${before.to} s, then ${s.from} s`);
    assert.ok(!s.news.length || (s.from - before.to) / flight(before.spot, s.spot) > 0.75, `${s.news[0]?.title}: ${s.from - before.to} s for a way of ${flight(before.spot, s.spot)} s`);
  });
});

test("no line is told twice", () => {
  for (const film of films) {
    const lines = film.flatMap((s) => s.news.map((n) => n.title));
    assert.equal(new Set(lines).size, lines.length);
  }
});

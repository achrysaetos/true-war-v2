import assert from "node:assert/strict";
import { test } from "node:test";
import { Pace, QUALITY } from "./pace.ts";

/** Seconds of play on a machine that needs `chip` ms for a sharp picture and `page` ms beside it, on a screen that beats every `beat` ms. */
function play(pace: Pace, seconds: number, chip: number, page = 2, beat = 1000 / 60): void {
  for (let t = 0; t < seconds * 1000; ) {
    const gap = Math.ceil(Math.max(chip * QUALITY[pace.level].scale ** 2, page) / beat - 1e-6) * beat;
    pace.frame(gap);
    t += gap;
  }
}

test("a machine that just misses the beat of its screen gets a picture it can keep up with", () => {
  const pace = new Pace();
  play(pace, 20, 30);
  assert.equal(pace.level, 2);
  assert.ok(pace.ms < 17);
});

test("a very slow machine is helped within seconds", () => {
  const pace = new Pace();
  play(pace, 10, 400);
  assert.ok(pace.level >= 3, `level ${pace.level}`);
});

test("the picture stays sharp where the drawing is not what takes long", () => {
  const pace = new Pace();
  play(pace, 60, 5, 40);
  assert.equal(pace.level, 0);
});

test("a fast machine is left alone", () => {
  const pace = new Pace();
  play(pace, 60, 9);
  assert.equal(pace.level, 0);
});

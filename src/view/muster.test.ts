import assert from "node:assert/strict";
import { test } from "node:test";
import { cannae } from "../battles/cannae.ts";
import { simulate } from "../rules/simulate.ts";
import { Muster } from "./muster.ts";
import { scene } from "./scene.ts";

test("a click on a body of men finds it, and a click on empty ground finds nobody", async () => {
  // the men of a plan are placed without a worker, which this place has none of
  Object.assign(globalThis, { Worker: class { postMessage(): void {} terminate(): void {} } });
  const { scenario, ground } = await scene(cannae), muster = new Muster(cannae, scenario, ground), start = simulate(cannae, [cannae.armies[0].plan, cannae.armies[1].plan]);
  muster.lineUp(start);
  // straight down, two metres to a pixel
  const sight = (x: number, y: number): [number, number] => [x / 2, -y / 2], middle = { x: cannae.ground.width / 2, y: cannae.ground.height / 2 };
  const page = (p: { x: number; y: number }) => ({ x: ((p.x - middle.x) * cannae.scale) / 2, y: ((middle.y - p.y) * cannae.scale) / 2 });
  for (const id of ["legions-left-1", "triarii-2", "libyans-1"]) {
    const unit = cannae.units.findIndex((u) => u.id === id);
    assert.equal(muster.nearest(0, sight, page(start.frames[0][unit].at)), unit, id);
  }
  assert.equal(muster.nearest(0, sight, page({ x: 5, y: 5 })), -1);
  muster.dispose();
});

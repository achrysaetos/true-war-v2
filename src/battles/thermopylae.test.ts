import assert from "node:assert/strict";
import { test } from "node:test";
import { simulate } from "../rules/simulate.ts";
import { corners, layout } from "../shared/formation.ts";
import { led } from "../shared/led.ts";
import type { Vec } from "../shared/types.ts";
import { check } from "./checks.ts";
import { thermopylae } from "./thermopylae.ts";
import { others, trials } from "./thermopylae.plans.ts";

const retreat = trials.find((t) => t.name.startsWith("Give ground slowly"))!;
check(thermopylae, trials, { "the fighting retreat": retreat.plan });
check(led(thermopylae, 1), others, {});

test("the crowd before the wall does not push whole blocks into the sea", () => {
  const { ground, units, armies } = thermopylae, sea = ground.areas.filter((a) => a.kind === "sea").map((a) => a.outline);
  const inside = (outline: Vec[], { x, y }: Vec) =>
    outline.filter((a, i) => {
      const b = outline.at(i - 1)!;
      return a.y > y !== b.y > y && x < a.x + ((b.x - a.x) * (y - a.y)) / (b.y - a.y);
    }).length % 2 === 1;
  const { frames } = simulate(thermopylae, [retreat.plan, armies[1].plan]);
  let [all, wet] = [0, 0];
  for (const frame of frames.filter((_, k) => k % 10 === 0))
    frame.forEach((u, i) => {
      if (u.doing === "rout" || u.doing === "gone") return;
      const [a, b, c, d] = corners(u, layout(units[i], u.width).depth).map((p) => sea.some((o) => inside(o, p)));
      all++;
      if ((a && d) || (b && c)) wet++;
    });
  assert.ok(wet / all < 0.015, `${((100 * wet) / all).toFixed(1)}% of the time a unit has a whole side in the water`);
});

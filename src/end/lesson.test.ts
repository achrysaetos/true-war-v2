import assert from "node:assert/strict";
import { test } from "node:test";
import { trialsOf } from "../battles/trials.ts";
import { simulate } from "../rules/simulate.ts";
import { astray, lessonOf } from "./lesson.ts";
import { nameOf } from "./moments.ts";

test("a defeat is shown what the commander's own plan did with men who were elsewhere", async () => {
  const { scenario, trials } = await trialsOf("alesia");
  const [his, mine] = [scenario.armies[0].plan, trials.find((t) => t.name === "The horse stays where it is")!.plan].map((plan) => simulate(scenario, [plan, scenario.armies[1].plan]));
  const moment = lessonOf(scenario, his, mine)!;
  assert.deepEqual([...new Set(astray(moment, his, mine).map((u) => nameOf(scenario, u)))], ["Caesar's cavalry"]);
  assert.equal(lessonOf(scenario, his, his), undefined);
});

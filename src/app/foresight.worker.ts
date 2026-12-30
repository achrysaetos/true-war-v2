import { simulate } from "../rules/simulate.ts";
import type { Plan, Scenario, Turn } from "../shared/types.ts";

/** Works a battle out beside the page, so that a drag never waits for it. The scenario comes first, then plans. */
let scenario: Scenario;
onmessage = ({ data }: MessageEvent<{ scenario: Scenario } | { asked: number; plan: Plan; turns: Turn[] }>) => {
  if ("scenario" in data) scenario = data.scenario;
  else postMessage({ asked: data.asked, recording: simulate(scenario, [data.plan, scenario.armies[1].plan], data.turns) });
};

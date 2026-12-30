import { simulate as today } from "../rules/simulate.ts";
import type { Plan, Scenario, Simulate } from "../shared/types.ts";

/** Works a battle out beside the page, so that a drag never waits for it. The scenario comes first, with the file of its rules if they are older ones, then plans. */
let scenario: Scenario;
let rules: Promise<{ simulate: Simulate }>;
onmessage = async ({ data }: MessageEvent<{ scenario: Scenario; file?: string } | { plan: Plan }>) => {
  if ("scenario" in data) {
    scenario = data.scenario;
    rules = data.file ? import(/* @vite-ignore */ data.file) : Promise.resolve({ simulate: today });
  } else postMessage((await rules).simulate(scenario, [data.plan, scenario.armies[1].plan]));
};

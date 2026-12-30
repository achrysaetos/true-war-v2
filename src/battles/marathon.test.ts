import { led } from "../shared/led.ts";
import { check } from "./checks.ts";
import { marathon } from "./marathon.ts";
import { others, trials } from "./marathon.plans.ts";

check(marathon, trials, { "Miltiades's plan": marathon.armies[0].plan });
check(led(marathon, 1), others, {});

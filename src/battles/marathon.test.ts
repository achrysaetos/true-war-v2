import { check } from "./checks.ts";
import { marathon } from "./marathon.ts";
import { trials } from "./marathon.plans.ts";

check(marathon, trials, { "Miltiades's plan": marathon.armies[0].plan });

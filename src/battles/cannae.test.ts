import { cannae } from "./cannae.ts";
import { trials } from "./cannae.plans.ts";
import { check } from "./checks.ts";

check(cannae, trials, { "Hannibal's trap": cannae.armies[0].plan });

import { led } from "../shared/led.ts";
import { check } from "./checks.ts";
import { trasimene } from "./trasimene.ts";
import { others, trials } from "./trasimene.plans.ts";

check(trasimene, trials, { "Hannibal's ambush": trasimene.armies[0].plan });
check(led(trasimene, 1), others, {});

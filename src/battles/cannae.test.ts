import { led } from "../shared/led.ts";
import { cannae } from "./cannae.ts";
import { others, trials } from "./cannae.plans.ts";
import { check } from "./checks.ts";

check(cannae, trials, { "Hannibal's trap": cannae.armies[0].plan });
check(led(cannae, 1), others, { "the turn on the Libyans": others.find((t) => t.name.startsWith("The second lines turn"))!.plan });

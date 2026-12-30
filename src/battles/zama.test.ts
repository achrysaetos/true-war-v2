import { check } from "./checks.ts";
import { zama } from "./zama.ts";
import { trials } from "./zama.plans.ts";

check(zama, trials, { "Scipio's plan": zama.armies[0].plan });

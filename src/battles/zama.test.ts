import { led } from "../shared/led.ts";
import { check } from "./checks.ts";
import { zama } from "./zama.ts";
import { others, trials } from "./zama.plans.ts";

check(zama, trials, { "Scipio's plan": zama.armies[0].plan });
check(led(zama, 1), others, { "the elephants at the maniples": others.find((t) => t.name.startsWith("The elephants aim"))!.plan });

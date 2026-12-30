import { led } from "../shared/led.ts";
import { check } from "./checks.ts";
import { alexander, hydaspes } from "./hydaspes.ts";
import { others, trials } from "./hydaspes.plans.ts";

check(hydaspes, trials, { "Alexander's plan": alexander });
check(led(hydaspes, 1), others, { "the elephants at Alexander": others.find((t) => t.name.endsWith(", the right horse at Coenus"))!.plan });

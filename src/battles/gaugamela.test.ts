import { led } from "../shared/led.ts";
import { check } from "./checks.ts";
import { alexander, gaugamela } from "./gaugamela.ts";
import { others, trials } from "./gaugamela.plans.ts";

check(gaugamela, trials, { "Alexander's plan": alexander });
check(led(gaugamela, 1), others, { "the ride at Alexander": others.find((t) => t.name.startsWith("The king draws back"))!.plan });

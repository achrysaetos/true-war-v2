import { led } from "../shared/led.ts";
import { check } from "./checks.ts";
import { caesar, pharsalus } from "./pharsalus.ts";
import { others, trials } from "./pharsalus.plans.ts";

check(pharsalus, trials, { "Caesar's plan": caesar });
check(led(pharsalus, 1), others, { "the cavalry against the six cohorts": others.find((t) => t.name.startsWith("The same, and the archers"))!.plan });

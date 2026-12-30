import { check } from "./checks.ts";
import { caesar, pharsalus } from "./pharsalus.ts";
import { trials } from "./pharsalus.plans.ts";

check(pharsalus, trials, { "Caesar's plan": caesar });

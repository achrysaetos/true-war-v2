import { check } from "./checks.ts";
import { paullus, pydna } from "./pydna.ts";
import { trials } from "./pydna.plans.ts";

check(pydna, trials, { "Paullus's plan": paullus });

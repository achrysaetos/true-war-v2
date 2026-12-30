import { check } from "./checks.ts";
import { alesia, caesar } from "./alesia.ts";
import { trials } from "./alesia.plans.ts";

check(alesia, trials, { "Caesar's plan": caesar });

import { led } from "../shared/led.ts";
import { check } from "./checks.ts";
import { alesia, caesar } from "./alesia.ts";
import { others, trials } from "./alesia.plans.ts";

check(alesia, trials, { "Caesar's plan": caesar });
check(led(alesia, 1), others, { "the third wave against the cavalry": others.find((t) => t.name.startsWith("The third wave meets"))!.plan });

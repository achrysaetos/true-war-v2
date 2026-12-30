import { led } from "../shared/led.ts";
import { check } from "./checks.ts";
import { alexander, issus } from "./issus.ts";
import { others, trials } from "./issus.plans.ts";

check(issus, trials, { "Alexander's plan": alexander });
check(led(issus, 1), others, { "every reserve against Alexander": others.find((t) => t.name.startsWith("Every reserve"))!.plan });

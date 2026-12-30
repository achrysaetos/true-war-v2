import { check } from "./checks.ts";
import { thermopylae } from "./thermopylae.ts";
import { trials } from "./thermopylae.plans.ts";

const retreat = trials.find((t) => t.name.startsWith("Give ground slowly"))!;
check(thermopylae, trials, { "the fighting retreat": retreat.plan });

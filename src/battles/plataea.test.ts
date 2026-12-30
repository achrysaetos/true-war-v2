import { led } from "../shared/led.ts";
import { check } from "./checks.ts";
import { plataea } from "./plataea.ts";
import { others, trials } from "./plataea.plans.ts";

check(plataea, trials, { "Pausanias's plan": plataea.armies[0].plan });
check(led(plataea, 1), others, {});

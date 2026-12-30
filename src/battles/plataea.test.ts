import { check } from "./checks.ts";
import { plataea } from "./plataea.ts";
import { trials } from "./plataea.plans.ts";

check(plataea, trials, { "Pausanias's plan": plataea.armies[0].plan });

import { check } from "./checks.ts";
import { leuctra } from "./leuctra.ts";
import { trials } from "./leuctra.plans.ts";

check(leuctra, trials, { "Epaminondas's plan": leuctra.armies[0].plan });

import { led } from "../shared/led.ts";
import { check } from "./checks.ts";
import { leuctra } from "./leuctra.ts";
import { others, trials } from "./leuctra.plans.ts";

check(leuctra, trials, { "Epaminondas's plan": leuctra.armies[0].plan });
check(led(leuctra, 1), others, {});

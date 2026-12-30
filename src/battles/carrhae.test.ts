import { carrhae, surena } from "./carrhae.ts";
import { trials } from "./carrhae.plans.ts";
import { check } from "./checks.ts";

check(carrhae, trials, { "Surena's plan": surena });

import { carrhae } from "./carrhae.ts";
import { surena, trials } from "./carrhae.plans.ts";
import { check } from "./checks.ts";

check(carrhae, trials, { "Surena's plan": surena });

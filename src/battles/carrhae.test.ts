import { led } from "../shared/led.ts";
import { carrhae, surena } from "./carrhae.ts";
import { others, trials } from "./carrhae.plans.ts";
import { check } from "./checks.ts";

check(carrhae, trials, { "Surena's plan": surena });
check(led(carrhae, 1), others, { "the sortie for the camels": others.find((t) => t.name.startsWith("The same, but the cavalry goes for the camels"))!.plan });

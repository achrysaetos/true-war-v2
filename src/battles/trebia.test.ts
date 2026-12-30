import { led } from "../shared/led.ts";
import { check } from "./checks.ts";
import { trebia } from "./trebia.ts";
import { others, trials } from "./trebia.plans.ts";

check(trebia, trials, { "Hannibal's plan": trebia.armies[0].plan });
check(led(trebia, 1), others, { "the search of the thorns": others.find((t) => t.name.startsWith("The left horse"))!.plan });

import { led } from "../shared/led.ts";
import { check } from "./checks.ts";
import { trebia } from "./trebia.ts";
import { others, trials } from "./trebia.plans.ts";

check(trebia, trials, { "Hannibal's plan": trebia.armies[0].plan });
check(led(trebia, 1), others, { "the allies on both wings": others.find((t) => t.name === "The allies go out on both wings, the triarii guard both ends")!.plan });

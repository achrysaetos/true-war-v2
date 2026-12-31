import { led } from "../shared/led.ts";
import { check } from "./checks.ts";
import { trebia } from "./trebia.ts";
import { others, trials } from "./trebia.plans.ts";

check(trebia, trials, { "Hannibal's plan": trebia.armies[0].plan });
check(led(trebia, 1), others, { "the left allies out, the horse back": others.find((t) => t.name === "The left allies go out, the triarii guard both ends, the horse stays back")!.plan });

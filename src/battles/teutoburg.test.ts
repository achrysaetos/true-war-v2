import { led } from "../shared/led.ts";
import { check } from "./checks.ts";
import { arminius, teutoburg } from "./teutoburg.ts";
import { others, trials } from "./teutoburg.plans.ts";

check(teutoburg, trials, { "Arminius's plan": arminius });
check(led(teutoburg, 1), others, { "three legions side by side": others.find((t) => t.name.startsWith("Three legions"))!.plan });

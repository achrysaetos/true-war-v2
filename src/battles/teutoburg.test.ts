import { check } from "./checks.ts";
import { arminius, teutoburg } from "./teutoburg.ts";
import { trials } from "./teutoburg.plans.ts";

check(teutoburg, trials, { "Arminius's plan": arminius });

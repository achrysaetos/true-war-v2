import { led } from "../shared/led.ts";
import { check } from "./checks.ts";
import { paullus, pydna } from "./pydna.ts";
import { others, trials } from "./pydna.plans.ts";

check(pydna, trials, { "Paullus's plan": paullus });
check(led(pydna, 1), others, { "the Guard against the elephants": others.find((t) => t.name.startsWith("The same, with the Paeonians"))!.plan });

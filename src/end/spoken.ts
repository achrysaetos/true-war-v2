import { capital } from "../shared/called.ts";
import type { Scenario } from "../shared/types.ts";
import { nameOf, type Words } from "./moments.ts";

/** A sentence for the page, with the names in the ink of their army. */
export const spoken = (scenario: Scenario, parts: Words): (string | HTMLElement)[] =>
  parts.map((part, i) => {
    if (typeof part === "string") return part;
    const name = nameOf(scenario, part);
    return Object.assign(document.createElement("span"), { className: `side-${scenario.units[part].side}`, textContent: i ? name : capital(name) });
  });

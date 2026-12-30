import type { Scenario } from "../shared/types.ts";
import { cannae } from "./cannae.ts";
import { carrhae } from "./carrhae.ts";
import { pharsalus } from "./pharsalus.ts";
import { pydna } from "./pydna.ts";
import { thermopylae } from "./thermopylae.ts";
import { zama } from "./zama.ts";

/** Every battle that can be played, in the order they are offered. */
export const battles: Scenario[] = [cannae, thermopylae, zama, carrhae, pharsalus, pydna];

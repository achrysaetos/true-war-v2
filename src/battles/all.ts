import type { Scenario } from "../shared/types.ts";
import { cannae } from "./cannae.ts";
import { carrhae } from "./carrhae.ts";
import { thermopylae } from "./thermopylae.ts";
import { trebia } from "./trebia.ts";
import { zama } from "./zama.ts";

/** Every battle that can be played, in the order they are offered. */
export const battles: Scenario[] = [cannae, thermopylae, trebia, zama, carrhae];

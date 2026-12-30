import type { Scenario } from "../shared/types.ts";
import { cannae } from "./cannae.ts";
import { carrhae } from "./carrhae.ts";
import { gaugamela } from "./gaugamela.ts";
import { thermopylae } from "./thermopylae.ts";

/** Every battle that can be played, in the order they are offered. */
export const battles: Scenario[] = [cannae, thermopylae, carrhae, gaugamela];

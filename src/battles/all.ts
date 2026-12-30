import type { Scenario } from "../shared/types.ts";
import { cannae } from "./cannae.ts";
import { carrhae } from "./carrhae.ts";
import { leuctra } from "./leuctra.ts";
import { marathon } from "./marathon.ts";
import { plataea } from "./plataea.ts";
import { thermopylae } from "./thermopylae.ts";

/** Every battle that can be played, in the order they are offered. */
export const battles: Scenario[] = [cannae, thermopylae, carrhae, marathon, leuctra, plataea];

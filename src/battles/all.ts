import type { Scenario } from "../shared/types.ts";
import { cannae } from "./cannae.ts";
import { carrhae } from "./carrhae.ts";
import { gaugamela } from "./gaugamela.ts";
import { issus } from "./issus.ts";
import { leuctra } from "./leuctra.ts";
import { marathon } from "./marathon.ts";
import { plataea } from "./plataea.ts";
import { thermopylae } from "./thermopylae.ts";
import { zama } from "./zama.ts";

/** Every battle that can be played, in the order they are offered. */
export const battles: Scenario[] = [cannae, thermopylae, zama, carrhae, marathon, leuctra, plataea, issus, gaugamela];

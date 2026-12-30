import type { Scenario } from "../shared/types.ts";
import { alesia } from "./alesia.ts";
import { cannae } from "./cannae.ts";
import { carrhae } from "./carrhae.ts";
import { gaugamela } from "./gaugamela.ts";
import { hydaspes } from "./hydaspes.ts";
import { issus } from "./issus.ts";
import { leuctra } from "./leuctra.ts";
import { marathon } from "./marathon.ts";
import { pharsalus } from "./pharsalus.ts";
import { plataea } from "./plataea.ts";
import { pydna } from "./pydna.ts";
import { teutoburg } from "./teutoburg.ts";
import { thermopylae } from "./thermopylae.ts";
import { trasimene } from "./trasimene.ts";
import { trebia } from "./trebia.ts";
import { zama } from "./zama.ts";

/** The battles a player is offered, in this order: on the atlas, against a friend, and for the armies of battles of one's own. */
export const battles: Scenario[] = [cannae, thermopylae, carrhae, pydna, marathon, trebia, zama, gaugamela, pharsalus, trasimene, plataea, issus, leuctra, alesia, teutoburg, hydaspes];
/** Those that are joined but still have something a player would call odd. They open only by their address, such as #pharsalus. */
const coming: Scenario[] = [];
export const every: Scenario[] = [...battles, ...coming];

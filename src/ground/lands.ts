import type { Land } from "./land.ts";
import { cannae } from "./lands/cannae.ts";
import { carrhae } from "./lands/carrhae.ts";
import { thermopylae } from "./lands/thermopylae.ts";
import { zama } from "./lands/zama.ts";

export type LandName = "cannae" | "thermopylae" | "carrhae" | "zama";
export const LANDS: Record<LandName, Land> = { cannae, thermopylae, carrhae, zama };

import type { Land } from "./land.ts";
import { cannae } from "./lands/cannae.ts";
import { carrhae } from "./lands/carrhae.ts";
import { gaugamela } from "./lands/gaugamela.ts";
import { thermopylae } from "./lands/thermopylae.ts";

export type LandName = "cannae" | "thermopylae" | "carrhae" | "gaugamela";
export const LANDS: Record<LandName, Land> = { cannae, thermopylae, carrhae, gaugamela };

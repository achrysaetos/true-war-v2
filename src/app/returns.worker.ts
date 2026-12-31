import type { Plan, Scenario } from "../shared/types.ts";
import { beaters } from "./beaters.ts";

/** Tries a winning plan against all others of the enemy's beside the page, while the battle is watched. */
onmessage = ({ data }: MessageEvent<{ scenarios: Scenario[]; plan: Plan }>) => postMessage(beaters(data.scenarios, data.plan));

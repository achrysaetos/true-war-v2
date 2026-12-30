import { PLAIN, type Place } from "./place.ts";

/** A file in places/ gives the battle of the same name its country. */
const PLACES = import.meta.glob<Place>("./places/*.ts", { eager: true, import: "default" });
/** A battle of the player's own is called after the ground it stands on, as "cannae~" and more. */
export const placeOf = (id: string): Place => PLACES[`./places/${id.split("~")[0]}.ts`] ?? PLAIN;

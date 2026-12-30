import type { LandName } from "../../ground/lands.ts";
import { PLAIN, type Place } from "./place.ts";

/** A file in places/ says how the land of the same name looks. */
const PLACES = import.meta.glob<Place>("./places/*.ts", { eager: true, import: "default" });
export const placeOf = (land: LandName | undefined): Place => PLACES[`./places/${land}.ts`] ?? PLAIN;

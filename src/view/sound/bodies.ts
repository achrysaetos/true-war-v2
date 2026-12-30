import { mounted } from "../../shared/formation.ts";
import type { Unit } from "../../shared/types.ts";

/** What a unit goes on, as far as it is heard. */
export type Body = "foot" | "horse" | "camel" | "elephant" | "chariot" | "cart" | "engine";
export type Weapon = "javelin" | "sling" | "arrow" | "bolt";

export function bodyOf({ kind, people }: Pick<Unit, "kind" | "people">): Body {
  if (kind === "elephants") return "elephant";
  if (kind === "chariots" || people.startsWith("indian-chariot")) return "chariot";
  if (kind === "camels") return "camel";
  if (kind === "engines") return "engine";
  if (kind === "baggage") return "cart";
  return mounted(kind) ? "horse" : "foot";
}
export const hoofed = (body: Body) => body === "horse" || body === "chariot" || body === "camel";

/** What it shoots, if it shoots. */
export function weaponOf({ kind, people }: Pick<Unit, "kind" | "people">): Weapon {
  if (kind === "engines") return "bolt";
  if (kind === "bowmen" || kind === "horseArcher" || /archer|bowman|mardian|cretan|chariot/.test(people)) return "arrow";
  return /balearic|slinger/.test(people) ? "sling" : "javelin";
}

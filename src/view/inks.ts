import type { Scenario, Side } from "../shared/types.ts";
import { DRESS } from "./dress.ts";
import { dressFor } from "./people.ts";

/** The inks of maps and names, and how blue the paint of soldiers is against how red. */
const WOAD = "#2c4f93", MADDER = "#a5352b";
const blueness = (paint: string): number => parseInt(paint.slice(5, 7), 16) - parseInt(paint.slice(1, 3), 16);

/** The ink in which each army is written: that of the colors its own soldiers wear, whichever side the player leads. */
export function inksOf(scenario: Scenario): [string, string] {
  const [one, two] = ([0, 1] as Side[]).map((side) => {
    const units = scenario.units.filter((u) => u.side === side);
    return units.reduce((sum, u) => sum + u.men * blueness(DRESS[dressFor(u)].people ?? DRESS[dressFor(u)].shield), 0) / units.reduce((n, u) => n + u.men, 0);
  });
  return one >= two ? [WOAD, MADDER] : [MADDER, WOAD];
}

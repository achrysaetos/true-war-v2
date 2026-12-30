import { at, leuctra } from "./leuctra.ts";
import { drawer, type Trial } from "./trials.ts";

const draw = drawer(leuctra);
type Place = [x: number, y: number];
const way = (...places: Place[]) => ({ path: places.map((p) => at(...p)) });
export const groups: [string, RegExp][] = [["all", /./], ["column", /thebans|band/], ["horse", /horse/], ["right", /near|far/]];
const stays = way();
export const trials: Trial[] = [
  { name: "Epaminondas's plan", wins: true, plan: draw({}) },
  { name: "Everyone straight ahead", wins: false, plan: draw({ near: way([171, -190]), far: way([25, -190]) }) },
  { name: "Nobody moves", wins: false, plan: draw({ horse: stays, thebans: stays, band: stays, near: stays, far: stays }) },
  { name: "The right stands", wins: null, plan: draw({ near: stays, far: stays }) },
  { name: "The band waits behind", wins: null, plan: draw({ band: { at: at(336, 220), ...way([400, 130]) } }) },
  { name: "The horse stays", wins: null, plan: draw({ horse: { at: at(420, 160), ...stays } }) },
];

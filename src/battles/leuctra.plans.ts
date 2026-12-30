import { at, leuctra } from "./leuctra.ts";
import { drawer, type Trial } from "./trials.ts";

const draw = drawer(leuctra);
type Place = [x: number, y: number];
const way = (...places: Place[]) => ({ path: places.map((p) => at(...p)) });
export const groups: [string, RegExp][] = [["all", /./], ["column", /thebans|band/], ["horse", /horse/], ["right", /near|far/]];
const stays = way();
export const trials: Trial[] = [
  { name: "Epaminondas's plan", wins: true, plan: draw({}) },
  { name: "The right draws back before the enemy", wins: null, plan: draw({ near: way([200, 480]), far: way([88, 480]) }) },
  { name: "The horse attacks first", wins: null, plan: draw({ horse: { at: at(250, 70), ...way([250, -20], [430, 60]) } }) },
  { name: "The band stays back to guard the column", wins: null, plan: draw({ band: { at: at(385, 175), ...way([370, 40]) } }) },
  { name: "The column aims beside the king", wins: null, plan: draw({ thebans: way([330, -190]) }) },
  { name: "Everyone straight ahead", wins: false, plan: draw({ horse: { at: at(250, 70), ...way([250, -90]) }, near: { at: at(171, 165), ...way([171, -190]) }, far: { at: at(25, 205), ...way([25, -190]) }, band: { at: at(336, 124), ...way([336, -190]) }, thebans: way([281, -190]) }) },
  { name: "Nobody moves", wins: false, plan: draw({ horse: stays, thebans: stays, band: stays, near: stays, far: stays }) },
  { name: "The right attacks and the column stays", wins: false, plan: draw({ thebans: stays, band: stays, near: way([171, -190]), far: way([25, -190]) }) },
];

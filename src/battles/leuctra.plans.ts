import { at, leuctra } from "./leuctra.ts";
import { drawer, type Trial } from "./trials.ts";

const draw = drawer(leuctra);
type Place = [x: number, y: number];
const way = (...places: Place[]) => ({ path: places.map((p) => at(...p)) });
export const groups: [string, RegExp][] = [["all", /./], ["column", /thebans|band/], ["horse", /horse/], ["right", /near|far/]];
const stays = way();
export const trials: Trial[] = [
  { name: "Epaminondas's plan", wins: true, plan: draw({}) },
  { name: "The right hangs far back", wins: null, plan: draw({ near: { at: at(161, 365), ...stays }, far: { at: at(-5, 420), ...stays } }) },
  { name: "The horse waits on the left", wins: null, plan: draw({ horse: { at: at(420, 60), ...stays } }) },
  { name: "The band stays back to guard the column", wins: null, plan: draw({ band: { at: at(385, 175), ...way([370, 40]) } }) },
  { name: "The column aims beside the king", wins: null, plan: draw({ thebans: way([330, -190]) }) },
  { name: "Everyone straight ahead", wins: null, plan: draw({ horse: { at: at(250, 70), ...way([250, -90]) }, near: { at: at(171, 165), ...way([171, -190]) }, far: { at: at(25, 205), ...way([25, -190]) }, band: { at: at(336, 124), ...way([336, -190]) }, thebans: way([281, -190]) }) },
  { name: "The column goes for the allies at the other end", wins: false, plan: draw({ thebans: way([-100, -60], [-200, -190]), band: way([-60, -60], [-120, -190]) }) },
  { name: "The column and the right change places", wins: false, plan: draw({ thebans: { at: at(25, 130), ...way([25, -190]) }, band: { at: at(80, 124), ...way([80, -190]) }, near: { at: at(171, 200), ...stays }, far: { at: at(330, 200), ...stays } }) },
  { name: "Everyone at the middle of the enemy line", wins: false, plan: draw({ horse: { at: at(420, 60), ...way([200, -190]) }, thebans: way([100, -190]), band: way([150, -190]), near: way([30, -190]), far: way([-60, -190]) }) },
  { name: "Everyone waits at the back", wins: false, plan: draw({ horse: { at: at(420, 420), ...stays }, thebans: { at: at(281, 400), ...stays }, band: { at: at(358, 400), ...stays }, near: { at: at(161, 400), ...stays }, far: { at: at(-5, 400), ...stays } }) },
  { name: "Nobody moves", wins: null, plan: draw({ horse: stays, thebans: stays, band: stays, near: stays, far: stays }) },
  { name: "The right attacks and the column stays", wins: null, plan: draw({ thebans: stays, band: stays, near: { at: at(171, 165), ...way([171, -190]) }, far: { at: at(25, 205), ...way([25, -190]) } }) },
];

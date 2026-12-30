import { at, leuctra } from "./leuctra.ts";
import { drawer, redrawn, type Trial } from "./trials.ts";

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
  { name: "The column goes for the allies at the other end", wins: null, plan: draw({ thebans: way([-100, -60], [-200, -190]), band: way([-60, -60], [-120, -190]) }) },
  { name: "The column and the right change places", wins: false, plan: draw({ thebans: { at: at(25, 130), ...way([25, -190]) }, band: { at: at(80, 124), ...way([80, -190]) }, near: { at: at(171, 200), ...stays }, far: { at: at(330, 200), ...stays } }) },
  { name: "Everyone at the middle of the enemy line", wins: false, plan: draw({ horse: { at: at(420, 60), ...way([200, -190]) }, thebans: way([100, -190]), band: way([150, -190]), near: way([30, -190]), far: way([-60, -190]) }) },
  { name: "Everyone waits at the back", wins: null, plan: draw({ horse: { at: at(480, 420), ...stays }, thebans: { at: at(281, 400), ...stays }, band: { at: at(360, 400), ...stays }, near: { at: at(161, 400), ...stays }, far: { at: at(-5, 400), ...stays } }) },
  { name: "Nobody moves", wins: false, plan: draw({ horse: stays, thebans: stays, band: stays, near: stays, far: stays }) },
  { name: "The right attacks and the column stays", wins: null, plan: draw({ thebans: stays, band: stays, near: { at: at(171, 165), ...way([171, -190]) }, far: { at: at(25, 205), ...way([25, -190]) } }) },
];

const sparta = redrawn(leuctra), stay = () => ({});
const to = (...places: Place[]) => () => way(...places);
/** For a player who leads Sparta against the deep column. */
export const others: Trial[] = [
  { name: "Cleombrotus's plan", wins: false, plan: sparta({}) },
  { name: "The king stands and the allies come round", wins: null, plan: sparta({ king: stay, morai: stay, "first-mora": stay, "allies-right-2": to([75, 60], [200, 130]), "allies-right-1": to([-50, 130], [150, 230]) }) },
  { name: "The king's wing gives ground before the column", wins: true, plan: sparta({ king: to([254, -400]), "first-mora": to([308, -400]), morai: to([181, -400]), "allies-right-1": to([-50, 150]), "allies-right-2": to([75, 150]), "allies-left-1": to([-302, 250], [-50, 350]), "allies-left-2": to([-176, 200], [50, 330]) }) },
  { name: "The king goes over to the middle", wins: null, plan: sparta({ king: () => ({ at: at(-80, -260), ...stays }) }) },
  { name: "The allies attack the hanging right", wins: null, plan: sparta({ "allies-right-1": to([-50, 260]), "allies-right-2": to([75, 200]), "allies-left-1": to([-300, 260], [-60, 330]), "allies-left-2": to([-175, 240], [0, 330]) }) },
  { name: "The first regiment goes straight in", wins: null, plan: sparta({ "first-mora": to([320, 130]) }) },
  { name: "Nobody moves", wins: false, plan: sparta({ "": stay }) },
  { name: "Only the king attacks", wins: null, plan: sparta({ "": stay, king: to([260, 130]) }) },
  { name: "The regiments attack, the allies stand", wins: null, plan: sparta({ "": stay, "laconian-horse": to([250, 60]), king: to([260, 130]), morai: to([186, 130]), "first-mora": to([320, 130]) }) },
  { name: "The king and the first regiment attack", wins: null, plan: sparta({ "": stay, king: to([260, 130]), "first-mora": to([400, -60], [420, 80], [330, 110]) }) },
  { name: "Nobody moves but the horse", wins: null, plan: sparta({ "": stay, "laconian-horse": to([250, 60]) }) },
  { name: "The king waits, the others draw round him", wins: null, plan: sparta({ "": stay, "allies-right-2": to([75, -120]), "allies-right-1": to([-50, -120]), "allied-horse": to([-420, 200], [-200, 380], [30, 330]) }) },
  { name: "Everybody stands, the allied horse rides round", wins: null, plan: sparta({ "": stay, "allied-horse": to([-420, 200], [-200, 480], [150, 330]) }) },
];

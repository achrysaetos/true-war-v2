import { at, plataea } from "./plataea.ts";
import { drawer, redrawn, type Trial } from "./trials.ts";

const draw = drawer(plataea);
type Place = [x: number, y: number];
const way = (...places: Place[]) => ({ path: places.map((p) => at(...p)) });
export const groups: [string, RegExp][] = [["all", /./], ["Spartans", /tegeans|perioikoi|spartans|amompharetus|helots/], ["Athenians", /athenians|archers/], ["others", /corinthians|megarians/]];
const everyone = plataea.armies[0].plan.map((o) => o.unit);
export const trials: Trial[] = [
  { name: "Pausanias's plan", wins: true, plan: draw({}) },
  { name: "Charge at once", wins: null, plan: draw({ tegeans: way([490, -700]), perioikoi: way([593, -700]), spartans: way([735, -700]), amompharetus: way([735, -700]) }) },
  { name: "Helots round the end", wins: null, plan: draw({ "helots-west": way([330, -1090], [360, -1000]) }) },
  { name: "Only the Athenians come", wins: null, plan: draw({ "corinthians-left": way(), "corinthians-right": way(), megarians: way() }) },
  { name: "The Spartans fall back toward the others", wins: null, plan: draw(Object.fromEntries((["tegeans", "perioikoi", "spartans", "amompharetus", "helots-west", "helots-east"] as const).map((id, i) => [id, way([[330, -1240], [420, -1240], [540, -1240], [620, -1240], [380, -1290], [540, -1290]][i] as Place)]))) },
  { name: "Megara marches to the Spartans too", wins: null, plan: draw({ megarians: way([-300, -1100], [300, -1050]) }) },
  { name: "The Athenians alone go for the Thebans, the Spartans wait", wins: null, plan: draw({ "athenians-left": way([-240, -50]), "athenians-right": way([-240, -50]), archers: way(), "corinthians-left": way(), "corinthians-right": way(), megarians: way() }) },
  { name: "Only the Spartans charge, a mile from help", wins: false, plan: draw({ ...Object.fromEntries(everyone.map((id) => [id, way()])), spartans: way([735, -400]), amompharetus: way([735, -640]) }) },
  { name: "The helots stand in front", wins: null, plan: draw({ "helots-west": { at: at(520, -1000), ...way() }, "helots-east": { at: at(690, -1000), ...way() }, amompharetus: { at: at(860, -1120), ...way() } }) },
  { name: "Everybody marches off to the temple", wins: false, plan: draw(Object.fromEntries(everyone.map((id, i) => [id, way([-1200 + (i % 4) * 110, -1330 + Math.floor(i / 4) * 60])]))) },
  { name: "Nobody moves", wins: null, plan: draw(Object.fromEntries(everyone.map((id) => [id, way()]))) },
  { name: "The others stay away", wins: null, plan: draw({ "athenians-left": way(), "athenians-right": way(), archers: way(), "corinthians-left": way(), "corinthians-right": way(), megarians: way() }) },
];

const persia = redrawn(plataea), stay = () => ({});
const to = (...places: Place[]) => () => way(...places);
/** For a player who leads Persia against the scattered Greeks. */
export const others: Trial[] = [
  { name: "Mardonius's plan", wins: false, plan: persia({}) },
  { name: "Artabazus must fight", wins: null, plan: persia({ artabazus: to([180, -420], [250, -1000]) }) },
  { name: "The Persians wait for the Medes", wins: null, plan: persia({ persians: stay, picked: stay }) },
  { name: "The Medes come up beside the Persians", wins: null, plan: persia({ "medes-left": to([250, -700], [400, -1010]), "medes-right": to([150, -700], [300, -1010]) }) },
  { name: "All the Greeks of the King at the Athenians", wins: null, plan: persia({ thebans: to([-350, -520], [0, -800]), northerners: to([-430, -300], [-100, -800]), "theban-horse": to([-640, -400], [-300, -850]) }) },
  { name: "Mardonius stays behind his lines", wins: null, plan: persia({ picked: to([628, -800]) }) },
  { name: "Only the horse goes", wins: false, plan: persia({ "": stay, "persian-horse": to([770, -790], [960, -900]), "saka-horse": to([700, -760], [900, -800]) }) },
  { name: "Nobody moves", wins: null, plan: persia({ "": stay }) },
  { name: "Everybody but the Persians at the Athenians", wins: null, plan: persia({ thebans: to([-350, -520], [0, -800]), northerners: to([-430, -300], [-100, -800]), "theban-horse": to([-640, -400], [-300, -850]), "medes-left": to([100, -500], [0, -850]), "medes-right": to([0, -400], [-100, -750]) }) },
  { name: "The Persians wait while the Athenians are beaten", wins: true, plan: persia({ persians: stay, picked: stay, thebans: to([-350, -520], [0, -800]), northerners: to([-430, -300], [-100, -800]), "theban-horse": to([-640, -400], [-300, -850]), "medes-left": to([100, -500], [0, -850]), "medes-right": to([0, -400], [-100, -750]) }) },
  { name: "The Greeks of the King at the Athenians, Artabazus too", wins: null, plan: persia({ thebans: to([-350, -520], [0, -800]), northerners: to([-430, -300], [-100, -800]), "theban-horse": to([-640, -400], [-300, -850]), artabazus: to([180, -420], [250, -1000]) }) },
  { name: "The Greeks of the King at the Athenians, Mardonius behind his lines", wins: null, plan: persia({ picked: to([628, -800]), thebans: to([-350, -520], [0, -800]), northerners: to([-430, -300], [-100, -800]), "theban-horse": to([-640, -400], [-300, -850]) }) },
  { name: "The Persians come up slowly while the Athenians are beaten", wins: true, plan: persia({ "persians-west": to([420, -700]), "persians-east": to([660, -700]), picked: to([540, -560]), thebans: to([-350, -520], [0, -800]), northerners: to([-430, -300], [-100, -800]), "theban-horse": to([-640, -400], [-300, -850]), "medes-left": to([100, -500], [0, -850]), "medes-right": to([0, -500], [-150, -850]) }) },
  { name: "The Persians draw back while the Athenians are beaten", wins: true, plan: persia({ "persians-west": to([505, -200]), "persians-east": to([751, -200]), picked: to([628, -100]), thebans: to([-350, -520], [0, -800]), northerners: to([-430, -300], [-100, -800]), "theban-horse": to([-640, -400], [-300, -850]), "medes-left": to([100, -500], [0, -850]), "medes-right": to([0, -500], [-150, -850]) }) },
];

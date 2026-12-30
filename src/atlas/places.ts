import { name, type BattlePlace, type Name } from "./place.ts";

/** Every file in battles/ is a place on the atlas. */
export const PLACES: BattlePlace[] = Object.values(import.meta.glob<BattlePlace>("./battles/*.ts", { eager: true, import: "default" }));

/** Names every battle shares. One that only matters near a battle belongs in its own file. */
export const NAMES: Name[] = [
  name("Mare Internum", "sea", [60, 9], [14.2, 34.9], [18.5, 34.3], [23, 33.9], [27.5, 34.0]),
  name("Mare Hadriaticum", "sea", [40, 6], [13.4, 44.4], [15.4, 43.1], [17.6, 41.9], [18.9, 40.9]),
  name("Mare Tyrrhenum", "sea", [40, 6], [9.9, 39.4], [11.6, 39.75], [13.4, 39.6], [14.9, 39.1]),
  name("Pontus Euxinus", "sea", [60, 9], [30.2, 43.0], [33.5, 43.5], [37.2, 43.2]),
  name("Mare Aegaeum", "sea", [20, 5], [24.4, 39.3], [25.0, 38.3], [25.3, 37.2]),
  name("Hispania", "land", [60, 9], [-5.6, 40.2], [-1.6, 40.6]),
  name("Gallia", "land", [60, 9], [0.6, 46.5], [4.4, 46.3]),
  name("Numidia", "land", [60, 9], [3.0, 35.4], [8.2, 35.7]),
  name("Macedonia", "land", [40, 9], [20.6, 41.35], [23.8, 41.5]),
  name("Asia", "land", [60, 9], [29.4, 39.4], [33.0, 39.6]),
  name("Syria", "land", [60, 9], [36.9, 34.6], [39.2, 34.8]),
  name("Mesopotamia", "land", [16, 5], [39.6, 36.15], [41.4, 35.9]),
  name("Aegyptus", "land", [60, 9], [28.3, 28.6], [31.6, 28.4]),
  name("Apulia", "land", [6, 1.1], [15.4, 41.45], [16.9, 40.85]),
  name("Samnium", "land", [6, 1.1], [14.1, 41.6], [14.9, 41.25]),
  name("Locris", "land", [6, 1.1], [22.6, 38.66], [23.1, 38.55]),
  name("Thessalia", "land", [9, 1.5], [21.9, 39.55], [22.6, 39.5]),
  name("Roma", "town", [60, 1], [12.48, 41.89]),
  name("Carthago", "town", [60, 1], [10.32, 36.85]),
  name("Syracusae", "town", [40, 1], [15.29, 37.07]),
  name("Massilia", "town", [40, 1], [5.37, 43.3]),
  name("Athenae", "town", [40, 1], [23.73, 37.97]),
  name("Alexandria", "town", [60, 1], [29.9, 31.2]),
  name("Capua", "town", [9, 0.6], [14.25, 41.08]),
  name("Tarentum", "town", [12, 0.6], [17.23, 40.47]),
  name("Venusia", "town", [6, 0.4], [15.82, 40.96]),
  name("Canusium", "town", [6, 0.14], [16.067, 41.222]),
  name("Arpi", "town", [6, 0.4], [15.6, 41.53]),
  name("Aufidus", "sea", [1.6, 0.1], [15.9, 41.215], [15.97, 41.25], [16.05, 41.285]),
  name("Delphi", "town", [9, 0.6], [22.5, 38.48]),
  name("Edessa", "town", [9, 0.4], [38.79, 37.16]),
  ...PLACES.flatMap((p) => p.names ?? []),
];

import { dyed, wears } from "./dye.ts";

/** Who wears what. Hue says who a man is; nothing else in the picture may use it. One line to a kind of soldier. */
export interface Dress {
  /** Names in figures.json. */
  figures: string[];
  /** His people's officers, bearers and trumpeters look like the rest of them. */
  alike?: boolean;
  /** Who leads them, where that is not the usual figure of their side: Romans fought on both sides at Pharsalus. */
  officer?: string;
  /** 0 bridled and saddled, 1 bare, 2 in armour, 3 a loaded camel. */
  horse?: 0 | 1 | 2 | 3;
  weapon: number;
  /** Tall body shield that hangs in front rather than being held out. */
  long: boolean;
  missile: boolean;
  shield: string;
  /** His people's color seen from above, where his shield shows wicker or bronze up close. */
  people?: string;
  mark: string;
  cloth: string;
  /** How far cloth varies between men, 0 to 1. */
  vary: number;
  cloth2: string;
  plume?: string;
  skin: string;
  skinVary: number;
  hair: string;
  device: 0 | 1 | 2 | 3 | 4 | 5;
  /** Woven patterns on the tunic. */
  woven?: boolean;
  /** His missile weapon is a bow, held in the shield hand. */
  bow?: boolean;
  hem?: boolean;
  checks?: boolean;
}
export const CUTTER = 2;
const SWORD = 0;
export const SPEAR = 1, SLING = 3, LANCE = 9;
export const POLE = 5, HORN = 6, CARNYX = 7;

const WORN: Record<string, Dress> = {
  legionary: { figures: ["legionary"], weapon: SWORD, long: true, missile: true, shield: "#b0372b", mark: "#eedfbe", cloth: "#a8483a", vary: 0.9, cloth2: "#8c3a30", plume: "#2e2230", skin: "#cf9b76", skinVary: 0.8, hair: "#3a271c", device: 0 },
  triarius: { figures: ["triarius"], weapon: SPEAR, long: true, missile: false, shield: "#7a1f22", mark: "#e6cf9e", cloth: "#8a4038", vary: 0.8, cloth2: "#6f2a2a", plume: "#6d1b1e", skin: "#c69170", skinVary: 0.8, hair: "#5b4b40", device: 0 },
  veles: { figures: ["veles"], weapon: SWORD, long: false, missile: true, shield: "#c9745c", mark: "#f0e2c6", cloth: "#c39a84", vary: 0.9, cloth2: "#a8553f", skin: "#d09c78", skinVary: 0.7, hair: "#3d2a1d", device: 0 },
  "roman-horse": { figures: ["roman_rider"], horse: 0, weapon: SPEAR, long: false, missile: false, shield: "#9c2a25", mark: "#eedfbe", cloth: "#a34a3c", vary: 0.7, cloth2: "#7d2422", plume: "#e9e0cd", skin: "#cf9b76", skinVary: 0.7, hair: "#3a271c", device: 0 },
  "allied-horse": { figures: ["roman_rider"], horse: 0, weapon: SPEAR, long: false, missile: false, shield: "#b0503a", mark: "#f1e3c4", cloth: "#b98c74", vary: 0.7, cloth2: "#94402f", plume: "#33242a", skin: "#cc9671", skinVary: 0.7, hair: "#33231a", device: 0 },
  gaul: { figures: ["gaul"], weapon: CUTTER, long: true, missile: false, shield: "#2b4e92", mark: "#e8c56c", cloth: "#5b6d99", vary: 0.9, cloth2: "#5a6488", skin: "#e2b493", skinVary: 0.45, hair: "#c08a4c", device: 1, checks: true },
  iberian: { figures: ["iberian"], weapon: CUTTER, long: false, missile: true, shield: "#3f8a98", mark: "#f2ead8", cloth: "#ece5d6", vary: 0.35, cloth2: "#7c2f4c", skin: "#c48f68", skinVary: 0.8, hair: "#241a16", device: 2, hem: true },
  libyan: { figures: ["libyan"], weapon: SWORD, long: true, missile: false, shield: "#4a3273", mark: "#dcc27a", cloth: "#6a5688", vary: 0.7, cloth2: "#3f2a5e", plume: "#3a2a55", skin: "#a87650", skinVary: 0.9, hair: "#1f1714", device: 3 },
  balearic: { figures: ["light"], weapon: SLING, long: false, missile: true, shield: "#7f8cc0", mark: "#f0ead8", cloth: "#b9bfd8", vary: 0.7, cloth2: "#6d79ae", skin: "#bf8a62", skinVary: 0.8, hair: "#2b1f19", device: 2 },
  spearman: { figures: ["javelinman"], weapon: SWORD, long: false, missile: true, shield: "#7f8cc0", mark: "#f0ead8", cloth: "#c2bfc9", vary: 0.7, cloth2: "#6d79ae", skin: "#a97952", skinVary: 0.9, hair: "#201815", device: 3 },
  "punic-horse": { figures: ["gaul_rider"], horse: 0, weapon: SPEAR, long: true, missile: false, shield: "#28437f", mark: "#e3c471", cloth: "#5c6da0", vary: 0.9, cloth2: "#3a4d84", plume: "#c8a34f", skin: "#d8a683", skinVary: 0.7, hair: "#9a6b3e", device: 1, checks: true },
  numidian: { figures: ["numidian_rider"], horse: 1, weapon: SWORD, long: false, missile: true, shield: "#37898f", mark: "#efe6cf", cloth: "#d9dcd0", vary: 0.4, cloth2: "#2f6f76", skin: "#8c5f41", skinVary: 0.8, hair: "#1a1412", device: 3 },
  // Greeks: bronze and crimson
  spartan: { figures: ["spartan"], weapon: SPEAR, long: false, missile: false, shield: "#b98a3e", people: "#96231f", mark: "#8f1f22", cloth: "#9c2a25", vary: 0.25, cloth2: "#7a1f22", plume: "#6d1b1e", skin: "#c18a63", skinVary: 0.8, hair: "#2b1d16", device: 4, alike: true },
  thespian: { figures: ["hoplite"], weapon: SPEAR, long: false, missile: false, shield: "#a87a35", people: "#ad4238", mark: "#2e2230", cloth: "#b98c74", vary: 0.8, cloth2: "#94402f", plume: "#e9e0cd", skin: "#c18a63", skinVary: 0.8, hair: "#2b1d16", device: 4, alike: true },
  theban: { figures: ["hoplite"], weapon: SPEAR, long: false, missile: false, shield: "#8f5a2c", people: "#7f2a33", mark: "#eedfbe", cloth: "#a8644a", vary: 0.8, cloth2: "#7d3a2a", plume: "#33242a", skin: "#c18a63", skinVary: 0.8, hair: "#2b1d16", device: 4, alike: true },
  hoplite: { figures: ["hoplite"], weapon: SPEAR, long: false, missile: false, shield: "#b0713a", people: "#bd5a50", mark: "#f1e3c4", cloth: "#c39a84", vary: 0.9, cloth2: "#a8553f", plume: "#2e2230", skin: "#c18a63", skinVary: 0.8, hair: "#2b1d16", device: 4, alike: true },
  helot: { figures: ["helot"], weapon: SWORD, long: false, missile: true, shield: "#a0694a", people: "#cf8a72", mark: "#d9bf98", cloth: "#a5836a", vary: 0.9, cloth2: "#7a4a36", skin: "#b9815a", skinVary: 0.8, hair: "#2b1d16", device: 0, alike: true },
  // Persians: blues and saffron, wicker and cloth
  mede: { figures: ["persian"], weapon: SPEAR, long: true, missile: true, shield: "#c9a86a", people: "#4468a8", mark: "#2f4f8a", cloth: "#4a6aa5", vary: 0.9, cloth2: "#c98f2f", skin: "#b07a54", skinVary: 0.8, hair: "#1f1613", device: 5, hem: true, woven: true, bow: true, alike: true },
  cissian: { figures: ["cissian"], weapon: SPEAR, long: true, missile: true, shield: "#c2a573", people: "#4d93a0", mark: "#3f7f92", cloth: "#5c93a8", vary: 0.9, cloth2: "#b98238", skin: "#b07a54", skinVary: 0.8, hair: "#1f1613", device: 5, hem: true, woven: true, bow: true, alike: true },
  persian: { figures: ["persian"], weapon: SPEAR, long: true, missile: true, shield: "#cfa95c", people: "#2f4c90", mark: "#2b3f7d", cloth: "#34508f", vary: 0.8, cloth2: "#d9a036", skin: "#b07a54", skinVary: 0.8, hair: "#1f1613", device: 5, hem: true, woven: true, bow: true, alike: true },
  immortal: { figures: ["persian"], weapon: SPEAR, long: true, missile: true, shield: "#d8ae52", people: "#2a2f6e", mark: "#2a2f6e", cloth: "#2f3f86", vary: 0.5, cloth2: "#e0a22e", skin: "#b07a54", skinVary: 0.8, hair: "#1f1613", device: 5, hem: true, woven: true, bow: true, alike: true },
  saka: { figures: ["saka"], weapon: CUTTER, long: false, missile: true, shield: "#6f7fae", mark: "#d9a036", cloth: "#7282b4", vary: 0.8, cloth2: "#8a6a3a", skin: "#b07a54", skinVary: 0.8, hair: "#1f1613", device: 1, hem: true, bow: true, alike: true },
  // The army of Crassus
  "legionary-53": { figures: ["legionary"], weapon: SWORD, long: true, missile: true, shield: "#b0372b", mark: "#eedfbe", cloth: "#a8483a", vary: 0.7, cloth2: "#8c3a30", plume: "#5a1c1c", skin: "#cf9b76", skinVary: 0.8, hair: "#3a271c", device: 0 },
  "light-foot-53": { figures: ["veles"], weapon: SWORD, long: false, missile: true, shield: "#c9745c", mark: "#f0e2c6", cloth: "#c39a84", vary: 0.9, cloth2: "#a8553f", skin: "#d09c78", skinVary: 0.9, hair: "#3d2a1d", device: 0 },
  "foot-archer-53": { figures: ["light"], weapon: SLING, long: false, missile: true, shield: "#b8652f", mark: "#f0e2c6", cloth: "#c98a5c", vary: 0.8, cloth2: "#94502a", skin: "#bf8a62", skinVary: 0.8, hair: "#241a14", device: 0 },
  "gallic-horse-53": { figures: ["gaul_rider"], horse: 0, weapon: SPEAR, long: true, missile: false, shield: "#842c4e", mark: "#e8cf9a", cloth: "#9a5a70", vary: 0.9, cloth2: "#6f2541", plume: "#e9e0cd", skin: "#e2b493", skinVary: 0.45, hair: "#c08a4c", device: 1, checks: true },
  "allied-horse-53": { figures: ["roman_rider"], horse: 0, weapon: SPEAR, long: false, missile: false, shield: "#b0503a", mark: "#f1e3c4", cloth: "#b98c74", vary: 0.7, cloth2: "#94402f", plume: "#33242a", skin: "#cc9671", skinVary: 0.8, hair: "#33231a", device: 0 },
  "german-noble": { figures: ["german_noble"], weapon: SPEAR, long: true, missile: true, shield: "#274a78", mark: "#e8c56c", cloth: "#4b6282", vary: 0.7, cloth2: "#2f3f5c", skin: "#e4b898", skinVary: 0.4, hair: "#a87440", device: 1, checks: true },
  // Parthians: blue coats over full trousers, and iron
  "horse-archer": { figures: ["horse_archer"], horse: 0, weapon: SWORD, long: false, missile: true, shield: "#2f6ca3", mark: "#efdcae", cloth: "#4f86b4", vary: 0.9, cloth2: "#b9a27a", skin: "#b98a63", skinVary: 0.7, hair: "#1c1512", device: 2, hem: true, woven: true, bow: true },
  cataphract: { figures: ["cataphract"], horse: 2, weapon: LANCE, long: false, missile: false, shield: "#1f2f5e", mark: "#d8b25a", cloth: "#33457c", vary: 0.4, cloth2: "#2b3f7d", plume: "#d8b25a", skin: "#b98a63", skinVary: 0.6, hair: "#1c1512", device: 2 },
  "arrow-camel": { figures: ["camel_driver"], horse: 3, weapon: SWORD, long: false, missile: false, shield: "#2f6ca3", mark: "#efdcae", cloth: "#c8b48a", vary: 0.7, cloth2: "#6d7f9c", skin: "#a87850", skinVary: 0.7, hair: "#1c1512", device: 2 },
  "roman-officer": { figures: ["officer"], weapon: SWORD, long: true, missile: false, shield: "#b0372b", mark: "#f4ead0", cloth: "#efe6d4", vary: 0.1, cloth2: "#8f1f22", plume: "#f2ece0", skin: "#cf9b76", skinVary: 0.6, hair: "#4a382b", device: 0 },
  "punic-officer": { figures: ["punic_officer"], weapon: SWORD, long: false, missile: false, shield: "#4a3273", mark: "#e6cb7e", cloth: "#efe6d4", vary: 0.1, cloth2: "#3b2a6b", plume: "#f2ece0", skin: "#b07f58", skinVary: 0.6, hair: "#1f1714", device: 3 },
};

/** Everyone in what he wore, and as `KIND~red` or `KIND~blue` in the other hue. */
export const DRESS: Record<string, Dress> = {
  ...WORN,
  ...Object.fromEntries(Object.entries(WORN).map(([kind, dress]) => { const hue = wears(dress) === "red" ? "blue" : "red"; return [`${kind}~${hue}`, dyed(dress, hue)]; })),
};

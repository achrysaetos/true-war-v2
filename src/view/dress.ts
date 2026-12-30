import { dyed, wears } from "./dye.ts";

/** Who wears what. Hue says who a man is; nothing else in the picture may use it. One line to a kind of soldier. */
export type Drives = "elephant" | "chariot" | "scythed chariot";
export interface Dress {
  /** Names in figures.json. */
  figures: string[];
  /** His people's officers, bearers and trumpeters look like the rest of them. */
  alike?: boolean;
  /** Who leads them, where that is not the usual figure of their side: Romans fought on both sides at Pharsalus. */
  officer?: string;
  /** 0 bridled and saddled, 1 bare, 2 in armour, 3 a loaded camel, 4 a loaded mule. */
  horse?: 0 | 1 | 2 | 3 | 4;
  /** What carries him, if it is no horse: he drives an elephant, or stands in a chariot behind its team. */
  drives?: Drives;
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
export const SPEAR = 1, SLING = 3, LANCE = 9, PIKE = 10;
export const POLE = 5, HORN = 6, CARNYX = 7;

export const DRESS: Record<string, Dress> = {
  legionary: { figures: ["legionary"], weapon: SWORD, long: true, missile: true, shield: "#b0372b", mark: "#eedfbe", cloth: "#a8483a", vary: 0.9, cloth2: "#8c3a30", plume: "#2e2230", skin: "#cf9b76", skinVary: 0.8, hair: "#3a271c", device: 0 },
  triarius: { figures: ["triarius"], weapon: SPEAR, long: true, missile: false, shield: "#7a1f22", mark: "#e6cf9e", cloth: "#8a4038", vary: 0.8, cloth2: "#6f2a2a", plume: "#6d1b1e", skin: "#c69170", skinVary: 0.8, hair: "#5b4b40", device: 0 },
  veles: { figures: ["veles"], weapon: SWORD, long: false, missile: true, shield: "#c9745c", mark: "#f0e2c6", cloth: "#c39a84", vary: 0.9, cloth2: "#a8553f", skin: "#d09c78", skinVary: 0.7, hair: "#3d2a1d", device: 0 },
  "roman-horse": { figures: ["roman_rider"], horse: 0, weapon: SPEAR, long: false, missile: false, shield: "#9c2a25", mark: "#eedfbe", cloth: "#a34a3c", vary: 0.7, cloth2: "#7d2422", plume: "#e9e0cd", skin: "#cf9b76", skinVary: 0.7, hair: "#3a271c", device: 0 },
  "allied-horse": { figures: ["roman_rider"], horse: 0, weapon: SPEAR, long: false, missile: false, shield: "#b0503a", mark: "#f1e3c4", cloth: "#b98c74", vary: 0.7, cloth2: "#94402f", plume: "#33242a", skin: "#cc9671", skinVary: 0.7, hair: "#33231a", device: 0 },
  // The army that landed in Africa, and the Numidians who came over to it
  "legionary-202": { figures: ["legionary"], weapon: SWORD, long: true, missile: true, shield: "#b0372b", mark: "#eedfbe", cloth: "#a34a36", vary: 0.9, cloth2: "#8c3a30", plume: "#2e2230", skin: "#c08a64", skinVary: 0.7, hair: "#3a271c", device: 0 },
  "italian-horse-202": { figures: ["roman_rider"], horse: 0, weapon: SPEAR, long: false, missile: false, shield: "#9c2a25", mark: "#eedfbe", cloth: "#a34a3c", vary: 0.8, cloth2: "#7d2422", plume: "#e9e0cd", skin: "#c08a64", skinVary: 0.7, hair: "#3a271c", device: 0 },
  "numidian-ally": { figures: ["numidian_rider"], horse: 1, weapon: SWORD, long: false, missile: true, shield: "#c4702f", mark: "#f4e6c8", cloth: "#e2d6c0", vary: 0.4, cloth2: "#a4562c", skin: "#8c5f41", skinVary: 0.8, hair: "#1a1412", device: 3 },
  "numidian-foot": { figures: ["javelinman"], weapon: SWORD, long: false, missile: true, shield: "#cf8a4a", mark: "#f4e6c8", cloth: "#e0d0b4", vary: 0.6, cloth2: "#a4562c", skin: "#8c5f41", skinVary: 0.8, hair: "#1a1412", device: 3 },
  gaul: { figures: ["gaul"], weapon: CUTTER, long: true, missile: false, shield: "#2b4e92", mark: "#e8c56c", cloth: "#5b6d99", vary: 0.9, cloth2: "#5a6488", skin: "#e2b493", skinVary: 0.45, hair: "#c08a4c", device: 1, checks: true },
  iberian: { figures: ["iberian"], weapon: CUTTER, long: false, missile: true, shield: "#3f8a98", mark: "#f2ead8", cloth: "#ece5d6", vary: 0.35, cloth2: "#7c2f4c", skin: "#c48f68", skinVary: 0.8, hair: "#241a16", device: 2, hem: true },
  libyan: { figures: ["libyan"], weapon: SWORD, long: true, missile: false, shield: "#4a3273", mark: "#dcc27a", cloth: "#6a5688", vary: 0.7, cloth2: "#3f2a5e", plume: "#3a2a55", skin: "#a87650", skinVary: 0.9, hair: "#1f1714", device: 3 },
  "libyan-218": { figures: ["libyan"], weapon: SPEAR, long: true, missile: false, shield: "#4a3273", mark: "#dcc27a", cloth: "#6a5688", vary: 0.7, cloth2: "#3f2a5e", plume: "#3a2a55", skin: "#a87650", skinVary: 0.9, hair: "#1f1714", device: 3 },
  balearic: { figures: ["light"], weapon: SLING, long: false, missile: true, shield: "#7f8cc0", mark: "#f0ead8", cloth: "#b9bfd8", vary: 0.7, cloth2: "#6d79ae", skin: "#bf8a62", skinVary: 0.8, hair: "#2b1f19", device: 2 },
  spearman: { figures: ["javelinman"], weapon: SWORD, long: false, missile: true, shield: "#7f8cc0", mark: "#f0ead8", cloth: "#c2bfc9", vary: 0.7, cloth2: "#6d79ae", skin: "#a97952", skinVary: 0.9, hair: "#201815", device: 3 },
  "punic-horse": { figures: ["gaul_rider"], horse: 0, weapon: SPEAR, long: true, missile: false, shield: "#28437f", mark: "#e3c471", cloth: "#5c6da0", vary: 0.9, cloth2: "#3a4d84", plume: "#c8a34f", skin: "#d8a683", skinVary: 0.7, hair: "#9a6b3e", device: 1, checks: true },
  numidian: { figures: ["numidian_rider"], horse: 1, weapon: SWORD, long: false, missile: true, shield: "#37898f", mark: "#efe6cf", cloth: "#d9dcd0", vary: 0.4, cloth2: "#2f6f76", skin: "#8c5f41", skinVary: 0.8, hair: "#1a1412", device: 3 },
  // Hannibal's last army: hired men, the levy of Africa, and the men who came home with him
  ligurian: { figures: ["iberian"], weapon: SWORD, long: true, missile: true, shield: "#3f73a0", mark: "#e6d8b0", cloth: "#8b9bab", vary: 0.9, cloth2: "#4f6480", skin: "#cf9b76", skinVary: 0.7, hair: "#4a3322", device: 1 },
  moor: { figures: ["javelinman"], weapon: SWORD, long: false, missile: true, shield: "#5f93a8", mark: "#efe6cf", cloth: "#d5dad2", vary: 0.6, cloth2: "#3f7f90", skin: "#8c5f41", skinVary: 0.8, hair: "#1a1412", device: 3 },
  "libyan-levy": { figures: ["libyan"], weapon: SPEAR, long: true, missile: false, shield: "#5d5a9a", mark: "#e2d3a4", cloth: "#8b86ac", vary: 0.9, cloth2: "#4d4a80", skin: "#a87650", skinVary: 0.9, hair: "#1f1714", device: 3 },
  "punic-citizen": { figures: ["hoplite"], weapon: SPEAR, long: false, missile: false, shield: "#33417f", mark: "#ecd9a0", cloth: "#e6dfd2", vary: 0.5, cloth2: "#3b4a8a", plume: "#f0e8d8", skin: "#b88a63", skinVary: 0.7, hair: "#1f1714", device: 3 },
  bruttian: { figures: ["libyan"], weapon: SWORD, long: true, missile: false, shield: "#46306f", mark: "#dcc27a", cloth: "#6a4a74", vary: 0.8, cloth2: "#3f2a5e", plume: "#3a2a55", skin: "#bd8860", skinVary: 0.8, hair: "#4a382b", device: 3 },
  "punic-citizen-horse": { figures: ["roman_rider"], horse: 0, weapon: SPEAR, long: false, missile: false, shield: "#33417f", mark: "#ecd9a0", cloth: "#cfcbd2", vary: 0.6, cloth2: "#3b4a8a", plume: "#f0e8d8", skin: "#b88a63", skinVary: 0.7, hair: "#1f1714", device: 3 },
  // Greeks: bronze and crimson
  spartan: { figures: ["spartan"], weapon: SPEAR, long: false, missile: false, shield: "#b98a3e", people: "#96231f", mark: "#8f1f22", cloth: "#9c2a25", vary: 0.25, cloth2: "#7a1f22", plume: "#6d1b1e", skin: "#c18a63", skinVary: 0.8, hair: "#2b1d16", device: 4, alike: true },
  "athenian-490": { figures: ["hoplite"], weapon: SPEAR, long: false, missile: false, shield: "#b8853c", people: "#b8402f", mark: "#f3ead6", cloth: "#e2cdb4", vary: 0.9, cloth2: "#a83a2e", plume: "#8f1f22", skin: "#c18a63", skinVary: 0.8, hair: "#2b1d16", device: 4, alike: true },
  "plataean-490": { figures: ["hoplite"], weapon: SPEAR, long: false, missile: false, shield: "#a87a35", people: "#c98a3a", mark: "#2e2230", cloth: "#d8b48c", vary: 0.8, cloth2: "#9a5a2c", plume: "#33242a", skin: "#c18a63", skinVary: 0.8, hair: "#2b1d16", device: 4, alike: true },
  thespian: { figures: ["hoplite"], weapon: SPEAR, long: false, missile: false, shield: "#a87a35", people: "#ad4238", mark: "#2e2230", cloth: "#b98c74", vary: 0.8, cloth2: "#94402f", plume: "#e9e0cd", skin: "#c18a63", skinVary: 0.8, hair: "#2b1d16", device: 4, alike: true },
  theban: { figures: ["hoplite"], weapon: SPEAR, long: false, missile: false, shield: "#8f5a2c", people: "#7f2a33", mark: "#eedfbe", cloth: "#a8644a", vary: 0.8, cloth2: "#7d3a2a", plume: "#33242a", skin: "#c18a63", skinVary: 0.8, hair: "#2b1d16", device: 4, alike: true },
  hoplite: { figures: ["hoplite"], weapon: SPEAR, long: false, missile: false, shield: "#b0713a", people: "#bd5a50", mark: "#f1e3c4", cloth: "#c39a84", vary: 0.9, cloth2: "#a8553f", plume: "#2e2230", skin: "#c18a63", skinVary: 0.8, hair: "#2b1d16", device: 4, alike: true },
  "perioikos-479": { figures: ["hoplite"], weapon: SPEAR, long: false, missile: false, shield: "#b0803a", people: "#b03328", mark: "#a03530", cloth: "#a83a30", vary: 0.5, cloth2: "#8a2c28", plume: "#2e2230", skin: "#c18a63", skinVary: 0.8, hair: "#2b1d16", device: 4, alike: true },
  "athenian-archer-479": { figures: ["archer"], weapon: SWORD, long: false, missile: true, shield: "#b8402f", people: "#b8402f", mark: "#f3ead6", cloth: "#e2cdb4", vary: 0.9, cloth2: "#a83a2e", skin: "#c18a63", skinVary: 0.8, hair: "#2b1d16", device: 0, bow: true, alike: true },
  // Greeks who fought for the Great King, in the blues of his side
  "theban-479": { figures: ["hoplite"], weapon: SPEAR, long: false, missile: false, shield: "#a87a35", people: "#2f5590", mark: "#23386e", cloth: "#4a6a9c", vary: 0.6, cloth2: "#2f4a7c", plume: "#e9e4d6", skin: "#c18a63", skinVary: 0.8, hair: "#2b1d16", device: 4, alike: true },
  "thessalian-479": { figures: ["hoplite"], weapon: SPEAR, long: false, missile: false, shield: "#a0733a", people: "#5a8aa8", mark: "#e8e2d0", cloth: "#8fa9b8", vary: 0.9, cloth2: "#4a7490", plume: "#33414a", skin: "#c18a63", skinVary: 0.8, hair: "#2b1d16", device: 4, alike: true },
  helot: { figures: ["helot"], weapon: SWORD, long: false, missile: true, shield: "#a0694a", people: "#cf8a72", mark: "#d9bf98", cloth: "#a5836a", vary: 0.9, cloth2: "#7a4a36", skin: "#b9815a", skinVary: 0.8, hair: "#2b1d16", device: 0, alike: true },
  // Leuctra. Sparta keeps its crimson. No writer gives the Thebans a color, so their blue is invented, to tell them apart.
  "spartiate-371": { figures: ["laconian"], weapon: SPEAR, long: false, missile: false, shield: "#b98a3e", people: "#8c1a1c", mark: "#8f1f22", cloth: "#9c2a25", vary: 0.2, cloth2: "#7a1f22", plume: "#6d1b1e", skin: "#c18a63", skinVary: 0.8, hair: "#2b1d16", device: 4, alike: true },
  "lacedaemonian-371": { figures: ["laconian"], weapon: SPEAR, long: false, missile: false, shield: "#b0803a", people: "#b03328", mark: "#a03530", cloth: "#a83a30", vary: 0.4, cloth2: "#8a2c28", skin: "#c18a63", skinVary: 0.8, hair: "#2b1d16", device: 4, alike: true },
  "peloponnesian-371": { figures: ["hoplite_371"], weapon: SPEAR, long: false, missile: false, shield: "#b0713a", people: "#c4705a", mark: "#f1e3c4", cloth: "#c8a48c", vary: 0.9, cloth2: "#a8553f", plume: "#2e2230", skin: "#c18a63", skinVary: 0.8, hair: "#2b1d16", device: 4, alike: true },
  "laconian-horse-371": { figures: ["companion"], horse: 0, weapon: SPEAR, long: false, missile: false, shield: "#8f1f22", mark: "#eedfbe", cloth: "#a83a30", vary: 0.4, cloth2: "#7a1f22", skin: "#c18a63", skinVary: 0.8, hair: "#2b1d16", device: 4, alike: true },
  "allied-horse-371": { figures: ["companion"], horse: 0, weapon: SPEAR, long: false, missile: false, shield: "#bd5a50", mark: "#f1e3c4", cloth: "#d2ab92", vary: 0.7, cloth2: "#a8553f", plume: "#2e2230", skin: "#c18a63", skinVary: 0.8, hair: "#2b1d16", device: 4, alike: true },
  "peltast-371": { figures: ["javelinman"], weapon: SWORD, long: false, missile: true, shield: "#cf8a6a", mark: "#f0e2c6", cloth: "#cda58c", vary: 0.9, cloth2: "#a8604a", skin: "#c18a63", skinVary: 0.8, hair: "#2b1d16", device: 0, alike: true },
  "hired-peltast-371": { figures: ["javelinman"], weapon: SWORD, long: false, missile: true, shield: "#a8563c", mark: "#f0e2c6", cloth: "#b07a60", vary: 0.9, cloth2: "#7d3a2a", skin: "#b9815a", skinVary: 0.8, hair: "#2b1d16", device: 1, alike: true },
  "theban-371": { figures: ["hoplite_371"], weapon: SPEAR, long: false, missile: false, shield: "#a87a35", people: "#2f5590", mark: "#23386e", cloth: "#4a6a9c", vary: 0.6, cloth2: "#2f4a7c", plume: "#e9e4d6", skin: "#c18a63", skinVary: 0.8, hair: "#2b1d16", device: 4, alike: true },
  "sacred-band-371": { figures: ["hoplite_371"], weapon: SPEAR, long: false, missile: false, shield: "#c08f42", people: "#1f2f66", mark: "#1f2f66", cloth: "#2c3f7c", vary: 0.15, cloth2: "#e6e0d0", plume: "#f0ead8", skin: "#c18a63", skinVary: 0.8, hair: "#2b1d16", device: 4, alike: true },
  "boeotian-371": { figures: ["hoplite_371"], weapon: SPEAR, long: false, missile: false, shield: "#a0733a", people: "#5a8aa8", mark: "#e8e2d0", cloth: "#8fa9b8", vary: 0.9, cloth2: "#4a7490", plume: "#33414a", skin: "#c18a63", skinVary: 0.8, hair: "#2b1d16", device: 4, alike: true },
  "theban-horse-371": { figures: ["companion"], horse: 0, weapon: SPEAR, long: false, missile: false, shield: "#2c6a78", mark: "#e8e2d0", cloth: "#5a8c98", vary: 0.6, cloth2: "#2b5f6c", plume: "#e9e4d6", skin: "#c18a63", skinVary: 0.8, hair: "#2b1d16", device: 4, alike: true },
  // Persians: blues and saffron, wicker and cloth
  mede: { figures: ["persian"], weapon: SPEAR, long: true, missile: true, shield: "#c9a86a", people: "#4468a8", mark: "#2f4f8a", cloth: "#4a6aa5", vary: 0.9, cloth2: "#c98f2f", skin: "#b07a54", skinVary: 0.8, hair: "#1f1613", device: 5, hem: true, woven: true, bow: true, alike: true },
  cissian: { figures: ["cissian"], weapon: SPEAR, long: true, missile: true, shield: "#c2a573", people: "#4d93a0", mark: "#3f7f92", cloth: "#5c93a8", vary: 0.9, cloth2: "#b98238", skin: "#b07a54", skinVary: 0.8, hair: "#1f1613", device: 5, hem: true, woven: true, bow: true, alike: true },
  persian: { figures: ["persian"], weapon: SPEAR, long: true, missile: true, shield: "#cfa95c", people: "#2f4c90", mark: "#2b3f7d", cloth: "#34508f", vary: 0.8, cloth2: "#d9a036", skin: "#b07a54", skinVary: 0.8, hair: "#1f1613", device: 5, hem: true, woven: true, bow: true, alike: true },
  "cardaces": { figures: ["persian"], weapon: SPEAR, long: true, missile: false, shield: "#b9964f", people: "#3d6a8f", mark: "#8a2f3a", cloth: "#5c4a86", vary: 0.8, cloth2: "#c98f2f", skin: "#b07a54", skinVary: 0.8, hair: "#1f1613", device: 5, hem: true, woven: true, alike: true },
  immortal: { figures: ["persian"], weapon: SPEAR, long: true, missile: true, shield: "#d8ae52", people: "#2a2f6e", mark: "#2a2f6e", cloth: "#2f3f86", vary: 0.5, cloth2: "#e0a22e", skin: "#b07a54", skinVary: 0.8, hair: "#1f1613", device: 5, hem: true, woven: true, bow: true, alike: true },
  saka: { figures: ["saka"], weapon: CUTTER, long: false, missile: true, shield: "#6f7fae", mark: "#d9a036", cloth: "#7282b4", vary: 0.8, cloth2: "#8a6a3a", skin: "#b07a54", skinVary: 0.8, hair: "#1f1613", device: 1, hem: true, bow: true, alike: true },
  "bactrian-479": { figures: ["saka"], weapon: CUTTER, long: false, missile: true, shield: "#2f7f8c", mark: "#d9a036", cloth: "#4a8f9c", vary: 0.8, cloth2: "#a8683a", skin: "#b07a54", skinVary: 0.8, hair: "#1f1613", device: 1, hem: true, bow: true, alike: true },
  // The army of Crassus
  "legionary-53": { figures: ["legionary"], weapon: SWORD, long: true, missile: true, shield: "#b0372b", mark: "#eedfbe", cloth: "#a8483a", vary: 0.7, cloth2: "#8c3a30", plume: "#5a1c1c", skin: "#cf9b76", skinVary: 0.8, hair: "#3a271c", device: 0 },
  scorpion: { figures: ["legionary"], weapon: SWORD, long: false, missile: false, shield: "#b0372b", mark: "#eedfbe", cloth: "#a8483a", vary: 0.7, cloth2: "#8c3a30", skin: "#cf9b76", skinVary: 0.8, hair: "#3a271c", device: 0 },
  "light-foot-53": { figures: ["veles"], weapon: SWORD, long: false, missile: true, shield: "#c9745c", mark: "#f0e2c6", cloth: "#c39a84", vary: 0.9, cloth2: "#a8553f", skin: "#d09c78", skinVary: 0.9, hair: "#3d2a1d", device: 0 },
  "foot-archer-53": { figures: ["light"], weapon: SLING, long: false, missile: true, shield: "#b8652f", mark: "#f0e2c6", cloth: "#c98a5c", vary: 0.8, cloth2: "#94502a", skin: "#bf8a62", skinVary: 0.8, hair: "#241a14", device: 0 },
  "gallic-horse-53": { figures: ["gaul_rider"], horse: 0, weapon: SPEAR, long: true, missile: false, shield: "#842c4e", mark: "#e8cf9a", cloth: "#9a5a70", vary: 0.9, cloth2: "#6f2541", plume: "#e9e0cd", skin: "#e2b493", skinVary: 0.45, hair: "#c08a4c", device: 1, checks: true },
  "german-horse-52": { figures: ["gaul_rider"], horse: 0, weapon: SPEAR, long: true, missile: false, shield: "#a4502e", mark: "#f0e2c6", cloth: "#a8705a", vary: 0.9, cloth2: "#7a3b2a", skin: "#e4b898", skinVary: 0.4, hair: "#cf9a56", device: 1 },
  "allied-horse-53": { figures: ["roman_rider"], horse: 0, weapon: SPEAR, long: false, missile: false, shield: "#b0503a", mark: "#f1e3c4", cloth: "#b98c74", vary: 0.7, cloth2: "#94402f", plume: "#33242a", skin: "#cc9671", skinVary: 0.8, hair: "#33231a", device: 0 },
  // Caesar and Pompey. Their men were armed alike and no writer gives colors, so Caesar's keep the red and
  // Pompey's wear dark blue shields over undyed wool. Invented, to tell them apart.
  "legionary-48": { figures: ["legionary"], weapon: SWORD, long: true, missile: true, shield: "#b0372b", mark: "#eedfbe", cloth: "#a8483a", vary: 0.7, cloth2: "#8c3a30", plume: "#5a1c1c", skin: "#cf9b76", skinVary: 0.8, hair: "#3a271c", device: 0, officer: "roman-officer" },
  "recruit-48": { figures: ["legionary"], weapon: SWORD, long: true, missile: true, shield: "#c4614a", mark: "#f1e3c4", cloth: "#bd7a64", vary: 0.9, cloth2: "#94402f", skin: "#d09c78", skinVary: 0.7, hair: "#3d2a1d", device: 0, officer: "roman-officer" },
  "runner-48": { figures: ["veles"], weapon: SWORD, long: false, missile: true, shield: "#c9745c", mark: "#f0e2c6", cloth: "#c39a84", vary: 0.9, cloth2: "#a8553f", skin: "#d09c78", skinVary: 0.9, hair: "#3d2a1d", device: 0, officer: "roman-officer" },
  "pompeian-48": { figures: ["legionary"], weapon: SWORD, long: true, missile: true, shield: "#33568f", mark: "#efe9da", cloth: "#e2dccb", vary: 0.6, cloth2: "#5a719c", plume: "#26314a", skin: "#cf9b76", skinVary: 0.8, hair: "#3a271c", device: 0, officer: "pompeian-officer" },
  "pompeian-veteran-48": { figures: ["legionary"], weapon: SWORD, long: true, missile: true, shield: "#23386e", mark: "#e6cf9e", cloth: "#d5d3cc", vary: 0.6, cloth2: "#3d5080", plume: "#1c2338", skin: "#c69170", skinVary: 0.8, hair: "#4b382c", device: 0, officer: "pompeian-officer" },
  "pompeian-horse-48": { figures: ["roman_rider"], horse: 0, weapon: SPEAR, long: false, missile: false, shield: "#2f5fa6", mark: "#f0ead8", cloth: "#dcd9cf", vary: 0.6, cloth2: "#3d5a92", plume: "#e9e4d6", skin: "#cf9b76", skinVary: 0.8, hair: "#3a271c", device: 0 },
  "eastern-horse-48": { figures: ["gaul_rider", "roman_rider"], horse: 0, weapon: SPEAR, long: true, missile: false, shield: "#2f7f8c", mark: "#efdcae", cloth: "#6d9aa3", vary: 0.9, cloth2: "#2b5f6c", plume: "#e6d7b0", skin: "#bd8a64", skinVary: 0.9, hair: "#241a14", device: 1 },
  "archer-48": { figures: ["archer"], weapon: SWORD, long: false, missile: true, shield: "#7a86b8", mark: "#f0ead8", cloth: "#a9b3d2", vary: 0.8, cloth2: "#5b679c", skin: "#b9835c", skinVary: 0.8, hair: "#241a14", device: 2, bow: true, alike: true },
  "slinger-48": { figures: ["light"], weapon: SLING, long: false, missile: true, shield: "#8a80b8", mark: "#f0ead8", cloth: "#c4c0d6", vary: 0.8, cloth2: "#6d62a0", skin: "#bf8a62", skinVary: 0.8, hair: "#2b1f19", device: 2, alike: true },
  // The army of Varus
  "legionary-9": { figures: ["legionary_9"], weapon: SWORD, long: true, missile: true, shield: "#b0372b", mark: "#f0d79a", cloth: "#a8483a", vary: 0.7, cloth2: "#6b3a30", skin: "#cf9b76", skinVary: 0.8, hair: "#3a271c", device: 0 },
  "auxiliary-9": { figures: ["auxiliary"], weapon: SPEAR, long: true, missile: true, shield: "#c06a3c", mark: "#f1e3c4", cloth: "#b07a5c", vary: 0.8, cloth2: "#8a4030", skin: "#cc9671", skinVary: 0.8, hair: "#4a3020", device: 1 },
  "auxiliary-horse-9": { figures: ["gaul_rider", "roman_rider"], horse: 0, weapon: SPEAR, long: true, missile: false, shield: "#a04a55", mark: "#e8cf9a", cloth: "#a4604f", vary: 0.9, cloth2: "#7d2f35", plume: "#e9e0cd", skin: "#dcab88", skinVary: 0.5, hair: "#7a5230", device: 1 },
  "servant-9": { figures: ["servant"], weapon: SWORD, long: false, missile: false, shield: "#b98c74", people: "#c79a82", mark: "#f0e2c6", cloth: "#c4a68e", vary: 1, cloth2: "#9a6a55", skin: "#cc9671", skinVary: 0.9, hair: "#3d2a1d", device: 0 },
  "pack-mule": { figures: ["muleteer"], horse: 4, weapon: SWORD, long: false, missile: false, shield: "#b98c74", people: "#b5806a", mark: "#f0e2c6", cloth: "#b99a82", vary: 0.9, cloth2: "#8a5a45", skin: "#cc9671", skinVary: 0.9, hair: "#3d2a1d", device: 0 },
  // The Germans: undyed wool and bare skin behind painted boards
  german: { figures: ["german"], weapon: SPEAR, long: true, missile: true, shield: "#3f6f8f", mark: "#efe6d0", cloth: "#7d8790", vary: 1, cloth2: "#5a5f63", skin: "#e4b898", skinVary: 0.4, hair: "#b8864e", device: 1 },
  "german-noble": { figures: ["german_noble"], weapon: SPEAR, long: true, missile: true, shield: "#274a78", mark: "#e8c56c", cloth: "#4b6282", vary: 0.7, cloth2: "#2f3f5c", skin: "#e4b898", skinVary: 0.4, hair: "#a87440", device: 1, checks: true },
  "german-youth": { figures: ["german_youth"], weapon: SPEAR, long: false, missile: true, shield: "#7fa3b5", mark: "#f2ead8", cloth: "#98a0a0", vary: 1, cloth2: "#6d7672", skin: "#e8bfa0", skinVary: 0.4, hair: "#c89a5e", device: 0 },
  // Parthians: blue coats over full trousers, and iron
  "horse-archer": { figures: ["horse_archer"], horse: 0, weapon: SWORD, long: false, missile: true, shield: "#2f6ca3", mark: "#efdcae", cloth: "#4f86b4", vary: 0.9, cloth2: "#b9a27a", skin: "#b98a63", skinVary: 0.7, hair: "#1c1512", device: 2, hem: true, woven: true, bow: true },
  cataphract: { figures: ["cataphract"], horse: 2, weapon: LANCE, long: false, missile: false, shield: "#1f2f5e", mark: "#d8b25a", cloth: "#33457c", vary: 0.4, cloth2: "#2b3f7d", plume: "#d8b25a", skin: "#b98a63", skinVary: 0.6, hair: "#1c1512", device: 2 },
  "arrow-camel": { figures: ["camel_driver"], horse: 3, weapon: SWORD, long: false, missile: false, shield: "#2f6ca3", mark: "#efdcae", cloth: "#c8b48a", vary: 0.7, cloth2: "#6d7f9c", skin: "#a87850", skinVary: 0.7, hair: "#1c1512", device: 2 },
  // The elephants Hannibal brought from the forests of Africa
  "war-elephant": { figures: ["elephant_driver"], drives: "elephant", weapon: SWORD, long: false, missile: false, shield: "#6b3f7c", mark: "#e6cb7e", cloth: "#e9e0cd", vary: 0.5, cloth2: "#8d4a6d", skin: "#8c5f41", skinVary: 0.8, hair: "#1a1412", device: 3 },
  // Alexander's army: bronze, wine red and white
  phalangite: { figures: ["pikeman"], weapon: PIKE, long: false, missile: false, shield: "#b58a42", people: "#a8322b", mark: "#8f1f22", cloth: "#a4362d", vary: 0.35, cloth2: "#7a1f22", plume: "#efe6d4", skin: "#c99570", skinVary: 0.8, hair: "#4a3323", device: 2, alike: true },
  hypaspist: { figures: ["spartan"], weapon: SPEAR, long: false, missile: false, shield: "#c39a4c", people: "#7d1f3a", mark: "#6d1b34", cloth: "#7d2440", vary: 0.25, cloth2: "#5a1a30", plume: "#efe6d4", skin: "#c99570", skinVary: 0.8, hair: "#4a3323", device: 2, alike: true },
  companion: { figures: ["companion"], horse: 0, weapon: SPEAR, long: false, missile: false, shield: "#6f1a4a", mark: "#e6cb7e", cloth: "#7a2550", vary: 0.3, cloth2: "#6a1f4c", plume: "#f2ece0", skin: "#c99570", skinVary: 0.7, hair: "#4a3323", device: 2 },
  thessalian: { figures: ["companion"], horse: 0, weapon: SPEAR, long: false, missile: false, shield: "#c06a2e", mark: "#eedfbe", cloth: "#c9854e", vary: 0.6, cloth2: "#8a3f24", plume: "#33242a", skin: "#c99570", skinVary: 0.8, hair: "#4a3323", device: 4 },
  "thessalian-333": { figures: ["companion"], horse: 0, weapon: SPEAR, long: false, missile: false, shield: "#c06a2e", mark: "#eedfbe", cloth: "#c9854e", vary: 0.6, cloth2: "#8a3f24", plume: "#33242a", skin: "#c99570", skinVary: 0.8, hair: "#4a3323", device: 4 },
  "greek-horse": { figures: ["companion"], horse: 0, weapon: SPEAR, long: false, missile: false, shield: "#bd5a50", mark: "#f1e3c4", cloth: "#d2ab92", vary: 0.7, cloth2: "#a8553f", plume: "#2e2230", skin: "#c18a63", skinVary: 0.8, hair: "#2b1d16", device: 4 },
  lancer: { figures: ["lancer"], horse: 0, weapon: SPEAR, long: false, missile: false, shield: "#c0483a", mark: "#f1e3c4", cloth: "#c86a54", vary: 0.7, cloth2: "#8c3a30", plume: "#efe6d4", skin: "#c99570", skinVary: 0.8, hair: "#5a3c26", device: 2 },
  agrianian: { figures: ["javelinman"], weapon: SWORD, long: false, missile: true, shield: "#cf7f5c", mark: "#f0e2c6", cloth: "#b9705a", vary: 0.9, cloth2: "#8a4632", skin: "#cf9b76", skinVary: 0.8, hair: "#6b4629", device: 1, alike: true },
  "macedonian-archer": { figures: ["archer"], weapon: SWORD, long: false, missile: true, shield: "#c8937a", mark: "#f0e2c6", cloth: "#cfa38c", vary: 0.8, cloth2: "#94402f", skin: "#c18a63", skinVary: 0.8, hair: "#33231a", device: 2, bow: true, alike: true },
  "old-mercenary": { figures: ["hoplite"], weapon: SPEAR, long: false, missile: false, shield: "#a87a35", people: "#b5583f", mark: "#2e2230", cloth: "#b98c74", vary: 0.9, cloth2: "#94402f", plume: "#5b3a2e", skin: "#c18a63", skinVary: 0.8, hair: "#4b382c", device: 4, alike: true },
  "hired-greek-333": { figures: ["hoplite"], weapon: SPEAR, long: false, missile: false, shield: "#a87a35", people: "#b5583f", mark: "#2e2230", cloth: "#b98c74", vary: 0.9, cloth2: "#94402f", plume: "#5b3a2e", skin: "#c18a63", skinVary: 0.8, hair: "#4b382c", device: 4, alike: true },
  thracian: { figures: ["iberian"], weapon: CUTTER, long: false, missile: true, shield: "#96402f", mark: "#f2ead8", cloth: "#a6604a", vary: 0.9, cloth2: "#6a2f28", skin: "#d8a683", skinVary: 0.6, hair: "#8a5a34", device: 1, hem: true, alike: true },
  "thracian-333": { figures: ["iberian"], weapon: CUTTER, long: false, missile: true, shield: "#96402f", mark: "#f2ead8", cloth: "#a6604a", vary: 0.9, cloth2: "#6a2f28", skin: "#d8a683", skinVary: 0.6, hair: "#8a5a34", device: 1, hem: true, alike: true },
  // The Great King's army: blues, saffron and white linen
  "apple-bearer": { figures: ["persian"], weapon: SPEAR, long: true, missile: false, shield: "#d8ae52", people: "#33307a", mark: "#2a2f6e", cloth: "#3a3a8c", vary: 0.35, cloth2: "#e0a22e", skin: "#b07a54", skinVary: 0.8, hair: "#1f1613", device: 5, hem: true, woven: true, alike: true },
  kinsman: { figures: ["persian_rider"], horse: 0, weapon: SPEAR, long: false, missile: false, shield: "#2a2f6e", mark: "#e0a22e", cloth: "#34358a", vary: 0.3, cloth2: "#e0a22e", skin: "#b07a54", skinVary: 0.7, hair: "#1f1613", device: 5, hem: true, woven: true },
  "kinsman-333": { figures: ["persian_rider"], horse: 0, weapon: SPEAR, long: false, missile: true, shield: "#2a2f6e", mark: "#e0a22e", cloth: "#34358a", vary: 0.3, cloth2: "#e0a22e", skin: "#b07a54", skinVary: 0.7, hair: "#1f1613", device: 5, hem: true, woven: true },
  "persian-horse": { figures: ["persian_rider"], horse: 0, weapon: SPEAR, long: false, missile: false, shield: "#345a9c", mark: "#d9a036", cloth: "#4a6aa5", vary: 0.9, cloth2: "#c98f2f", skin: "#b07a54", skinVary: 0.8, hair: "#1f1613", device: 5, hem: true, woven: true },
  "persian-horse-333": { figures: ["persian_rider"], horse: 0, weapon: SPEAR, long: false, missile: true, shield: "#345a9c", mark: "#d9a036", cloth: "#4a6aa5", vary: 0.9, cloth2: "#c98f2f", skin: "#b07a54", skinVary: 0.8, hair: "#1f1613", device: 5, hem: true, woven: true },
  "persian-horse-490": { figures: ["horse_archer"], horse: 0, weapon: SPEAR, long: false, missile: true, shield: "#345a9c", mark: "#d9a036", cloth: "#4a6aa5", vary: 0.9, cloth2: "#c98f2f", skin: "#b07a54", skinVary: 0.8, hair: "#1f1613", device: 5, hem: true, woven: true, bow: true },
  "saka-horse-479": { figures: ["horse_archer"], horse: 0, weapon: SPEAR, long: false, missile: true, shield: "#6f7fae", mark: "#d9a036", cloth: "#7282b4", vary: 0.9, cloth2: "#8a6a3a", skin: "#b07a54", skinVary: 0.8, hair: "#1f1613", device: 5, hem: true, woven: true, bow: true },
  "bactrian-horse": { figures: ["persian_rider"], horse: 0, weapon: SPEAR, long: false, missile: false, shield: "#2f7f8c", mark: "#e6cb7e", cloth: "#4a8f9c", vary: 0.8, cloth2: "#a8683a", skin: "#b58460", skinVary: 0.8, hair: "#1f1613", device: 1, hem: true, woven: true },
  "saka-horse": { figures: ["horse_archer"], horse: 0, weapon: SPEAR, long: false, missile: true, shield: "#5a78a8", mark: "#d9a036", cloth: "#7282b4", vary: 0.8, cloth2: "#8a6a3a", skin: "#b98a63", skinVary: 0.8, hair: "#2a1d16", device: 1, hem: true, bow: true },
  "cappadocian-horse": { figures: ["persian_rider"], horse: 0, weapon: SPEAR, long: false, missile: false, shield: "#5b4a94", mark: "#efdcae", cloth: "#7466a6", vary: 0.8, cloth2: "#b98238", skin: "#b98a63", skinVary: 0.8, hair: "#1f1613", device: 2, hem: true },
  mardian: { figures: ["archer"], weapon: SWORD, long: false, missile: true, shield: "#6f93b8", mark: "#efe6cf", cloth: "#86a3c0", vary: 0.8, cloth2: "#5a6f8c", skin: "#b07a54", skinVary: 0.8, hair: "#1f1613", device: 2, bow: true, alike: true },
  "bowman-333": { figures: ["archer"], weapon: SWORD, long: false, missile: true, shield: "#6f93b8", mark: "#efe6cf", cloth: "#86a3c0", vary: 0.8, cloth2: "#5a6f8c", skin: "#b07a54", skinVary: 0.8, hair: "#1f1613", device: 2, bow: true, alike: true },
  "kings-greek": { figures: ["hoplite"], weapon: SPEAR, long: false, missile: false, shield: "#a87a35", people: "#3f6f8c", mark: "#2b3f7d", cloth: "#8fa6b8", vary: 0.8, cloth2: "#3f5a7a", plume: "#2b3f6d", skin: "#c18a63", skinVary: 0.8, hair: "#2b1d16", device: 4, alike: true },
  "kings-greek-333": { figures: ["hoplite"], weapon: SPEAR, long: false, missile: false, shield: "#a87a35", people: "#3f6f8c", mark: "#2b3f7d", cloth: "#8fa6b8", vary: 0.8, cloth2: "#3f5a7a", plume: "#2b3f6d", skin: "#c18a63", skinVary: 0.8, hair: "#2b1d16", device: 4, alike: true },
  "levy-foot": { figures: ["levy"], weapon: SPEAR, long: true, missile: true, shield: "#cdb37c", people: "#8fa9c4", mark: "#5a7a9c", cloth: "#d8d2c0", vary: 0.9, cloth2: "#5a7a9c", skin: "#a87850", skinVary: 0.9, hair: "#1c1512", device: 5, hem: true, alike: true },
  "levy-333": { figures: ["levy"], weapon: SPEAR, long: true, missile: true, shield: "#cdb37c", people: "#8fa9c4", mark: "#5a7a9c", cloth: "#d8d2c0", vary: 0.9, cloth2: "#5a7a9c", skin: "#a87850", skinVary: 0.9, hair: "#1c1512", device: 5, hem: true, alike: true },
  "scythed-chariot": { figures: ["charioteer"], drives: "scythed chariot", weapon: SWORD, long: false, missile: false, shield: "#2a2f6e", mark: "#e0a22e", cloth: "#3a3a8c", vary: 0.3, cloth2: "#a8322b", skin: "#b07a54", skinVary: 0.7, hair: "#1f1613", device: 5 },
  // Porus's army: white cotton, indigo and saffron. The Taxilans on Alexander's side wear madder
  "indian-archer": { figures: ["indian_archer"], weapon: CUTTER, long: false, missile: true, shield: "#4f79a8", people: "#7fa0c4", mark: "#e6cb7e", cloth: "#e4dfd2", vary: 0.5, cloth2: "#3f5f9c", skin: "#8f6243", skinVary: 0.8, hair: "#1a1412", device: 2, bow: true, alike: true },
  "indian-foot": { figures: ["indian_foot"], weapon: CUTTER, long: true, missile: true, shield: "#3a5a96", mark: "#e6cb7e", cloth: "#dcd8cd", vary: 0.6, cloth2: "#32508c", skin: "#8f6243", skinVary: 0.8, hair: "#1a1412", device: 2, alike: true },
  "indian-horse": { figures: ["indian_rider"], horse: 1, weapon: SWORD, long: false, missile: true, shield: "#2f4c8a", mark: "#e0a22e", cloth: "#5b7db0", vary: 0.6, cloth2: "#d9a036", skin: "#956748", skinVary: 0.7, hair: "#1a1412", device: 5, alike: true },
  "indian-elephant": { figures: ["elephant_driver"], drives: "elephant", weapon: SWORD, long: false, missile: false, shield: "#2b3f7d", mark: "#e0a22e", cloth: "#e9e0cd", vary: 0.4, cloth2: "#d9a036", skin: "#8c5f41", skinVary: 0.8, hair: "#1a1412", device: 5 },
  "indian-chariot": { figures: ["indian_archer"], drives: "chariot", weapon: SWORD, long: false, missile: true, shield: "#34508f", mark: "#e0a22e", cloth: "#d8d2c0", vary: 0.4, cloth2: "#d9a036", skin: "#8f6243", skinVary: 0.8, hair: "#1a1412", device: 5, bow: true },
  "taxila-archer": { figures: ["indian_archer"], weapon: CUTTER, long: false, missile: true, shield: "#b8652f", people: "#c98a72", mark: "#f0e2c6", cloth: "#e6d8c8", vary: 0.5, cloth2: "#a8432f", skin: "#8f6243", skinVary: 0.8, hair: "#1a1412", device: 2, bow: true, alike: true },
  "taxila-foot": { figures: ["indian_foot"], weapon: CUTTER, long: true, missile: true, shield: "#b0563a", mark: "#f0e2c6", cloth: "#e2d2c0", vary: 0.6, cloth2: "#9c3a2c", skin: "#8f6243", skinVary: 0.8, hair: "#1a1412", device: 2, alike: true },
  // Alexander's horse from the east
  dahae: { figures: ["horse_archer"], horse: 0, weapon: SWORD, long: false, missile: true, shield: "#b8652f", mark: "#f0e2c6", cloth: "#b5765a", vary: 0.8, cloth2: "#8a4632", skin: "#b98a63", skinVary: 0.8, hair: "#2a1d16", device: 1, hem: true, bow: true },
  "eastern-horse": { figures: ["persian_rider"], horse: 0, weapon: SPEAR, long: false, missile: false, shield: "#a4502e", mark: "#e6cb7e", cloth: "#b06a4a", vary: 0.8, cloth2: "#7a3b2a", skin: "#b58460", skinVary: 0.8, hair: "#1f1613", device: 1, hem: true, woven: true },
  // Perseus's army: gilt, white and bronze shields over blue and black. Plutarch, Aemilius 18, gives the Thracians black
  // tunics and white shields, and the guard gilded arms and scarlet, which leans to purple here to keep it apart from Rome
  "bronze-shield-168": { figures: ["pikeman"], weapon: PIKE, long: false, missile: false, shield: "#a87a35", people: "#2f4f8f", mark: "#2b3f7d", cloth: "#3c5c9c", vary: 0.35, cloth2: "#2b3f7d", plume: "#efe6d4", skin: "#c99570", skinVary: 0.8, hair: "#4a3323", device: 2, alike: true },
  "white-shield-168": { figures: ["pikeman"], weapon: PIKE, long: false, missile: false, shield: "#efe9da", people: "#6f93c4", mark: "#2b3f7d", cloth: "#6484b8", vary: 0.35, cloth2: "#3a5a96", plume: "#2b3f7d", skin: "#c99570", skinVary: 0.8, hair: "#4a3323", device: 2, alike: true },
  "agema-168": { figures: ["pikeman"], weapon: PIKE, long: false, missile: false, shield: "#d3a640", people: "#6b2a6e", mark: "#5a1f4a", cloth: "#8a2a55", vary: 0.2, cloth2: "#5a2a6e", plume: "#f2ece0", skin: "#c99570", skinVary: 0.8, hair: "#4a3323", device: 2, alike: true },
  "thracian-168": { figures: ["iberian"], weapon: CUTTER, long: true, missile: false, shield: "#efe9da", people: "#2c2e3c", mark: "#2c2e3c", cloth: "#2f3040", vary: 0.3, cloth2: "#23242e", skin: "#d8a683", skinVary: 0.6, hair: "#8a5a34", device: 1, alike: true },
  "paeonian-168": { figures: ["javelinman"], weapon: SWORD, long: false, missile: true, shield: "#5f8f9c", mark: "#efe6cf", cloth: "#7fa0a8", vary: 0.9, cloth2: "#3f6f7c", skin: "#cf9b76", skinVary: 0.8, hair: "#6b4629", device: 1, alike: true },
  "cretan-168": { figures: ["archer"], weapon: SWORD, long: false, missile: true, shield: "#7f8cc0", mark: "#f0ead8", cloth: "#a9b4d4", vary: 0.7, cloth2: "#4f5f9c", skin: "#b98a63", skinVary: 0.8, hair: "#241a14", device: 2, bow: true, alike: true },
  "macedonian-horse-168": { figures: ["companion"], horse: 0, weapon: SPEAR, long: false, missile: false, shield: "#2f4f8f", mark: "#e6cb7e", cloth: "#41609e", vary: 0.5, cloth2: "#2b3f7d", plume: "#f2ece0", skin: "#c99570", skinVary: 0.8, hair: "#4a3323", device: 2 },
  "odrysian-horse-168": { figures: ["lancer"], horse: 0, weapon: SPEAR, long: false, missile: false, shield: "#3c3f58", mark: "#efe6cf", cloth: "#474a66", vary: 0.6, cloth2: "#2c2e3c", skin: "#d8a683", skinVary: 0.6, hair: "#8a5a34", device: 1 },
  // The beasts Numidia lent to Rome
  "elephant-168": { figures: ["elephant_driver"], drives: "elephant", weapon: SWORD, long: false, missile: false, shield: "#b0503a", mark: "#f1e3c4", cloth: "#e2d6c0", vary: 0.4, cloth2: "#a4562c", skin: "#8c5f41", skinVary: 0.8, hair: "#1a1412", device: 3 },
  "ally-168": { figures: ["legionary"], weapon: SWORD, long: true, missile: true, shield: "#b8683f", mark: "#eedfbe", cloth: "#b98c74", vary: 0.8, cloth2: "#94402f", plume: "#efe6d4", skin: "#cc9671", skinVary: 0.8, hair: "#33231a", device: 1 },
  "ally-greek-168": { figures: ["hoplite"], weapon: SPEAR, long: true, missile: true, shield: "#d08a5a", mark: "#8f1f22", cloth: "#d9b79a", vary: 0.8, cloth2: "#a8432f", plume: "#efe6d4", skin: "#c18a63", skinVary: 0.8, hair: "#33231a", device: 4, alike: true },
  "ligurian-168": { figures: ["iberian"], weapon: SWORD, long: true, missile: true, shield: "#c08a4a", mark: "#efe0bd", cloth: "#b58a6a", vary: 0.9, cloth2: "#8a4632", skin: "#cf9b76", skinVary: 0.7, hair: "#4a3322", device: 1 },
  // Leaders wear what their own people wear, with a cloak
  "roman-officer": { figures: ["officer"], weapon: SWORD, long: true, missile: false, shield: "#b0372b", mark: "#f4ead0", cloth: "#efe6d4", vary: 0.1, cloth2: "#8f1f22", plume: "#f2ece0", skin: "#cf9b76", skinVary: 0.6, hair: "#4a382b", device: 0 },
  "pompeian-officer": { figures: ["officer"], weapon: SWORD, long: true, missile: false, shield: "#23386e", mark: "#f4ead0", cloth: "#efe9dc", vary: 0.1, cloth2: "#2b4684", plume: "#f2ece0", skin: "#cf9b76", skinVary: 0.6, hair: "#4a382b", device: 0 },
  "punic-officer": { figures: ["punic_officer"], weapon: SWORD, long: false, missile: false, shield: "#4a3273", mark: "#e6cb7e", cloth: "#efe6d4", vary: 0.1, cloth2: "#3b2a6b", plume: "#f2ece0", skin: "#b07f58", skinVary: 0.6, hair: "#1f1714", device: 3 },
};
DRESS["gaul-archer-52"] = { ...DRESS["macedonian-archer"]!, shield: "#3f63a6", cloth: "#5a78b4", cloth2: "#35528c", skin: "#dba983", hair: "#a8742f" };
/** The same gear on other men: what they had behind them differs, not how they look. */
const SAME: Record<string, string> = {
  "persian-490": "persian", "mede-490": "mede", "cissian-490": "cissian", "saka-490": "saka",
  "helot-479": "helot", "spartan-479": "spartan", "persian-479": "persian", "picked-479": "immortal", "mede-479": "mede", "saka-479": "saka", "indian-479": "indian-archer", "persian-horse-479": "persian-horse-490", "theban-horse-479": "theban-horse-371",
  "legionary-168": "legionary-53", "triarius-168": "triarius", "veles-168": "veles", "roman-horse-168": "roman-horse", "gaul-168": "gaul",
  "legionary-52": "legionary-53", "gaul-52": "gaul", "gaul-town-52": "gaul", "gallic-horse-48": "gallic-horse-53",
};
for (const [kind, like] of Object.entries(SAME)) DRESS[kind] = DRESS[like]!;

// Last of all, everyone once more in the other hue, as `KIND~red` or `KIND~blue`.
for (const [kind, dress] of Object.entries(DRESS)) {
  const hue = wears(dress) === "red" ? "blue" : "red";
  DRESS[`${kind}~${hue}`] = dyed(dress, hue);
}

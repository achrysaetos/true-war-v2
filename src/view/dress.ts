/** Who wears what. Hue says who a man is; nothing else in the picture may use it. One line to a kind of soldier. */
export interface Dress {
  /** Names in figures.json. */
  figures: string[];
  /** 0 bridled and saddled, 1 bare. */
  horse?: 0 | 1;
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
const SWORD = 0, SPEAR = 1, SLING = 3;
export const POLE = 5, HORN = 6, CARNYX = 7;

export const DRESS: Record<string, Dress> = {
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
  "roman-officer": { figures: ["officer"], weapon: SWORD, long: true, missile: false, shield: "#b0372b", mark: "#f4ead0", cloth: "#efe6d4", vary: 0.1, cloth2: "#8f1f22", plume: "#f2ece0", skin: "#cf9b76", skinVary: 0.6, hair: "#4a382b", device: 0 },
  "punic-officer": { figures: ["punic_officer"], weapon: SWORD, long: false, missile: false, shield: "#4a3273", mark: "#e6cb7e", cloth: "#efe6d4", vary: 0.1, cloth2: "#3b2a6b", plume: "#f2ece0", skin: "#b07f58", skinVary: 0.6, hair: "#1f1714", device: 3 },
};

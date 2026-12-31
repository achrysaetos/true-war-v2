import { groundOf } from "../ground/land.ts";
import type { Scenario, Side, Vec } from "../shared/types.ts";
import { deploy, type Division } from "./drawn-up.ts";

/**
 * Version 1 drew Plataea at half the real distances and a quarter of the men. Here both are whole: a company has twice the files and
 * twice the ranks, so that every line looks as it did. Places below are on version 1's map, up is north, and `CORNER` is the field's lower left.
 */
const HALF = 2, SCALE = 8, SIZE = { x: 2400, y: 2000 }, CORNER: Vec = { x: -1350, y: -1400 };
type Place = [x: number, y: number];
export const at = (x: number, y: number): Vec => ({ x: ((x - CORNER.x) * HALF) / SCALE, y: ((y - CORNER.y) * HALF) / SCALE });

/** A line of version 1. `facing` is in its degrees, clockwise from north. */
const line = (side: Side, group: string, x: number, y: number, facing: number, { files, ranks, gap, back = 0, ...rest }: Omit<Division, "side" | "group" | "at" | "facing">): Division => ({
  side, group, at: { x: x * HALF, y: y * HALF }, facing: ((90 - facing) * Math.PI) / 180, files: files * HALF, ranks: ranks * HALF, gap: gap * HALF, back: back * HALF, ...rest,
});
const SPEARS = { files: 16, ranks: 8, gap: 1 }, SHIELDS = { files: 10, ranks: 12, gap: 1 };
const armies: Division[] = [
  line(0, "tegeans", 490, -1120, 0, { ...SPEARS, of: ["hoplite"], abreast: 3, units: [{ id: "tegeans", name: "Tegeans", abreast: 3 }] }),
  line(0, "spartans", 593, -1120, 0, { ...SPEARS, of: ["perioikos-479"], abreast: 10, units: [{ id: "perioikoi", name: "Lacedaemonians of the towns", abreast: 10 }] }),
  line(0, "spartans", 735, -1120, 0, { ...SPEARS, of: ["spartan-479"], abreast: 8, units: [{ id: "spartans", name: "Spartans", abreast: 8 }] }),
  line(0, "amompharetus", 735, -950, 180, { ...SPEARS, of: ["spartan-479"], abreast: 2, units: [{ id: "amompharetus", name: "Men of Amompharetus", abreast: 2 }] }),
  line(0, "helots", 640, -1154, 0, { of: ["helot-479"], abreast: 10, files: 16, ranks: 8, gap: 2, lines: 2, back: 24, units: [{ id: "helots-west", name: "Helots on the left", abreast: 5 }, { id: "helots-east", name: "Helots on the right", abreast: 5 }] }),
  line(0, "athenians", -406.4, -556.3, 30, { ...SPEARS, of: ["plataean-490", ...Array(16).fill("athenian-490")], abreast: 17, units: [{ id: "athenians-left", name: "Plataeans and Athenians", abreast: 9 }, { id: "athenians-right", name: "Athenians", abreast: 8 }] }),
  line(0, "athenians", -424, -602, 30, { of: ["athenian-archer-479"], abreast: 2, files: 20, ranks: 5, gap: 3, units: [{ id: "archers", name: "Archers of Athens", abreast: 2 }] }),
  line(0, "corinthians", -960, -1150, 60, { ...SPEARS, of: ["hoplite"], abreast: 22, units: [{ id: "corinthians-left", name: "Men of Sicyon and Corinth", abreast: 11 }, { id: "corinthians-right", name: "Men of Corinth and Epidaurus", abreast: 11 }] }),
  line(0, "megarians", -1130, -960, 60, { ...SPEARS, of: ["hoplite"], abreast: 14, units: [{ id: "megarians", name: "Men of Megara and Phlius", abreast: 14 }] }),
  line(1, "persians", 505, -400, 180, { ...SHIELDS, of: ["persian-479"], abreast: 20, units: [{ id: "persians-west", name: "Persians on the right", abreast: 20 }] }),
  line(1, "persians", 628, -400, 180, { files: 12, ranks: 10, gap: 1, of: ["picked-479"], abreast: 2, units: [{ id: "picked", name: "The thousand around Mardonius", abreast: 2 }] }),
  line(1, "persians", 751, -400, 180, { ...SHIELDS, of: ["persian-479"], abreast: 20, units: [{ id: "persians-east", name: "Persians on the left", abreast: 20 }] }),
  line(1, "horse", 650, -640, 180, { files: 10, ranks: 5, gap: 5, of: ["persian-horse-479"], abreast: 10, units: [{ id: "persian-horse", name: "Persian horse", abreast: 10 }] }),
  line(1, "horse", 650, -606, 180, { files: 10, ranks: 5, gap: 5, of: ["saka-horse-479"], abreast: 6, units: [{ id: "saka-horse", name: "Saka horse", abreast: 6 }] }),
  line(1, "medes", 330, 60, 180, { files: 10, ranks: 10, gap: 2, of: ["mede-479"], abreast: 24, units: [{ id: "medes-left", name: "Medes on the left", abreast: 12 }, { id: "medes-right", name: "Medes on the right", abreast: 12 }] }),
  line(1, "artabazus", 420, 480, 180, { files: 10, ranks: 10, gap: 3, of: ["bactrian-479", "indian-479", "saka-479"], abreast: 24, units: [{ id: "artabazus", name: "Army of Artabazus", abreast: 24 }] }),
  line(1, "thebans", -240, -50, 210, { ...SPEARS, of: ["theban-479"], abreast: 15, units: [{ id: "thebans-left", name: "Boeotians", abreast: 7 }, { id: "thebans-right", name: "Thebans", abreast: 8 }] }),
  line(1, "northerners", -430, 110, 210, { ...SPEARS, of: ["thessalian-479"], abreast: 8, units: [{ id: "northerners", name: "Thessalians and Locrians", abreast: 8 }] }),
  line(1, "theban-horse", -660, 40, 210, { files: 10, ranks: 5, gap: 5, of: ["theban-horse-479"], abreast: 7, units: [{ id: "theban-horse", name: "Horse of Thebes", abreast: 7 }] }),
];
const { units, plan } = deploy(armies, SCALE, { x: CORNER.x * HALF, y: CORNER.y * HALF });

/** Everyone where he stands, or at a `post` of his own, sent along the path of his unit. */
const march = (side: Side, ways: Record<string, Place[]>, posts: Record<string, Place> = {}) =>
  plan(side, (id) => ({ path: ways[id].map((p) => at(...p)), ...(id in posts && { at: at(...posts[id]) }) }));

/** The Spartans stand under the arrows until the Persians are close, and the other half of the army marches to join them. */
const pausanias = march(0, {
  tegeans: [],
  perioikoi: [],
  spartans: [],
  amompharetus: [[863, -1237]],
  "helots-west": [],
  "helots-east": [],
  "athenians-left": [[37, -1172]],
  "athenians-right": [[392, -1090]],
  archers: [[354, -1202]],
  "corinthians-left": [[83, -1171], [377, -988]],
  "corinthians-right": [[194, -1196], [442, -987]],
  megarians: [[-524, -592], [-408, -282]],
}, {
  tegeans: [506, -1120], perioikoi: [588, -1133], spartans: [752, -1144], amompharetus: [736, -962],
  "helots-west": [569, -1192], "helots-east": [727, -1169],
  "athenians-left": [-469, -535], "athenians-right": [-361, -606], archers: [-418, -611],
  "corinthians-left": [-990, -1058], "corinthians-right": [-903, -1229], megarians: [-1133, -978],
});
/** For a player who leads Persia: the Spartans give ground toward the others, who all come closer, so that a plain advance meets the whole army. */
const gathered = march(0, {
  tegeans: [[552, -1068]],
  perioikoi: [[455, -1362]],
  spartans: [[884, -1301]],
  amompharetus: [[953, -1093]],
  "helots-west": [[676, -586]],
  "helots-east": [[479, -1249]],
  "athenians-left": [[464, -895]],
  "athenians-right": [[296, -1180]],
  archers: [[413, -980]],
  "corinthians-left": [[310, -1059], [747, -719]],
  "corinthians-right": [[71, -1259], [397, -719]],
  megarians: [[-391, -949], [361, -1196]],
}, {
  tegeans: [478, -1196], perioikoi: [543, -1138], spartans: [733, -1077], amompharetus: [744, -937],
  "helots-west": [615, -1250], "helots-east": [766, -1202],
  "athenians-left": [-433, -521], "athenians-right": [-342, -562], archers: [-401, -626],
  "corinthians-left": [-1046, -1045], "corinthians-right": [-900, -1242], megarians: [-1118, -975],
});
/** After the Greeks, who are running away. The Persians first, everyone else as he can, and Artabazus not at all. The Thebans push on between the Athenians and the Spartans. */
const mardonius = march(1, {
  "persians-west": [[670, -1325]],
  picked: [[597, -1006]],
  "persians-east": [[728, -1136]],
  "persian-horse": [[616, -855], [726, -1155], [626, -1335]],
  "saka-horse": [[897, -711], [1007, -1011], [913, -1087]],
  "medes-left": [[449, -381]],
  "medes-right": [[-130, -715]],
  artabazus: [[399, 116]],
  "thebans-left": [[-250, -520], [100, -800], [330, -1040]],
  "thebans-right": [[-364, -543], [-14, -823], [216, -1063]],
  northerners: [[-326, -239]],
  "theban-horse": [[-561, -284], [-800, -700]],
});

/** The Greeks are cut in two, Spartans here and Athenians there, and each half has half of the Persian army before it. */
const SPRING = { min: { x: 330, y: 2.5 }, max: { x: 597.5, y: 150 } }, TOWN = { min: { x: 2.5, y: 2.5 }, max: { x: 330, y: 230 } };
const RIDGE = { min: { x: 330, y: 185 }, max: { x: 597.5, y: 497.5 } }, STREAM = { min: { x: 2.5, y: 290 }, max: { x: 400, y: 497.5 } };

export const plataea: Scenario = {
  id: "plataea",
  title: "Plataea",
  date: "479 BC",
  scale: SCALE,
  other: { goal: { holds: 0, until: 330 }, plan: gathered },
  ground: groundOf("plataea", SCALE, (SIZE.x * HALF) / SCALE, (SIZE.y * HALF) / SCALE, { x: (CORNER.x + SIZE.x / 2) * HALF, y: (CORNER.y + SIZE.y / 2) * HALF }),
  armies: [
    {
      name: "Greece", general: "Pausanias",
      story:
        "You are Pausanias, regent of Sparta. Your army moved in the night to find water and is scattered over a mile of ground at sunrise. The Persians think you are running away. They come at the Spartans with bows and wicker shields, and the Athenians are cut off by Greeks who fight for the King.",
      strength: 49952,
      zone: { min: at(-1340, -1390), max: at(1040, -480) }, plan: pausanias,
    },
    {
      name: "Persia", general: "Mardonius",
      story:
        "You are Mardonius, cousin of the Great King. For ten days the Greeks would not come down from the hills, and this morning they are gone. They are strung out below the mountain, the Spartans alone in front of you. Your whole army is coming, a people at a time.",
      strength: 55736,
      zone: { min: at(-1340, -640), max: at(1040, 590) }, plan: mardonius,
    },
  ],
  units,
  groups: {
    tegeans: { name: "Tegeans", zone: SPRING },
    spartans: { name: "Lacedaemonians", leader: { name: "Pausanias", with: "spartans" }, zone: SPRING },
    amompharetus: { name: "Men of Amompharetus", leader: { name: "Amompharetus", with: "amompharetus" }, zone: SPRING },
    helots: { name: "Helots", zone: SPRING },
    athenians: { name: "Athenians", leader: { name: "Aristides", with: "athenians-right" }, zone: TOWN },
    corinthians: { name: "Men of Corinth and its neighbors", zone: TOWN },
    megarians: { name: "Men of Megara and its neighbors", zone: TOWN },
    persians: { name: "Persians", leader: { name: "Mardonius", with: "picked" }, zone: RIDGE },
    horse: { name: "Persian and Saka horse", zone: RIDGE },
    medes: { name: "Medes", zone: RIDGE },
    artabazus: { name: "Army of Artabazus", leader: { name: "Artabazus", with: "artabazus" }, zone: RIDGE },
    thebans: { name: "Thebans and Boeotians", zone: STREAM },
    northerners: { name: "Greeks of the north", zone: STREAM },
    "theban-horse": { name: "Horse of Thebes", leader: { name: "Asopodorus", with: "theban-horse" }, zone: STREAM },
  },
};

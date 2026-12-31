import { groundOf } from "../ground/land.ts";
import type { Scenario, Side, Vec } from "../shared/types.ts";
import { deploy, type Division } from "./drawn-up.ts";

/** Real metres to a metre of the field, the field's size in real metres, and where its lower left corner lies on version 1's map. Up is north: Thebes above, Sparta below. */
const SCALE = 2.5, SIZE = { x: 1600, y: 1000 }, CORNER: Vec = { x: -850, y: -500 };
type Place = [x: number, y: number];
export const at = (x: number, y: number): Vec => ({ x: (x - CORNER.x) / SCALE, y: (y - CORNER.y) / SCALE });

/** Both armies as version 1 drew them up. `cut` says how many companies of a line each unit takes. */
const line = (side: Side, group: string, x: number, y: number, rest: Omit<Division, "side" | "group" | "at" | "facing">): Division => ({ side, group, at: { x, y }, facing: side === 0 ? -Math.PI / 2 : Math.PI / 2, ...rest });
const cut = (id: string, names: string[], ...abreast: number[]) => abreast.map((n, i) => ({ id: abreast.length > 1 ? `${id}-${i + 1}` : id, name: names[i], abreast: n }));
const armies: Division[] = [
  line(0, "thebans", 281.1, 130, { of: ["theban-371"], abreast: 5, files: 16, ranks: 50, gap: 1, units: cut("thebans", ["Thebans"], 5) }),
  line(0, "band", 336.1, 124, { of: ["sacred-band-371"], abreast: 2, files: 15, ranks: 10, gap: 1, units: cut("band", ["Sacred Band"], 2) }),
  line(0, "boeotians", 171.1, 165, { of: ["boeotian-371"], abreast: 9, files: 16, ranks: 8, gap: 1, units: cut("near", ["Boeotians beside the Thebans"], 9) }),
  line(0, "boeotians", 25.1, 205, { of: ["boeotian-371"], abreast: 9, files: 16, ranks: 8, gap: 1, units: cut("far", ["Boeotians on the right"], 9) }),
  line(0, "horse", 250, 70, { of: ["theban-horse-371"], abreast: 7, files: 10, ranks: 5, gap: 4, lines: 2, back: 30, units: cut("horse", ["Boeotian cavalry"], 7) }),
  line(1, "spartans", 308.4, -190, { of: ["lacedaemonian-371"], abreast: 4, files: 12, ranks: 12, gap: 1, units: cut("first-mora", ["First regiment"], 4) }),
  line(1, "spartans", 253.7, -190, { of: ["spartiate-371"], abreast: 5, files: 12, ranks: 12, gap: 1, units: cut("king", ["The king's regiment"], 5) }),
  line(1, "spartans", 181, -190, { of: ["lacedaemonian-371"], abreast: 7, files: 12, ranks: 12, gap: 1, units: cut("morai", ["Third and fourth regiments"], 7) }),
  line(1, "allies", 12.6, -190, { of: ["peloponnesian-371"], abreast: 16, files: 16, ranks: 12, gap: 1, units: cut("allies-right", ["Second allies from the left", "Allies beside the Spartans"], 8, 8) }),
  line(1, "allies", -239.4, -190, { of: ["peloponnesian-371"], abreast: 16, files: 16, ranks: 12, gap: 1, units: cut("allies-left", ["Allies on the left end", "Allies on the left"], 8, 8) }),
  line(1, "laconian-horse", 250, -135, { of: ["laconian-horse-371"], abreast: 8, files: 10, ranks: 5, gap: 4, units: cut("laconian-horse", ["Lacedaemonian cavalry"], 8) }),
  line(1, "allied-horse", -426.2, -195, { of: ["allied-horse-371"], abreast: 4, files: 10, ranks: 5, gap: 5, lines: 3, back: 26, units: cut("allied-horse", ["Cavalry of Heraclea and Phlius"], 4) }),
  line(1, "javelins", -541.2, -195, { of: ["hired-peltast-371"], abreast: 4, files: 16, ranks: 8, gap: 4, units: cut("hired", ["Hieron's hired men"], 4) }),
  line(1, "javelins", -541.2, -235, { of: ["peltast-371"], abreast: 4, files: 16, ranks: 8, gap: 4, units: cut("phocians", ["Phocian javelin men"], 4) }),
];
const { units, plan } = deploy(armies, SCALE, CORNER);

/** Everyone where he stands, or at a `post` of his own, sent along the path of his unit. */
const march = (side: Side, ways: Record<string, Place[]>, posts: Record<string, Place> = {}) =>
  plan(side, (id) => ({ path: ways[id].map((p) => at(...p)), ...(id in posts && { at: at(...posts[id]) }) }));

/** All the weight on the left, against the king himself, with the Sacred Band beside it. The horse opens the battle and comes back to the column's open flank. The right hangs back in steps, each part farther than the last. */
const epaminondas = march(0, {
  horse: [[315, 8], [495, 88]],
  thebans: [[249, -191]],
  band: [[307, -169]],
  near: [],
  far: [],
}, { band: [339, 121], near: [188, 230], far: [18, 368] });
/** For a player who leads Sparta: the horse first beats the king's horse, which stands in front of his line, and then waits beside the column. Left alone, that horse stood in the column's way or rode out as a metre more or less decided, and an army that only stood often won. The Sacred Band and the nearer Boeotians guard the two sides of the column. */
const together = march(0, {
  horse: [[485, 248], [452, -79]],
  thebans: [],
  band: [],
  near: [],
  far: [],
}, { thebans: [211, 175], band: [449, 226], near: [228, 270], far: [20, 387], horse: [297, 116] });

/** The three regiments close on the column, the first reaching round its flank, while the unwilling allies hang back and their horse rides at the far end of the enemy line. */
const cleombrotus = march(1, {
  "laconian-horse": [],
  "first-mora": [[300, 139], [324, 128], [311, 226]],
  king: [[204, 163]],
  morai: [[160, 223]],
  "allies-right-1": [[-10, 76]],
  "allies-right-2": [[14, 170]],
  "allies-left-1": [[-195, 118]],
  "allies-left-2": [[-141, 88]],
  "allied-horse": [[-397, 165], [-200, 294], [-61, 321]],
  hired: [[-479, 93]],
  phocians: [[-549, 147]],
});

export const leuctra: Scenario = {
  id: "leuctra",
  title: "Leuctra",
  date: "371 BC",
  scale: SCALE,
  other: { goal: { holds: 0, until: 330 }, plan: together },
  ground: groundOf("leuctra", SCALE, SIZE.x / SCALE, SIZE.y / SCALE, { x: CORNER.x + SIZE.x / 2, y: CORNER.y + SIZE.y / 2 }),
  armies: [
    {
      name: "Thebes", general: "Epaminondas",
      story:
        "You are Epaminondas. All Greece has made peace with Sparta except Thebes, and the king has come to finish it. His line is far longer than yours, and no Spartan line has ever been broken. You have stacked your Thebans fifty deep on one wing, opposite the king himself.",
      strength: 7304, zone: { min: at(-700, 0), max: at(740, 490) }, plan: epaminondas,
    },
    {
      name: "Sparta", general: "Cleombrotus",
      story:
        "You are Cleombrotus, king of Sparta. Only Thebes still defies you, with little more than half your numbers. But their whole left wing is one block of men, fifty deep, and it stands opposite you. Break them before evening.",
      strength: 10472, zone: { min: at(-750, -490), max: at(740, -40) }, plan: cleombrotus,
    },
  ],
  units,
  groups: {
    thebans: { name: "Thebans", leader: { name: "Epaminondas", with: "thebans" } },
    band: { name: "Sacred Band", leader: { name: "Pelopidas", with: "band" } },
    boeotians: { name: "Boeotians" },
    horse: { name: "Boeotian cavalry" },
    spartans: { name: "Spartans", leader: { name: "Cleombrotus", with: "king" } },
    allies: { name: "Allies of Sparta" },
    "laconian-horse": { name: "Lacedaemonian cavalry" },
    "allied-horse": { name: "Allied cavalry" },
    javelins: { name: "Javelin men", leader: { name: "Hieron", with: "hired" } },
  },
};

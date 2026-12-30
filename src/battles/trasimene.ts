import { groundOf } from "../ground/land.ts";
import type { Order, Plan, Scenario, Side, Vec } from "../shared/types.ts";
import { type Division, drawUp } from "./drawn-up.ts";

const v = (x: number, y: number): Vec => ({ x, y });

/** Version 1 fought Lake Trasimene with a fifth of the men. Here everything is √5 as long, so that all stand on the field, and a metre of the rules is a metre of version 1's map. */
const SCALE = Math.sqrt(5), WIDTH = 1200, HEIGHT = 1080;
/** The field's middle on version 1's map. */
const MIDDLE = v(0, -150), LOW = v(MIDDLE.x - WIDTH / 2, MIDDLE.y - HEIGHT / 2), CORNER = v(LOW.x * SCALE, LOW.y * SCALE);
/** A place on version 1's map. */
export const at = (x: number, y: number) => v(x - LOW.x, y - LOW.y);

/** A division by version 1's numbers: `x`, `y`, `gap` and `back` in its metres, `heading` in its degrees, clockwise from map up. */
const division = (side: Side, group: string, x: number, y: number, heading: number, { gap, back = 0, ...rest }: Omit<Division, "side" | "group" | "at" | "facing">): Division => ({
  side, group, at: v(x * SCALE, y * SCALE), facing: ((90 - heading) * Math.PI) / 180, gap: gap * SCALE, back: back * SCALE, ...rest,
});
const cut = (id: string, name: string, ...abreast: number[]) => abreast.map((n, i) => ({ id: abreast.length > 1 ? `${id}-${i + 1}` : id, name, abreast: n }));

/** A stretch of the Roman column: companies two abreast and `lines` behind each other, 13 files wide as they march. */
const marching = (id: string, name: string, x: number, y: number, lines: number): Division =>
  division(1, id, x, y, 55, { of: ["legionary"], abreast: 2, files: 13, ranks: 29, gap: 2, lines, back: 20, units: cut(id, name, 2) });
/** The Gauls lie a hundred metres nearer the road than in version 1, or the column would wait minutes for them. */
const GAULS = { of: ["gaul" as const], abreast: 12, files: 22, ranks: 16, gap: 0.6, lines: 2, back: 16 };
const armies: Division[] = [
  division(0, "africans", 232, 130, 212, { of: ["libyan-218"], abreast: 16, files: 11, ranks: 27, gap: 0.6, units: cut("africans-front", "Africans", 8, 8) }),
  division(0, "africans", 252, 150, 212, { of: ["libyan-218"], abreast: 14, files: 11, ranks: 27, gap: 0.6, units: cut("africans-rear", "Rear Africans", 7, 7) }),
  division(0, "iberians", 138, 268, 236, { of: ["iberian"], abreast: 8, files: 22, ranks: 16, gap: 0.6, lines: 2, back: 16, units: cut("iberians", "Iberians", 4, 4) }),
  division(0, "gauls-north", -296, 83, 128, { ...GAULS, units: cut("gauls-north", "Northern Gauls", 6, 6) }),
  division(0, "gauls-south", -306, -82, 128, { ...GAULS, units: cut("gauls-south", "Southern Gauls", 6, 6) }),
  division(0, "light", 405, 250, 205, { of: ["spearman", "balearic", "spearman"], abreast: 5, files: 42, ranks: 13, gap: 4, lines: 3, back: 24, units: cut("light", "Slingers and spearmen", 3, 2) }),
  division(0, "heavy", -385, -225, 140, { of: ["punic-horse"], abreast: 5, files: 22, ranks: 13, gap: 4, lines: 2, back: 25, units: cut("heavy-front", "Gallic and Iberian horse", 5) }),
  division(0, "heavy", -417, -187, 140, { of: ["punic-horse"], abreast: 5, files: 22, ranks: 13, gap: 4, lines: 2, back: 25, units: cut("heavy-rear", "Second line of horse", 5) }),
  division(0, "numidians", -250, 260, 160, { of: ["numidian"], abreast: 6, files: 22, ranks: 13, gap: 5, lines: 2, back: 32, units: cut("numidians", "Numidian horse", 3, 3) }),
  division(1, "velites", 152, -208, 55, { of: ["veles"], abreast: 3, files: 45, ranks: 13, gap: 4, lines: 2, back: 24, units: cut("velites", "Velites", 3) }),
  marching("van", "Picked allied foot", 74, -262, 3),
  marching("allies-right", "Right allied foot", 17, -302, 5),
  marching("first-legion", "First legion", -73, -365, 4),
  division(1, "first-legion", -140, -412, 55, { of: ["triarius"], abreast: 2, files: 13, ranks: 22, gap: 2, lines: 2, back: 17, units: cut("first-triarii", "Triarii of the first legion", 2) }),
  marching("second-legion", "Second legion", -176, -437, 4),
  division(1, "second-legion", -243, -484, 55, { of: ["triarius"], abreast: 2, files: 13, ranks: 22, gap: 2, lines: 2, back: 17, units: cut("second-triarii", "Triarii of the second legion", 2) }),
  marching("allies-left", "Left allied foot", -278, -509, 5),
  division(1, "horse", -371, -571, 66, { of: ["roman-horse"], abreast: 2, files: 11, ranks: 27, gap: 3, units: cut("roman-horse", "Roman horse", 2) }),
  division(1, "horse", -413, -590, 66, { of: ["allied-horse"], abreast: 2, files: 11, ranks: 27, gap: 3, lines: 3, back: 46, units: cut("allied-horse", "Allied horse", 2) }),
];
const placed = armies.flatMap((d) => drawUp(d, SCALE, CORNER));
/** Rome marches in column, and all of Hannibal's men but the Africans lie hidden above the road. */
const units = placed.map(({ unit }) => (unit.side === 1 ? (unit.group === "velites" ? unit : { ...unit, column: true, ...(unit.kind === "heavy" && { quality: 1.3 }) }) : unit.group === "africans" ? unit : { ...unit, ambush: true }));

const plan = (side: Side, order: (id: string, here: Vec) => Partial<Order>): Plan => placed.flatMap(({ unit, at, facing, width }): Order[] => (unit.side === side ? [{ unit: unit.id, start: { at, facing, width }, path: [], ...order(unit.id, at) }] : []));

/** The bodies as version 1 drew them up, before anybody has an order. */
export const drawnUp = plan(0, () => ({}));

/** Hannibal's plan: the Africans bar the way below the camp. When they fight, everyone who is hidden comes down on the column at once, and the horse shuts the narrows behind it. */
const paths: Record<string, Vec[]> = {
  "iberians-1": [at(180, 0), at(230, -120)], "iberians-2": [at(150, -60), at(220, -170)],
  "numidians-1": [at(-250, -350), at(-150, -330)], "numidians-2": [at(-250, -350), at(-180, -400)],
  "heavy-front": [at(-200, -430), at(60, -260)], "heavy-rear": [at(-330, -470), at(-250, -560), at(-60, -420), at(100, -300)],
};
const targets: Record<string, string> = {
  "light-1": "first-legion", "light-2": "first-legion",
  "gauls-north-1": "allies-right", "gauls-north-2": "first-legion", "gauls-south-1": "second-legion", "gauls-south-2": "allies-left",
};
const hannibal = plan(0, (id) => ({ path: paths[id] ?? [], ...(targets[id] && { target: targets[id] }) }));

/** Against a player he spreads them wider: the Gauls lie a hundred metres higher in the hills, the Numidians go for the middle of the column, and the light foot only for its head. */
const spread = hannibal.map((o): Order => {
  const { at: here } = o.start;
  if (o.unit.startsWith("gauls")) return { ...o, start: { ...o.start, at: v(here.x - 79, here.y + 62) } };
  if (o.unit.startsWith("light")) return { ...o, path: [o.unit === "light-1" ? at(320, 0) : at(290, 40)], target: undefined };
  return o.unit.startsWith("numidians") ? { ...o, path: [], target: o.unit === "numidians-1" ? "second-legion" : "allies-left" } : o;
});

/** Flaminius's march: through the narrows and along the shore toward the camp on the hill, with nobody looking into the hills. */
const ROAD = [at(-440, -590), at(-280, -505), at(-73, -360), at(80, -255), at(180, -130), at(225, 60), at(270, 250)];
const flaminius = plan(1, (_, here) => ({ path: ROAD.filter((p) => p.x > here.x + 10) }));

const men = (side: Side) => units.reduce((n, u) => n + (u.side === side ? u.companies!.count * u.companies!.files * u.companies!.ranks : 0), 0);

/** The hills over the road, the heights before it, the road by the lake, and where the head of the column has got to. */
const HILLS = { min: v(10, 425), max: v(600, 1070) }, AHEAD = { min: v(600, 640), max: v(1190, 1070) }, SHORE = { min: v(10, 10), max: v(700, 420) }, HEAD = { min: v(520, 300), max: v(860, 620) };

export const trasimene: Scenario = {
  id: "trasimene",
  title: "Lake Trasimene",
  date: "June, 217 BC",
  scale: SCALE,
  ground: groundOf("trasimene", SCALE, WIDTH, HEIGHT, v(MIDDLE.x * SCALE, MIDDLE.y * SCALE)),
  goal: { holds: 1, until: 420 },
  other: { goal: { holds: 0, until: 420 }, plan: spread },
  armies: [
    {
      name: "Carthage", general: "Hannibal",
      story:
        "You are Hannibal. The consul Flaminius is marching after you along the lake at first light, and fog lies on the shore. Only your Africans show themselves, on the hill ahead of him. Everyone else is hidden above the road, and comes down when the first of you begins to fight. Break him before evening, 7:00 from now, or he slips away.",
      strength: men(0), zone: { min: at(-590, -330), max: at(590, 380) }, plan: hannibal,
    },
    {
      name: "Rome", general: "Flaminius",
      story:
        "You are Flaminius, marching along the lake at first light in fog, one body behind the other. Hannibal's camp is on the hill ahead. Nobody has looked into the hills on your left. Beat him before evening, 7:00 from now.",
      strength: men(1), zone: { min: at(-590, -680), max: at(260, 380) }, plan: flaminius,
    },
  ],
  units,
  groups: {
    africans: { name: "Africans", leader: { name: "Hannibal", with: "africans-front-1" }, zone: AHEAD },
    iberians: { name: "Iberians", zone: AHEAD },
    "gauls-north": { name: "Northern Gauls", zone: HILLS },
    "gauls-south": { name: "Southern Gauls", zone: HILLS },
    light: { name: "Slingers and spearmen", zone: AHEAD },
    heavy: { name: "Gallic and Iberian horse", leader: { name: "Maharbal", with: "heavy-front" }, zone: HILLS },
    numidians: { name: "Numidian horse", zone: HILLS },
    velites: { name: "Velites", zone: HEAD },
    van: { name: "Picked allied foot", zone: HEAD },
    "allies-right": { name: "Right allied foot", zone: SHORE },
    "first-legion": { name: "First legion", leader: { name: "Flaminius", with: "first-legion" }, zone: SHORE },
    "second-legion": { name: "Second legion", zone: SHORE },
    "allies-left": { name: "Left allied foot", zone: SHORE },
    horse: { name: "Roman and allied horse", zone: SHORE },
  },
};

// Carries the ground of version 1's battles over: reads its scenarios and writes src/ground/lands/NAME.ts, with what the
// rules know of each worked out anew, and its heights beside it in src/ground/heights. Run it again after a change to src/ground/areas.ts.
//   npm run carry -- ../true-war/data/scenarios [NAME ...]
// A new land also needs its line in src/ground/lands.ts, and src/view/land/places/NAME.ts from version 1's viewer.
import { readFileSync, writeFileSync } from "node:fs";
import { areasOf } from "../../src/ground/areas.ts";
import { heightsOf, type Land, type Point } from "../../src/ground/land.ts";
import type { LandName } from "../../src/ground/lands.ts";

/**
 * Version 1's scenario, how many real men one of its men stood for, and how deep men wade in its river and its sea. A land
 * grows with its men, so that version 1's places times the root of `men` still fall on the same spots. Water keeps its
 * depth, and works their widths and heights. Woods keep the number of their trees, which stand farther apart and are stouter.
 */
const BATTLES: Record<LandName, { from?: string; men?: number; wades?: number; shore?: number }> = {
  cannae: { from: "cannae-full" },
  thermopylae: {},
  carrhae: {},
  marathon: {},
  leuctra: {},
  plataea: { men: 4 },
  issus: { men: 7 },
  gaugamela: { men: 10 },
  hydaspes: { men: 4 },
  // the Romans waded it breast-high in the snow
  trebia: { men: 8, wades: 1.3 },
  trasimene: { men: 5 },
  zama: { men: 5 },
  // its sea bed was measured from above and is flat
  pydna: { men: 5, shore: 0 },
  pharsalus: { men: 6 },
  alesia: { men: 10 },
  teutoburg: { men: 3 },
};

/** What version 1 wrote. What this tool cannot carry yet is refused below. */
interface Old {
  size: Point;
  slope?: Point;
  hills?: [x: number, y: number, wide: number, high: number][];
  relief?: { cell: number; decimetres: number[] };
  river?: { line: Point[]; width: number; depth: number; depths?: number[] };
  sea?: number | null;
  walls?: Land["walls"];
  works?: Land["works"]; cover?: Land["cover"]; springs?: Point[]; fog?: Land["fog"];
  north?: number; dust?: number; wet?: number; latitude?: number; season?: number; wind?: Point; heat?: number;
}
const CARRIED = ["size", "slope", "hills", "relief", "river", "sea", "walls", "works", "cover", "springs", "fog", "north", "dust", "wet", "latitude", "season", "wind", "heat"];

const [from, ...asked] = process.argv.slice(2), tenth = (n: number): number => Math.round(n * 10) / 10, rounded = ([x, y]: Point): Point => [tenth(x), tenth(y)], hundredths = ([x, y]: Point): Point => [Math.round(x * 100) / 100, Math.round(y * 100) / 100];
for (const name of (asked.length ? asked : Object.keys(BATTLES)) as LandName[]) {
  const { from: old = name, men = 1, wades, shore } = BATTLES[name], by = Math.sqrt(men), { ground, starts } = JSON.parse(readFileSync(`${from}/${old}.json`, "utf8")) as { ground: Old; starts: number };
  const unknown = Object.keys(ground).filter((k) => !CARRIED.includes(k));
  if (unknown.length) throw new Error(`${old}: nothing here carries ${unknown.join(", ")}`);
  const { size, river, sea, walls = [], works = [], cover = [], springs = [], fog, north = 0, dust = 0.5, wet = 0, latitude, season, wind } = ground;
  const { cell, unit, heights } = measured(ground), drawn: Omit<Land, "areas" | "heights"> = {
    size, grown: 1, cell, unit, ...(river && { river: winding(river, size) }), ...(typeof sea === "number" && { sea }), walls, springs,
    works: works.map(({ line, ditch, bank, fence, boughs, stakes, towers }) => ({ line, ditch, bank, fence, boughs, stakes, towers })), ...(fog && { fog }),
    cover: cover.map(({ kind, edge, height, trees }) => ({ kind, edge, height, ...(trees && { trees }) })),
    starts, north, dust, wet, ...(latitude !== undefined && { latitude }), ...(season !== undefined && { season }), ...(wind && { wind }),
  };
  const land = grown({ ...drawn, areas: areasOf(drawn, heightsOf(drawn, heights), wades, shore) }, by), { areas } = land;
  writeFileSync(new URL(`../../src/ground/lands/${name}.ts`, import.meta.url), `// Written by dev/ground/carry.ts from version 1's ${old}.json.\nimport type { Land } from "../land.ts";\n\nexport const ${name}: Land = ${told(name, land)};\n`);
  writeFileSync(new URL(`../../src/ground/heights/${name}.ts`, import.meta.url), `// Written by dev/ground/carry.ts from version 1's ${old}.json.\nexport const heights = ${JSON.stringify(heights)};\n`);
  console.log(name, land.size.map(Math.round).join(" by "), Object.entries(Object.groupBy(areas, (a) => a.kind)).map(([k, all]) => `${k} ${all!.length} (${all!.reduce((n, a) => n + a.outline.length, 0)} points)`).join(", "));
}

/** The same country with every length and height this many times as large. */
function grown(land: Omit<Land, "heights">, by: number): Omit<Land, "heights"> {
  const far = ([x, y]: Point): Point => hundredths([x * by, y * by]), { size, cell, unit, river, sea, walls, works, cover, springs, fog, areas } = land;
  return {
    ...land, size: [size[0] * by, size[1] * by], grown: by, cell: cell * by, unit: unit * by,
    ...(river && { river: { ...river, course: river.course.map(far), width: Math.round(river.width * by) } }), ...(sea !== undefined && { sea: sea * by }), ...(fog && { fog: { ...fog, top: fog.top * by } }),
    walls: walls.map((w) => ({ ...w, line: w.line.map(far) })), works: works.map((w) => ({ ...w, line: w.line.map(far) })), cover: cover.map((c) => ({ ...c, edge: c.edge.map(far), ...(c.trees && { trees: { spacing: c.trees.spacing * by, trunk: c.trees.trunk * by } }) })), springs: springs.map(far),
    areas: areas.map(({ kind, outline }) => ({ kind, outline: outline.map((p) => rounded([p[0] * by, p[1] * by])) })),
  };
}

/** One line for each entry, and one for each area. */
function told(name: string, land: Omit<Land, "heights">): string {
  const { areas, ...rest } = land;
  return `{\n${Object.entries(rest).map(([k, v]) => `  ${k}: ${JSON.stringify(v)},\n${k === "unit" ? `  heights: () => import("../heights/${name}.ts"),\n` : ""}`).join("")}  areas: [\n${areas.map((a) => `    ${JSON.stringify(a)},\n`).join("")}  ],\n}`;
}

/** Heights as measured, or, where version 1 shaped the ground by a slope and round hills, those worked out finely. */
function measured({ size, slope = [0, 0], hills = [], relief }: Old): Pick<Land, "cell" | "unit"> & { heights: string } {
  if (relief && (slope.some(Boolean) || hills.length)) throw new Error("both measured and shaped");
  if (relief) return { cell: relief.cell, unit: 0.1, heights: relief.decimetres.join(" ") };
  const cell = 20, [cols, rows] = size.map((m) => Math.round(m / cell) + 1);
  const heights = Array.from({ length: cols * rows }, (_, i) => {
    const x = (i % cols) * cell - size[0] / 2, y = Math.floor(i / cols) * cell - size[1] / 2;
    return Math.round(100 * ((x * slope[0] + y * slope[1]) / 1000 + hills.reduce((h, [a, b, wide, high]) => h + high * Math.exp(-((x - a) ** 2 + (y - b) ** 2) / wide ** 2), 0)));
  });
  return { cell, unit: 0.01, heights: heights.join(" ") };
}

/** The rounded, meandering course version 1 drew through a river's points, carried on past the edge of its map. */
function winding({ line, width, depth, depths }: NonNullable<Old["river"]>, size: Point): NonNullable<Land["river"]> {
  // version 1's sheet, a whole number of steps with a margin round the map
  const step = Math.max(2.5, (Math.max(...size) * 1.56) / 1600), long = Math.hypot(...size.map((m) => Math.round((m * 1.56) / step) * step)), p = [...line], bends: Point[] = [], held = (k: number, n: number): number => Math.max(0, Math.min(n - 1, k));
  const carry = (a: Point, b: Point): Point => {
    const d = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
    return [b[0] + ((b[0] - a[0]) / d) * long * 0.2, b[1] + ((b[1] - a[1]) / d) * long * 0.2];
  };
  for (let k = 0; k < 3; k++) p.unshift(carry(p[1], p[0])), p.push(carry(p.at(-2)!, p.at(-1)!));
  for (let i = 0; i < p.length - 1; i++) {
    const [a, b, c, e] = [i - 1, i, i + 1, i + 2].map((k) => p[held(k, p.length)]), cuts = Math.max(2, Math.ceil(Math.hypot(c[0] - b[0], c[1] - b[1]) / 22));
    for (let s = 0; s < cuts; s++) {
      const t = s / cuts, on = (k: 0 | 1): number => 0.5 * (2 * b[k] + (c[k] - a[k]) * t + (2 * a[k] - 5 * b[k] + 4 * c[k] - e[k]) * t * t + (3 * b[k] - a[k] - 3 * c[k] + e[k]) * t ** 3);
      bends.push([on(0), on(1)]);
    }
  }
  const course = bends.map((q, i): Point => {
    const a = bends[held(i - 1, bends.length)], b = bends[held(i + 1, bends.length)], d = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1, w = (Math.sin(i * 0.36) * 0.6 + Math.sin(i * 0.17 + 2) * 0.9) * 7;
    return hundredths([q[0] - ((b[1] - a[1]) / d) * w, q[1] + ((b[0] - a[0]) / d) * w]);
  });
  const deep = ([x, y]: Point): number => {
    if (!depths?.length) return depth;
    let near = Infinity, found = depth;
    for (let k = 1; k < line.length; k++) {
      const a = line[k - 1], b = line[k], dx = b[0] - a[0], dy = b[1] - a[1], t = Math.max(0, Math.min(1, ((x - a[0]) * dx + (y - a[1]) * dy) / (dx * dx + dy * dy || 1))), d = Math.hypot(x - a[0] - dx * t, y - a[1] - dy * t);
      if (d < near) [near, found] = [d, depths[k - 1] + (depths[k] - depths[k - 1]) * t];
    }
    return Math.round(found * 100) / 100;
  };
  return { course, width, depths: course.map(deep) };
}

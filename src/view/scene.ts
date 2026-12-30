import { heightsOf } from "../ground/land.ts";
import { LANDS } from "../ground/lands.ts";
import type { Scenario } from "../shared/types.ts";
import { cornerOf } from "./corner.ts";
import type { Point, Roster } from "./footage.ts";
import { forest } from "./land/forest.ts";

/** Metres between two heights the painter gets. */
const CELL = 10;

/** The battle's ground as the land painter wants it: in real metres, with the middle of the land as its origin. A battle without a land of its own is fought on a bare plain. */
export async function scene(scenario: Scenario): Promise<Pick<Roster, "scenario" | "ground">> {
  const { id, ground, scale, armies, units } = scenario, corner = cornerOf(scenario);
  const { land: name, width, height } = ground, land = name && LANDS[name], size: Point = land?.size ?? [width * scale, height * scale];
  const [cols, rows] = size.map((m) => Math.floor(m / CELL) + 1), high = land ? heightsOf(land, (await land.heights()).heights) : () => 0;
  const { starts = 9 * 60, grown = 1, river, sea, walls = [], works = [], cover = [], springs = [], fog, north, dust, wet, latitude, season, wind } = land ?? {};
  const known = { size, land: name, grown, river, sea, walls, works, cover, springs, fog, north, dust, wet, latitude, season, wind };
  return {
    scenario: {
      id, starts, longest: 7 * scale, posts: armies.flatMap((a) => a.plan.map(({ start: { at } }): Point => [corner.x + at.x * scale, corner.y + at.y * scale])),
      engines: units.reduce((n, u) => n + (u.kind === "engines" ? u.companies?.count ?? 1 : 0), 0), trees: forest(known), ground: known,
    },
    ground: { cell: CELL, cols, rows, height: Float32Array.from({ length: cols * rows }, (_, i) => high((i % cols) * CELL - size[0] / 2, Math.floor(i / cols) * CELL - size[1] / 2)) },
  };
}

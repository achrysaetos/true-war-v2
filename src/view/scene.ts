import { heightsOf } from "../ground/land.ts";
import { LANDS } from "../ground/lands.ts";
import type { Scenario } from "../shared/types.ts";
import type { Point, Roster } from "./footage.ts";

/** Metres between two heights the painter gets. */
const CELL = 10;

/** The battle's ground as the land painter wants it: in real metres, with the middle of the field as its origin. A battle without a land of its own is fought on a bare plain. */
export function scene({ id, ground, scale, armies }: Scenario): Pick<Roster, "scenario" | "ground"> {
  const { land: name, width, height } = ground, land = name && LANDS[name], size: Point = land?.size ?? [width * scale, height * scale];
  const [cols, rows] = size.map((m) => Math.floor(m / CELL) + 1), high = land ? heightsOf(land) : () => 0;
  const { starts = 9 * 60, river, sea, walls = [], north, dust, wet, latitude, season, wind } = land ?? {};
  return {
    scenario: {
      id, starts, longest: 7 * scale, posts: armies.flatMap((a) => a.plan.map(({ start: { at } }): Point => [(at.x - width / 2) * scale, (at.y - height / 2) * scale])),
      ground: { size, land: name, river, sea, walls, north, dust, wet, latitude, season, wind, fog: ground.fog && { sight: ground.fog.sight * scale } },
    },
    ground: { cell: CELL, cols, rows, height: Float32Array.from({ length: cols * rows }, (_, i) => high((i % cols) * CELL - size[0] / 2, Math.floor(i / cols) * CELL - size[1] / 2)) },
  };
}

import type { Scenario, Vec } from "../shared/types.ts";
import { hash, smooth } from "./math.ts";
import type { Point, Roster } from "./recording.ts";
import { bed, cloud, inside } from "./land/survey.ts";

/** Metres between two heights. */
const CELL = 36;
/** Metres a hill rises, and how far in from its foot it goes on rising. */
const HILL = 26, SLOPE = 400;

/** The battle's ground as the land painter wants it: in real metres, with its origin in the middle, and with heights. */
export function scene({ id, ground, scale }: Scenario): Pick<Roster, "scenario" | "ground"> {
  const { areas } = ground, width = ground.width * scale, height = ground.height * scale, size: Point = [width, height], cols = Math.round(width / CELL) + 1, rows = Math.round(height / CELL) + 1;
  const of = (kind: string): Point[][] => areas.filter((a) => a.kind === kind).map((a) => a.outline.map((p: Vec): Point => [p.x * scale - width / 2, p.y * scale - height / 2]));
  // a hill that touches the edge of the field goes on beyond it
  const hills = of("hill").map((h) => bed(h, size, 1400)), heights = new Float32Array(cols * rows);
  for (let i = 0; i < heights.length; i++) {
    const x = (i % cols) * CELL - width / 2, y = Math.floor(i / cols) * CELL - height / 2;
    heights[i] = 40 + 9 * (cloud(x / 940 + 3, y / 830 + 8) - 0.5) + hills.reduce((sum, h) => sum + (inside(h, x, y) ? HILL * smooth(0, SLOPE, within(h, x, y)) * (0.75 + 0.5 * cloud(x / 470, y / 470)) : 0), 0);
  }
  const woods = of("woods"), marshes = of("marsh"), trunks: number[] = [], gap = 9;
  woods.forEach((edge, n) => {
    for (let y = -height / 2; y < height / 2; y += gap)
      for (let x = -width / 2; x < width / 2; x += gap) {
        const k = trunks.length + x * 31 + y * 57, px = x + hash(k) * gap, py = y + hash(k + 1) * gap;
        if (inside(edge, px, py)) trunks.push(px, py, 0.2 + 0.18 * hash(k + 2), n);
      }
  });
  return {
    scenario: {
      id, starts: 9 * 60, longest: 7 * scale,
      ground: {
        size, rivers: of("river"), dust: 0.7, wet: 0,
        cover: [
          ...woods.map((edge) => ({ kind: "wood" as const, edge, height: 14, dense: 0.6, trees: { spacing: gap, trunk: 0.28 } })),
          ...marshes.map((edge) => ({ kind: "reeds" as const, edge, height: 1.6, dense: 0.6 })),
        ],
      },
    },
    ground: { cell: CELL, cols, rows, height: heights, trunks },
  };
}

/** Metres from a place to the nearest edge of an outline. */
function within(edge: Point[], x: number, y: number): number {
  return edge.reduce((least, p, k) => {
    const q = edge[(k + 1) % edge.length], dx = q[0] - p[0], dy = q[1] - p[1], t = Math.max(0, Math.min(1, ((x - p[0]) * dx + (y - p[1]) * dy) / (dx * dx + dy * dy || 1)));
    return Math.min(least, Math.hypot(x - p[0] - dx * t, y - p[1] - dy * t));
  }, Infinity);
}

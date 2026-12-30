import type { Area, Ground, Vec } from "../shared/types.ts";
import { LANDS, type LandName } from "./lands.ts";

export type Point = [number, number];

/**
 * The country a battle was fought in, in real metres from the middle of its map, x to the right and y up it. The files in
 * `lands` are written by `dev/ground/carry.ts` from version 1's scenarios.
 */
export interface Land {
  size: Point;
  /** How many times as long and high as in version 1. What stands there by the hectare, and all that lies beyond the map, is told in metres of version 1. */
  grown: number;
  /** Metres between two heights and metres to a unit of them. */
  cell: number;
  unit: number;
  /** The heights row by row from the bottom left. They are most of a land, so they are only fetched for the battle that is opened. */
  heights: () => Promise<{ heights: string }>;
  /** Its bends as drawn, and how deep it is at each of them. */
  river?: { course: Point[]; width: number; depths: number[] };
  /** Height of the water. Everything lower is sea. */
  sea?: number;
  walls: { line: Point[]; thick: number; height: number }[];
  /** Lines of field works: the bank lies left of the line with a fence on it, the ditch right of it, and stakes beyond. Widths, depths and heights in metres, rows of stakes, and metres from tower to tower. */
  works: { line: Point[]; ditch?: Point; bank?: Point; fence?: number; boughs?: number; stakes?: Point; towers?: number }[];
  /** What grows so thick that it matters, and how high. Where two overlap, the later one grows. Trees stand `spacing` metres apart. */
  cover: { kind: "wood" | "scrub" | "reeds"; edge: Point[]; height: number; trees?: { spacing: number; trunk: number } }[];
  /** Cold springs that armies drank from. */
  springs: Point[];
  /** Metres at which a man can just be made out, the height it reaches, and the minutes after the start when it thins and is gone. */
  fog?: { sight: number; top: number; lifts: Point };
  /** Minutes after midnight when the battle begins. */
  starts: number;
  /** Degrees true north lies clockwise from map up. */
  north: number;
  dust: number;
  wet: number;
  latitude?: number;
  season?: number;
  wind?: Point;
  /** What the rules know of all this. */
  areas: { kind: Area["kind"]; outline: Point[] }[];
}

/** How far outside the field its areas still reach, in the field's metres. */
const BEYOND = 40;

/** Part of a land as a battle's field: `scale` real metres to each of its metres, `width` by `height` of them, round a place on the land in real metres. */
export function groundOf(name: LandName, scale: number, width: number, height: number, middle: Vec = { x: 0, y: 0 }): Ground {
  const areas = LANDS[name].areas.map(({ kind, outline }) => ({ kind, outline: clipped(outline.map(([x, y]) => ({ x: (x - middle.x) / scale + width / 2, y: (y - middle.y) / scale + height / 2 })), width, height) }));
  return { width, height, land: name, middle, areas: areas.filter((a) => a.outline.length > 2) };
}

/** What of an outline lies on the field or just outside it. */
function clipped(outline: Vec[], width: number, height: number): Vec[] {
  const edges: ((p: Vec) => number)[] = [(p) => p.x + BEYOND, (p) => width + BEYOND - p.x, (p) => p.y + BEYOND, (p) => height + BEYOND - p.y];
  return edges.reduce((left, room) => left.flatMap((b, i) => {
    const a = left.at(i - 1)!, [from, to] = [room(a), room(b)], t = from / (from - to);
    return [...(from < 0 !== to < 0 ? [{ x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t }] : []), ...(to < 0 ? [] : [b])];
  }), outline);
}

/** Height in metres at any place, smooth through the measured ones. Beyond the map it stays as at its edge. */
export function heightsOf({ size, cell, unit }: Pick<Land, "size" | "cell" | "unit">, heights: string): (x: number, y: number) => number {
  const known = Float64Array.from(heights.split(" "), Number), [cols, rows] = size.map((m) => Math.round(m / cell) + 1);
  if (known.length !== cols * rows) throw new Error(`${known.length} heights, not ${cols} by ${rows}`);
  const weights = (t: number): number[] => [(-t * t * t + 2 * t * t - t) / 2, (3 * t * t * t - 5 * t * t + 2) / 2, (-3 * t * t * t + 4 * t * t + t) / 2, (t * t * t - t * t) / 2];
  const held = (k: number, n: number): number => Math.max(0, Math.min(n - 1, k));
  return (x, y) => {
    const u = held((x + size[0] / 2) / cell, cols), v = held((y + size[1] / 2) / cell, rows), c = Math.floor(u), r = Math.floor(v), across = weights(u - c), up = weights(v - r);
    let sum = 0;
    for (let j = 0; j < 4; j++) for (let i = 0; i < 4; i++) sum += across[i] * up[j] * known[held(r + j - 1, rows) * cols + held(c + i - 1, cols)];
    return sum * unit;
  };
}

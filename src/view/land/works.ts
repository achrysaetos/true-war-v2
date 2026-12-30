import { clamp } from "../math.ts";
import type { Land } from "../../ground/land.ts";
import type { At } from "./place.ts";

/** A line of field works: bank to the left of the line, ditch to the right, stakes beyond the ditch. */
type Work = Land["works"][number];
/** About three metres of one, straight: where it starts, which way it runs, and how much of the line lies before it. */
export interface Piece { x: number; y: number; long: number; ux: number; uy: number; work: Work; from: number }

/** Share of a ditch's width that each of its sides takes up, and metres of run for each metre of height on a bank's outer and inner face. */
const SIDE = 0.4, FACE = 0.5, BACK = 1;
/** Metres along the side of a tower. */
const TOWER = 3;
/** Metres between a palisade and the edge of its bank. */
export const THICK = 0.35;

export const piecesOf = (works: Work[]): Piece[] => works.flatMap((work) => {
  let from = 0;
  return work.line.slice(1).flatMap(([bx, by], k) => {
    const [ax, ay] = work.line[k]!, far = Math.hypot(bx - ax, by - ay), n = Math.max(1, Math.round(far / 3)), [ux, uy] = [(bx - ax) / far, (by - ay) / far], long = far / n, before = from;
    from += far;
    return Array.from({ length: n }, (_, i): Piece => ({ x: ax + ux * long * i, y: ay + uy * long * i, long, ux, uy, work, from: before + long * i }));
  });
});

/** The place `out` metres to the ditch's side of a piece and `along` metres from its start. */
export const beside = ({ x, y, ux, uy }: Piece, along: number, out: number): At => [x + ux * along + uy * out, y + uy * along - ux * out];

/** Metres behind the line at which the palisade stands. */
export const fenceOf = ({ bank: [wide, high] = [0, 0] }: Work): number => (high > 0 ? high * FACE * Math.min(1, wide / (high * (FACE + BACK))) + THICK : 0);

/** Metres of ground a work takes up behind its line and before it. */
export const reachOf = ({ ditch = [0, 0], bank = [0, 0], stakes = [0, 0] }: Work): At => [bank[0], ditch[0] + stakes[0]];

/** The middle of every tower, and which way its line runs. */
export const towersOf = (pieces: Piece[]): { at: At; turn: number }[] => pieces.flatMap((p) => {
  const every = p.work.towers ?? Infinity, k = Math.ceil(p.from / every - 1e-6) * every - p.from;
  return k < p.long - 1e-6 ? [{ at: beside(p, k, -(fenceOf(p.work) + 0.6 + TOWER / 2)), turn: Math.atan2(p.uy, p.ux) }] : [];
});

/** How far the earth lies above the old ground, `out` metres to the ditch's side of the line. */
function soil({ ditch: [dw, deep] = [0, 0], bank: [bw, high] = [0, 0] }: Work, out: number): number {
  if (out > 0) return out < dw ? -deep * Math.min(1, Math.min(out, dw - out) / (SIDE * dw)) : 0;
  if (-out >= bw || high <= 0) return 0;
  const steep = Math.min(1, bw / (high * (FACE + BACK)));
  return high * Math.min(1, -out / (high * FACE * steep), (bw + out) / (high * BACK * steep));
}

/** Digs the ditches and heaps up the banks in a sheet of heights `step` metres apart, whose first lies at `low`. */
export function dug(heights: Float32Array, cols: number, step: number, low: At, pieces: Piece[]): void {
  const near = new Map<number, { off: number; up: number }>(), rows = heights.length / cols;
  for (const p of pieces) {
    const [back, front] = reachOf(p.work), corners = [beside(p, 0, -back), beside(p, p.long, -back), beside(p, 0, front), beside(p, p.long, front)];
    const [[c0, c1], [r0, r1]] = [cols, rows].map((most, k) => {
      const at = corners.map((c) => (c[k]! - low[k]!) / step);
      return [clamp(Math.floor(Math.min(...at)), 0, most - 1), clamp(Math.ceil(Math.max(...at)), 0, most - 1)] as const;
    }) as [At, At];
    for (let r = r0; r <= r1; r++)
      for (let c = c0; c <= c1; c++) {
        const dx = c * step + low[0] - p.x, dy = r * step + low[1] - p.y, on = clamp(dx * p.ux + dy * p.uy, 0, p.long), off = Math.hypot(dx - p.ux * on, dy - p.uy * on), i = r * cols + c;
        if (off >= (near.get(i)?.off ?? Infinity)) continue;
        const out = dx * p.uy - dy * p.ux >= 0 ? off : -off;
        near.set(i, { off, up: soil(p.work, out) });
      }
  }
  for (const [i, { up }] of near) heights[i]! += up;
}

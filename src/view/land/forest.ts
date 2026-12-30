import type { Scenery } from "../footage.ts";
import { clamp, cloud, hash, inside } from "../math.ts";

/** How far the finely drawn sheet reaches past the field on each side, as a share of the field. */
export const MARGIN = 0.28;

/** Which cover of a land grows at a place, or -1. No edge of a wood is as straight as it was drawn, and each runs on a ragged stretch past the land. */
export function growing({ cover, grown, size }: Pick<Scenery["ground"], "cover" | "grown" | "size">): (x: number, y: number) => number {
  if (!cover.length) return () => -1;
  const [w, h] = [size[0] / 2, size[1] / 2], verge = Math.min(420 * grown, 1.76 * MARGIN * w, 1.76 * MARGIN * h);
  const covers = cover.map(({ edge }) => ({ edge, xs: edge.map(([x]) => x), ys: edge.map(([, y]) => y) })).map(({ edge, xs, ys }) => ({ edge, x0: Math.min(...xs), x1: Math.max(...xs), y0: Math.min(...ys), y1: Math.max(...ys) }));
  const at = (x: number, y: number): number => covers.findLastIndex(({ edge, x0, x1, y0, y1 }) => x >= x0 && x <= x1 && y >= y0 && y <= y1 && inside(edge, x, y));
  const ragged = (x: number, y: number): number => (cloud(x / 45, y / 45) - 0.5) * 60 + (cloud(x / 14 + 7, y / 14) - 0.5) * 20;
  return (x, y) => {
    const X = clamp(x, 1 - w, w - 1), Y = clamp(y, 1 - h, h - 1), out = Math.hypot(x - X, y - Y);
    return out > 1 && out > verge * (1.25 * cloud(x / 120 / grown + 5, y / 120 / grown) - 0.15) ? -1 : at(X + ragged(x, y), Y + ragged(y, x + 900));
  };
}

/** The trees of the high forest, three numbers each: x, y and metres from the middle of the trunk to its bark. */
export function forest(ground: Pick<Scenery["ground"], "cover" | "grown" | "size">): Float32Array {
  const here = growing(ground), [w, h] = ground.size.map((m) => m * (0.5 + MARGIN)), trees: number[] = [];
  let k = 1;
  const r = (a: number, b: number): number => a + (b - a) * hash(k++);
  ground.cover.forEach(({ trees: kind }, own) => {
    if (!kind) return;
    const { spacing, trunk } = kind;
    for (let y = -h; y < h; y += spacing)
      for (let x = -w; x < w; x += spacing) {
        const at = [x + r(0.15, 0.85) * spacing, y + r(0.15, 0.85) * spacing] as const;
        if (here(...at) === own) trees.push(...at, trunk * r(0.6, 1.4));
      }
  });
  return Float32Array.from(trees);
}

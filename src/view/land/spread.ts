import { clamp } from "../math.ts";

/** Every number of a grid made the mean of those within `reach` points of it, along and across. Past its edges the grid runs on as it was going, so that a slope there stays a slope. */
export function spread(from: ArrayLike<number>, cols: number, rows: number, reach: number): Float32Array<ArrayBuffer> {
  const along = (a: ArrayLike<number>, n: number, lines: number, step: number, line: number): Float32Array<ArrayBuffer> => {
    const out = new Float32Array(a.length);
    for (let l = 0; l < lines; l++) {
      const at = (k: number): number => {
        const edge = clamp(k, 0, n - 1), here = a[l * line + edge * step];
        return k === edge ? here : 2 * here - a[l * line + clamp(2 * edge - k, 0, n - 1) * step];
      };
      let sum = 0;
      for (let k = -reach; k <= reach; k++) sum += at(k);
      for (let k = 0; k < n; k++) (out[l * line + k * step] = sum / (2 * reach + 1)), (sum += at(k + reach + 1) - at(k - reach));
    }
    return out;
  };
  return along(along(from, cols, rows, 1, cols), rows, cols, cols, 1);
}

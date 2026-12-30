import type { Roster } from "../footage.ts";
import { clamp } from "../math.ts";
import { placeOf } from "./places.ts";
import { furnish, modelled, type Models } from "./props.ts";
import { Survey } from "./survey.ts";

/** What the survey of a battlefield starts from. */
export type Site = Pick<Roster, "scenario" | "ground">;

/** Everything about a battlefield that takes long to work out and never changes afterwards. */
export interface Country {
  survey: Survey;
  stands: ReturnType<typeof furnish>;
  models: Models;
  /** `Survey.shape` and `Survey.water` as the graphics chip takes them. */
  shape: Uint16Array<ArrayBuffer>;
  water: Uint16Array<ArrayBuffer>;
  /** The tooth of the paper at half the size each time. */
  grain: Uint8Array<ArrayBuffer>[];
}

export function countryOf(site: Site): Country {
  const survey = new Survey(site), stands = furnish(survey, site);
  const made = { survey, stands, models: modelled(stands.things), shape: half(survey.shape), water: half(survey.water), grain: paperGrain() };
  survey.shed();
  return made;
}

/** The last country surveyed. Another battle on the same ground need not wait for it again. */
let kept: { key: string; country: Promise<Country> } | undefined;

/** Surveys a battlefield beside the page, since it takes seconds, or on the page where no worker starts. */
export function surveyed(site: Site): Promise<Country> {
  const key = JSON.stringify([site.scenario.id, site.scenario.ground]);
  if (kept?.key !== key) kept = { key, country: beside(site).catch((why) => (console.warn(`The land is surveyed on the page itself: ${why}`), countryOf(site))) };
  return kept.country;
}

function beside({ scenario, ground }: Site): Promise<Country> {
  return new Promise((done, fail) => {
    const worker = new Worker(new URL("./country.worker.ts", import.meta.url), { type: "module" });
    worker.onerror = (e) => (e.preventDefault(), worker.terminate(), fail(e.message ?? "the worker could not be loaded"));
    worker.onmessage = ({ data }: MessageEvent<Country>) => {
      worker.terminate();
      // a message carries what an object holds, but neither its methods nor the place's own functions
      done({ ...data, survey: Object.assign(Object.create(Survey.prototype), data.survey, { place: placeOf(scenario.ground.land) }) });
    };
    worker.postMessage({ scenario, ground });
  });
}

function half(a: Float32Array): Uint16Array<ArrayBuffer> {
  const o = new Uint16Array(a.length), f = new Float32Array(1), u = new Uint32Array(f.buffer);
  for (let i = 0; i < a.length; i++) {
    f[0] = a[i]!;
    const x = u[0]!, s = (x >>> 16) & 0x8000, e = ((x >>> 23) & 255) - 112, m = (x >>> 13) & 0x3ff;
    o[i] = e <= 0 ? s : e >= 31 ? s | 0x7bff : s | (e << 10) | m;
  }
  return o;
}

/** Rag paper: soft clouds of pulp, a fine tooth, and long fibres. Tiles without a seam. */
function paperGrain(): Uint8Array<ArrayBuffer>[] {
  const n = 512, a = new Float32Array(n * n);
  let s = 7;
  const r = (): number => (s = (s * 16807) % 2147483647) / 2147483647;
  for (const [size, w] of [[128, 0.30], [32, 0.30], [8, 0.26], [4, 0.24], [2, 0.18], [1, 0.12]] as const) {
    const m = n / size, g = Float32Array.from({ length: m * m }, r);
    for (let y = 0; y < n; y++)
      for (let x = 0; x < n; x++) {
        const u = x / size, v = y / size, i = Math.floor(u), j = Math.floor(v), f = u - i, h = v - j, F = f * f * (3 - 2 * f), H = h * h * (3 - 2 * h), q = (p: number, t: number): number => g[(t % m) * m + (p % m)]!;
        a[y * n + x]! += w * ((q(i, j) * (1 - F) + q(i + 1, j) * F) * (1 - H) + (q(i, j + 1) * (1 - F) + q(i + 1, j + 1) * F) * H);
      }
  }
  for (let k = 0; k < 2600; k++) {
    let x = r() * n, y = r() * n, t = r() * 6.283;
    const w = (r() - 0.5) * 0.34, len = 14 + r() * 30;
    for (let q = 0; q < len; q++) {
      a[(Math.floor(y) & (n - 1)) * n + (Math.floor(x) & (n - 1))]! += w * Math.sin((q / len) * 3.1416);
      x += Math.cos(t);
      y += Math.sin(t);
      t += (r() - 0.5) * 0.35;
    }
  }
  let mean = 0;
  for (const v of a) mean += v / a.length;
  let level: Uint8Array<ArrayBuffer> = new Uint8Array(n * n);
  for (let i = 0; i < a.length; i++) level[i] = clamp(0.5 + (a[i]! - mean) * 0.95) * 255;
  const levels = [level];
  for (let w = n >> 1; w; w >>= 1) {
    const next = new Uint8Array(w * w);
    for (let y = 0; y < w; y++) for (let x = 0; x < w; x++) next[y * w + x] = (level[y * 4 * w + x * 2]! + level[y * 4 * w + x * 2 + 1]! + level[(y * 2 + 1) * 2 * w + x * 2]! + level[(y * 2 + 1) * 2 * w + x * 2 + 1]!) / 4;
    levels.push((level = next));
  }
  return levels;
}

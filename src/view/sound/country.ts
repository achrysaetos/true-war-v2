import { LANDS } from "../../ground/lands.ts";
import type { Land } from "../../ground/land.ts";
import type { Area, Ground, Vec } from "../../shared/types.ts";
import { clamp } from "./synth/dsp.ts";

/** What the land itself sounds like on the day. All but the wind are 0 to 1. */
export interface Country {
  /** Metres a second. */
  wind: number;
  rain: number;
  /** How much of their leaf the trees bear. */
  leaf: number;
  cicadas: number;
}

const ramp = (x: number, from: number, to: number) => clamp((x - from) / (to - from), 0, 1);

/** `rain` is how hard it is seen to rain. */
export function countryOf({ land }: Ground, rain = 0): Country {
  const { season = 0.55, latitude = 39, starts = 720, wind = [1.4, 0.6] }: Partial<Land> = land ? LANDS[land] : {};
  const hour = starts / 60, south = 1 - ramp(latitude, 43, 46), day = ramp(hour, 7.5, 10) * (1 - ramp(hour, 17.5, 19.2));
  return {
    wind: Math.hypot(...wind), rain,
    leaf: ramp(season, 0.27, 0.36) * (1 - ramp(season, 0.8, 0.9)),
    cicadas: south * day * ramp(season, 0.38, 0.46) * (1 - ramp(season, 0.72, 0.82)) * (1 - ramp(rain, 0, 0.3)),
  };
}

/** The nearest place of these kinds of ground, which is the place itself for one who stands in it. */
export function nearestOf(areas: readonly Area[], kinds: readonly Area["kind"][], from: Vec): Vec | null {
  let best: Vec | null = null, least = Infinity;
  for (const { kind, outline } of areas) {
    if (!kinds.includes(kind)) continue;
    let inside = false;
    outline.forEach((b, i) => {
      const a = outline.at(i - 1)!, vx = b.x - a.x, vy = b.y - a.y;
      if (a.y > from.y !== b.y > from.y && from.x < a.x + ((from.y - a.y) / vy) * vx) inside = !inside;
      const p = clamp(((from.x - a.x) * vx + (from.y - a.y) * vy) / (vx * vx + vy * vy || 1), 0, 1), at = { x: a.x + p * vx, y: a.y + p * vy };
      const d = Math.hypot(at.x - from.x, at.y - from.y);
      if (d < least) [least, best] = [d, at];
    });
    if (inside) return { x: from.x, y: from.y };
  }
  return best;
}

import { clamp, lerp, smooth, type V3 } from "./math.ts";

/** Sun and air for a minute of the day at a place and time of year. Where a scenario names neither: Cannae, 41 degrees north on the first of July. */
export function daylight(minute: number, ground: { north?: number; latitude?: number | null; season?: number | null }, rain = 0): { sun: V3; color: V3; sky: V3; haze: V3 } {
  const hour = ((minute / 60 - 12.1) / 12) * Math.PI, lat = ((ground.latitude ?? 41.3) * Math.PI) / 180;
  const dec = ((23.44 * Math.PI) / 180) * Math.sin(2 * Math.PI * ((ground.season ?? 0.5) - 0.218));      // counted from the spring equinox
  const alt = Math.asin(Math.sin(lat) * Math.sin(dec) + Math.cos(lat) * Math.cos(dec) * Math.cos(hour));
  const az = Math.atan2(-Math.sin(hour) * Math.cos(dec), Math.cos(lat) * Math.sin(dec) - Math.sin(lat) * Math.cos(dec) * Math.cos(hour)) + ((ground.north ?? 0) * Math.PI) / 180;
  // drawn a little lower than the truth at midday, because shadows carry the figures
  const a = Math.max(0.07, alt * 0.86), low = 1 - smooth(0.12, 0.62, a), dusk = 1 - smooth(-0.02, 0.2, alt);
  const mix = (p: V3, q: V3, k: number): V3 => [lerp(p[0], q[0], k), lerp(p[1], q[1], k), lerp(p[2], q[2], k)];
  // under rain clouds the sun is only a paler place in the sky, and nearly all the light comes from all around
  const gray = smooth(0, 0.5, rain), veil = (c: V3, sun: number, tint: V3): V3 => [0, 1, 2].map((k) => c[k]! * lerp(1, sun * tint[k]!, gray)) as V3;
  return {
    sun: [Math.sin(az) * Math.cos(a), Math.cos(az) * Math.cos(a), Math.sin(a)],
    color: veil(mix(mix([1.02, 0.985, 0.92], [1.06, 0.80, 0.55], low), [0.92, 0.58, 0.40], dusk), 0.22, [0.97, 1, 1.07]),
    sky: veil(mix(mix([0.405, 0.41, 0.475], [0.415, 0.40, 0.49], low), [0.30, 0.30, 0.42], dusk), 2.18, [1.03, 1.02, 0.95]),
    haze: veil(mix(mix([0.935, 0.916, 0.872], [0.92, 0.855, 0.77], low), [0.60, 0.50, 0.47], dusk), 0.88, [0.97, 1, 1.05]),
  };
}

/** Fog as the picture shows it: how much of the light each metre takes, and its upper edge. The watcher sees a third farther in it than the men, because he has to follow what they cannot. */
export function fogAt(fog: { sight: number; top: number; lifts: readonly [number, number] } | null | undefined, minute: number, share?: number): [number, number] {
  if (!fog) return [0, 0];
  const [from, gone] = fog.lifts;
  return [(2.2 / fog.sight) * (share ?? clamp((gone - minute) / Math.max(gone - from, 0.01))), fog.top];
}

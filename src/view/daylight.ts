import { lerp, smooth, type V3 } from "./math.ts";

/** Sun and air for a minute of the day at a place and time of year. Where a scenario names neither: Cannae, 41 degrees north on the first of July. */
export function daylight(minute: number, ground: { north?: number; latitude?: number | null; season?: number | null }): { sun: V3; color: V3; sky: V3; haze: V3 } {
  const hour = ((minute / 60 - 12.1) / 12) * Math.PI, lat = ((ground.latitude ?? 41.3) * Math.PI) / 180;
  const dec = ((23.44 * Math.PI) / 180) * Math.sin(2 * Math.PI * ((ground.season ?? 0.5) - 0.218));      // counted from the spring equinox
  const alt = Math.asin(Math.sin(lat) * Math.sin(dec) + Math.cos(lat) * Math.cos(dec) * Math.cos(hour));
  const az = Math.atan2(-Math.sin(hour) * Math.cos(dec), Math.cos(lat) * Math.sin(dec) - Math.sin(lat) * Math.cos(dec) * Math.cos(hour)) + ((ground.north ?? 0) * Math.PI) / 180;
  // drawn a little lower than the truth at midday, because shadows carry the figures
  const a = Math.max(0.07, alt * 0.86), low = 1 - smooth(0.12, 0.62, a), dusk = 1 - smooth(-0.02, 0.2, alt);
  const mix = (p: V3, q: V3, k: number): V3 => [lerp(p[0], q[0], k), lerp(p[1], q[1], k), lerp(p[2], q[2], k)];
  return {
    sun: [Math.sin(az) * Math.cos(a), Math.cos(az) * Math.cos(a), Math.sin(a)],
    color: mix(mix([1.02, 0.985, 0.92], [1.06, 0.80, 0.55], low), [0.92, 0.58, 0.40], dusk),
    sky: mix(mix([0.405, 0.41, 0.475], [0.415, 0.40, 0.49], low), [0.30, 0.30, 0.42], dusk),
    haze: mix(mix([0.935, 0.916, 0.872], [0.92, 0.855, 0.77], low), [0.60, 0.50, 0.47], dusk),
  };
}

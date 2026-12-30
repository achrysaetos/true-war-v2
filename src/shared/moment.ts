import type { Recording, UnitState } from "./types.ts";

/** Minutes and seconds, as a player reads them. */
export const clock = (seconds: number) => `${Math.floor(seconds / 60)}:${String(Math.floor(seconds % 60)).padStart(2, "0")}`;
export const duration = (r: Recording) => (r.frames.length - 1) * r.step;

/** A unit that left the field in order, as its arrow led it or with nothing left to throw, and was not driven off. */
export const wentHome = ({ doing, because }: UnitState) => doing === "gone" && (because === "path" || because === "spent");

const mix = (a: number, b: number, k: number) => a + (b - a) * k;
const turn = (a: number, b: number, k: number) => a + Math.atan2(Math.sin(b - a), Math.cos(b - a)) * k;

/** Every unit at a time between frames. */
export function moment(r: Recording, time: number): UnitState[] {
  const f = Math.max(0, Math.min(r.frames.length - 1, time / r.step));
  const i = Math.floor(f);
  const a = r.frames[i];
  if (i === r.frames.length - 1) return a;
  const k = f - i;
  return a.map((u, n) => {
    const v = r.frames[i + 1][n];
    return {
      ...u,
      at: { x: mix(u.at.x, v.at.x, k), y: mix(u.at.y, v.at.y, k) },
      facing: turn(u.facing, v.facing, k),
      width: mix(u.width, v.width, k),
      depth: mix(u.depth, v.depth, k),
      men: mix(u.men, v.men, k),
      morale: mix(u.morale, v.morale, k),
    };
  });
}

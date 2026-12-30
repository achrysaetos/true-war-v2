import type { Recording } from "../shared/types.ts";
import { clamp, turn } from "./math.ts";

/** Seconds of the rules, before and after, within which a body that turns and turns back has not turned; and over which a real turn begins and ends softly. */
const SWAY = 4, SOFT = 0.8;
/** The most, in radians, by which the drawn way may differ from the one of the rules. */
const APART = 0.6;

/** Which way each body is drawn to face: a body that hesitates between two enemies keeps its front, and one that truly turns does so when the rules say. */
export class Steady {
  private readonly course: Recording;
  private readonly sway: number;
  private readonly soft: number;
  /** For each unit and frame, how far its lasting way lies from its own at that moment. */
  private readonly off: number[][] = [];
  private readonly eased: number[][] = [];

  constructor(course: Recording) {
    this.course = course;
    this.sway = Math.round(SWAY / course.step);
    this.soft = Math.round(SOFT / course.step);
  }

  /** At a second of the rules, between their frames. */
  at(unit: number, second: number): number {
    const f = clamp(second / this.course.step, 0, this.course.frames.length - 1), i = Math.floor(f), way = this.facing(unit, i);
    return way + turn(way, this.facing(unit, Math.ceil(f))) * (f - i);
  }
  private facing(unit: number, frame: number): number {
    const own = (this.eased[unit] ??= []);
    return (own[frame] ??= this.ease(unit, frame));
  }
  private ease(unit: number, frame: number): number {
    const own = this.course.frames[frame][unit].facing;
    if (this.runs(unit, frame)) return own;
    let sum = 0, far = Math.min(this.soft, frame, this.course.frames.length - 1 - frame);
    while (far && this.runs(unit, frame + far)) far--;
    for (let f = frame - far; f <= frame + far; f++) sum += turn(own, this.course.frames[f][unit].facing) + this.lasting(unit, f);
    return own + sum / (2 * far + 1);
  }
  private lasting(unit: number, frame: number): number {
    const known = (this.off[unit] ??= []);
    if (known[frame] !== undefined) return known[frame];
    const { frames } = this.course, own = frames[frame][unit].facing, ways: number[] = [];
    // before the first moment and after the last, or once the men run, it stands as it stood
    let last = 0;
    for (let k = 0; k <= this.sway; k++) ways.push((last = frame + k < frames.length && !this.runs(unit, frame + k) ? turn(own, frames[frame + k][unit].facing) : last));
    for (let k = 1; k <= this.sway; k++) ways.push(turn(own, frames[Math.max(0, frame - k)][unit].facing));
    return (known[frame] = clamp(ways.sort((a, b) => a - b)[this.sway], -APART, APART));
  }
  private runs(unit: number, frame: number): boolean {
    const { doing } = this.course.frames[frame][unit];
    return doing === "rout" || doing === "gone";
  }
}

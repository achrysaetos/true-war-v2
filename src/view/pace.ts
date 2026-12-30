/** What is given up, in order, when a machine cannot keep up: a little sharpness and the finest sculpting of far men, and in the end some of the men who are only dots from there. */
export const QUALITY = [
  { scale: 1, detail: 1, men: 1 },
  { scale: 0.85, detail: 0.9, men: 1 },
  { scale: 0.72, detail: 0.75, men: 1 },
  { scale: 0.6, detail: 0.6, men: 1 },
  { scale: 0.6, detail: 0.6, men: 0.6 },
  { scale: 0.6, detail: 0.6, men: 0.35 },
] as const;
const SLOW = 20, FINE = 17.6, LOOK = 90;

/** Watches how long frames take and says which quality to draw at. */
export class Pace {
  level = 0;
  /** Milliseconds between frames, over the last second or two. */
  ms = 16;
  private times: number[] = [];
  private before = 0;
  private rest = 0;
  private idle = 20;
  /** Good stretches to wait before asking for more again; every relapse doubles it. */
  private wait = 6;
  private patience = 6;

  /** Takes the time since the last frame. True when the quality has changed. */
  frame(ms: number): boolean {
    if (ms < 2 || ms > 250) return false; // a hidden page or a drawn still, not a slow one
    this.times.push(ms);
    if (this.times.length < LOOK) return false;
    this.ms = this.times.sort((a, b) => a - b)[LOOK >> 1]!;
    this.times = [];
    if (this.rest > 0) this.rest--;
    if (this.before > 0) {
      // the last step down has to have paid for itself, or the drawing was not what held things up
      const helped = this.ms < this.before * 0.93;
      this.before = 0;
      if (!helped) {
        this.level--;
        this.rest = this.idle;
        this.idle *= 3;
        return true;
      }
    }
    if (this.ms > SLOW && this.level < QUALITY.length - 1 && this.rest === 0) {
      this.before = this.ms;
      this.level++;
      this.patience = this.wait = this.wait * 2;
      return true;
    }
    if (this.ms < FINE && this.level > 0 && --this.patience <= 0) {
      this.patience = this.wait;
      this.level--;
      return true;
    }
    return false;
  }
}

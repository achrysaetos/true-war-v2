/** What is given up, in order, when a machine cannot keep up: a little sharpness and the finest sculpting of far men, and in the end some of the men who are only dots from there. */
export const QUALITY = [
  { scale: 1, detail: 1, men: 1 },
  { scale: 0.85, detail: 0.9, men: 1 },
  { scale: 0.72, detail: 0.75, men: 1 },
  { scale: 0.6, detail: 0.6, men: 1 },
  { scale: 0.6, detail: 0.6, men: 0.6 },
  { scale: 0.6, detail: 0.6, men: 0.35 },
] as const;
/** Milliseconds between pictures that are too many, and few enough to ask for more. */
const SLOW = 20, FINE = 17.6;
/** Pictures looked at before judging, or fewer on a slow machine once this many milliseconds have gone by. */
const LOOK = 90, FEWEST = 10, LONG = 1500;
/** Steps down tried before deciding that the drawing is not what holds things up. A screen shows a picture only at its own beat, so the first step or two may change nothing one can measure. */
const TRIES = 3;

/** Watches how long frames take and says which quality to draw at. */
export class Pace {
  level = 0;
  /** Milliseconds between frames, over the last second or two. */
  ms = 16;
  private times: number[] = [];
  private spent = 0;
  /** Where the present attempt to be faster began, until it has paid for itself. */
  private trial: { level: number; ms: number } | null = null;
  private rest = 0;
  private idle = 20;
  /** Good stretches to wait before asking for more again; every relapse doubles it. */
  private wait = 6;
  private patience = 6;

  /** Takes the time since the last frame. True when the quality has changed. */
  frame(ms: number): boolean {
    if (ms < 2 || ms > 1000) return false; // a hidden page or a drawn still, not a slow one
    this.times.push(ms);
    this.spent += ms;
    if (this.times.length < LOOK && (this.times.length < FEWEST || this.spent < LONG)) return false;
    this.ms = this.times.sort((a, b) => a - b)[this.times.length >> 1]!;
    this.times = [];
    this.spent = 0;
    const was = this.level;
    this.judge();
    return this.level !== was;
  }

  private judge(): void {
    const { trial, ms } = this, last = QUALITY.length - 1;
    if (this.rest > 0) this.rest--;
    if (trial) {
      if (ms < trial.ms * 0.93) this.trial = null;
      else if (this.level < last && this.level - trial.level < TRIES) return void this.level++;
      else {
        this.level = trial.level;
        this.trial = null;
        this.rest = this.idle;
        this.idle *= 3;
        return;
      }
    }
    if (ms > SLOW && this.level < last && this.rest === 0) {
      this.trial = { level: this.level, ms };
      this.level++;
      this.patience = this.wait = this.wait * 2;
    } else if (ms < FINE && this.level > 0 && --this.patience <= 0) {
      this.patience = this.wait;
      this.level--;
    }
  }
}

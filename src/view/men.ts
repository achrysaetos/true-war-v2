import type { Body } from "./bodies.ts";
import { hash } from "./math.ts";

/** Ticks a second, ticks between two frames, and the same when a battle races past. */
export const RATE = 10, STEP = 5, RACING = 20;

/** Every soldier of both armies, in real metres and seconds, each by his number. */
export class Men {
  tick = 0;
  /** Each man's unit, and his place: his company, metres to the right of its middle, and his rank in it as he stands now. */
  readonly of: Uint16Array;
  readonly in: Uint16Array;
  readonly along: Float32Array;
  readonly deep: Float32Array;
  readonly x: Float32Array;
  readonly y: Float32Array;
  readonly vx: Float32Array;
  readonly vy: Float32Array;
  readonly yaw: Float32Array;
  readonly alive: Uint8Array;
  /** What the battle has done to each: his wounds, the shafts in his shield, whether he lost his horse, and until when he is thrown off his feet or his stride. */
  readonly wounds: Uint8Array;
  readonly shafts: Uint8Array;
  readonly afoot: Uint8Array;
  readonly held: Float32Array;
  /** The enemy he fights, how far off he is, and when he strikes or shoots next. */
  readonly foe: Uint32Array;
  readonly gap: Float32Array;
  readonly next: Float32Array;
  /** What he does, and since which tick. */
  readonly action: Uint8Array;
  readonly since: Uint32Array;
  /** What each man keeps for good: how he strays from his place, and how he holds himself. */
  readonly strayX: Float32Array;
  readonly strayY: Float32Array;
  readonly slant: Float32Array;
  readonly detail: Uint8Array;
  readonly drops: Float32Array;

  constructor(bodies: Body[]) {
    const n = bodies.reduce((sum, b) => sum + b.count, 0), reals = (): Float32Array => new Float32Array(n), bytes = (): Uint8Array => new Uint8Array(n), noise = (a: number): Float32Array => Float32Array.from({ length: n }, (_, i) => hash(i * a));
    this.of = new Uint16Array(n);
    this.in = new Uint16Array(n);
    bodies.forEach((b, u) => {
      this.of.fill(u, b.first, b.first + b.count);
      b.companies.forEach((c, k) => this.in.fill(k, c.first, c.first + b.each));
    });
    [this.along, this.deep, this.x, this.y, this.vx, this.vy, this.yaw] = [reals(), reals(), reals(), reals(), reals(), reals(), reals()];
    [this.held, this.gap, this.next] = [reals(), reals(), reals()];
    [this.alive, this.wounds, this.shafts, this.afoot, this.action] = [bytes(), bytes(), bytes(), bytes(), bytes()];
    this.foe = new Uint32Array(n);
    this.since = new Uint32Array(n);
    // most stand close to their places and few far from them
    const bell = (a: number): Float32Array => Float32Array.from({ length: n }, (_, i) => (hash(i * 9 + a) + hash(i * 9 + a + 3) + hash(i * 9 + a + 6) - 1.5) * 2);
    this.strayX = bell(1);
    this.strayY = bell(2);
    this.slant = noise(47).map((v) => v - 0.5);
    this.detail = Uint8Array.from(noise(43), (v) => v * 255);
    this.drops = noise(41);
  }

  get count(): number {
    return this.of.length;
  }
}

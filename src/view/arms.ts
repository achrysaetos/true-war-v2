import type { UnitState } from "../shared/types.ts";
import type { Body } from "./bodies.ts";
import { Action, isMissile, Means, NOBODY, Result, type Blow, type HorseLost } from "./footage.ts";
import { hash } from "./math.ts";
import { RATE, type Men } from "./men.ts";
import { RANGE, type Manner } from "./people.ts";
import { POINTS, type Ranks } from "./ranks.ts";

/** Seconds a man staggers, his horse rears, and he falls. */
const REELS = 0.9, REARS = 1.6, FALLS = 1;
/** Of those whom a charge on horseback, or on foot, reaches as it strikes home, the share who are thrown down or back. */
const RIDDEN = 0.6, REELED = 0.3;
/** Most wounds a living man carries, and shafts that stay in one shield. */
const WOUNDS = 4, SHAFTS = 5;
/** Metres from the middle of an elephant or a chariot to its edge. */
const BULK = 1.6;
/** The share of men who slip in between the points of pikes. */
const INSIDE = 0.15;
/** Metres across which arrows that miss come down around their mark. */
const WIDE = 20;
/** Metres a second of each missile. */
const FLIES: Partial<Record<number, number>> = { [Means.Javelin]: 19, [Means.Stone]: 34, [Means.Arrow]: 42, [Means.Bolt]: 90 };

/** What a step brings besides the men's places. */
export interface News { tick: number; blows: Blow[]; shots: Blow[]; harm: number[]; horses: HorseLost[]; done: boolean }

/** What men do to each other with their weapons, and what it leaves on them. */
export class Arms {
  private readonly bodies: Body[];
  private readonly men: Men;
  private readonly ranks: Ranks;
  /** Those who have thrown their heavy javelins. */
  private readonly thrown = new Set<number>();
  private blows: Blow[] = [];
  private shots: Blow[] = [];
  private harm: number[] = [];
  private horses: HorseLost[] = [];

  constructor(bodies: Body[], men: Men, ranks: Ranks) {
    this.bodies = bodies;
    this.men = men;
    this.ranks = ranks;
  }

  /** Begins a new step. */
  clear(): void {
    this.blows = [];
    this.shots = [];
    this.harm = [];
    this.horses = [];
  }
  /** Gives everyone his heavy javelins again. */
  rearm(): void {
    this.thrown.clear();
  }
  news(done: boolean): News {
    return { tick: this.men.tick, blows: this.blows, shots: this.shots, harm: this.harm, horses: this.horses, done };
  }

  strike(b: Body, i: number, foe: number, t: number): void {
    if (this.men.next[i] > t) return;
    const beat = Math.round(t * RATE), roll = hash(i * 131 + beat), means = b.companies[this.men.in[i]].manner.strikes[hash(i * 17 + beat) < 0.75 ? 0 : 1], lands = t + 0.45;
    this.men.next[i] = t + 1.3 + 1.8 * hash(i * 7 + beat);
    const o = this.bodies[this.men.of[foe]], tick = Math.round(lands * RATE), part = Math.floor(hash(i * 19 + beat) * 4), up = this.men.held[foe] === 0, rides = o.manner.mounted && !this.men.afoot[foe];
    // an elephant or a team throws down whoever it reaches
    if (b.manner.drives && !o.manner.drives && up && roll < 0.6) {
      this.blow({ tick, from: i, on: foe, x0: this.men.x[i], y0: this.men.y[i], x1: this.men.x[foe], y1: this.men.y[foe], flight: 6, means, result: Result.Knocked, part });
      return this.jolt(foe, rides ? Action.Rear : Action.Fall, tick, rides ? REARS : FALLS);
    }
    // a charge that has just struck home rides men down, throws horses back, and makes ranks reel even where it comes on foot
    if (b.drives > t && up && !o.manner.drives && roll < (b.manner.mounted ? RIDDEN : REELED)) {
      const down = !rides && b.manner.mounted && !o.manner.pike;
      this.blow({ tick, from: i, on: foe, x0: this.men.x[i], y0: this.men.y[i], x1: this.men.x[foe], y1: this.men.y[foe], flight: 4, means, result: down ? Result.Knocked : Result.Shield, part });
      return this.jolt(foe, rides ? Action.Rear : down ? Action.Fall : Action.Stagger, tick, rides ? REARS : down ? FALLS : REELS);
    }
    const result = roll < 0.56 ? Result.Shield : roll < 0.7 ? Result.Parried : roll < 0.8 ? Result.LeanedBack : roll < 0.89 ? Result.Armour : roll < 0.965 ? Result.Missed : roll < 0.98 ? Result.Wound : up && !rides ? Result.Knocked : Result.Shield;
    this.blow({ tick, from: i, on: foe, x0: this.men.x[i], y0: this.men.y[i], x1: this.men.x[foe], y1: this.men.y[foe], flight: 4, means, result, part });
    if (result === Result.Knocked) this.jolt(foe, Action.Fall, tick, FALLS);
    else if (result === Result.Wound) {
      this.hurt(foe, tick, part);
      if (rides && up && !o.manner.drives && hash(i * 23 + beat) < 0.3) this.unhorse(foe, tick), this.jolt(foe, Action.HorseFall, tick, FALLS);
      else if (up) this.jolt(foe, rides ? Action.Rear : Action.Stagger, tick, rides ? REARS : REELS);
    } else if (up && roll < 0.05) this.jolt(foe, rides ? (o.manner.mounted && !b.manner.mounted ? Action.Refuse : Action.Rear) : Action.Stagger, tick, rides ? REARS : REELS);
  }
  /** Skirmishers throw at the body before them, for as long as the rules let them. */
  shoot(b: Body, i: number, s: UnitState, out: number, t: number): void {
    const { throws } = b.companies[this.men.in[i]].manner;
    // only from where a man's arm reaches: those still on their way out hold on to theirs
    if (!throws || this.men.next[i] > t || Math.hypot(this.men.vx[i], this.men.vy[i]) > 2.5) return;
    const beat = Math.round(t * RATE), far = RANGE[throws]! * (0.75 + 0.5 * hash(i * 29 + beat)), way = s.facing + (hash(i * 31 + beat) - 0.5) * 0.3, [px, py] = this.ranks.post(b, s, i, out);
    if (Math.hypot(px - this.men.x[i], py - this.men.y[i]) > 15) return;
    this.men.next[i] = t + 4 + 5 * hash(i * 7 + beat);
    const on = hash(i * 53 + beat) < 0.5 ? this.target(i, s.foe, 1.3 * reachOf(b)) : NOBODY;
    if (on === NOBODY) this.hurl(i, on, this.men.x[i] + Math.cos(way) * far, this.men.y[i] + Math.sin(way) * far, throws, t);
    else this.hurl(i, on, this.men.x[on], this.men.y[on], throws, t);
  }
  /** One of a crew shoots its scorpion, which stands before him, and the others wind it for him. */
  release(b: Body, i: number, s: UnitState, t: number): void {
    const { first } = b.companies[this.men.in[i]], middle = first + (b.plan.files >> 1), { living } = this.bodies[s.foe];
    if (i !== middle || this.men.next[i] > t || !living.length) return;
    const beat = Math.round(t * RATE), on = living[Math.floor(hash(i * 59 + beat) * living.length)];
    this.men.next[i] = t + 8 + 4 * hash(i * 7 + beat);
    this.hurl(i, on, this.men.x[on], this.men.y[on], Means.Bolt, t);
  }
  /** Archers of every rank shoot over those before them, as far as the enemy stands, and at a gallop too. */
  loose(i: number, unit: number, t: number): void {
    const { living } = this.bodies[unit];
    if (this.men.next[i] > t || !living.length) return;
    const beat = Math.round(t * RATE), on = living[Math.floor(hash(i * 59 + beat) * living.length)], hits = hash(i * 53 + beat) < 0.3, wide = (salt: number): number => (hits ? 0 : (hash(i * salt + beat) - 0.5) * WIDE);
    this.men.next[i] = t + 4 + 5 * hash(i * 7 + beat);
    this.hurl(i, hits ? on : NOBODY, this.men.x[on] + wide(29), this.men.y[on] + wide(31), Means.Arrow, t);
  }
  /** Someone in the first ranks of a unit whom a man can reach, if a few glances find him. */
  target(i: number, unit: number, most: number): number {
    const { living } = this.bodies[unit];
    for (let k = 0; k < 6 && living.length; k++) {
      const o = living[Math.floor(hash(i * 59 + k + this.men.tick) * living.length)];
      if (this.men.deep[o] < 6 && Math.hypot(this.men.x[o] - this.men.x[i], this.men.y[o] - this.men.y[i]) < most) return o;
    }
    return NOBODY;
  }
  /** Heavy javelins, thrown once by the front ranks on the way in. */
  volley(b: Body, i: number, s: UnitState, t: number): void {
    if (this.thrown.has(i) || t < this.men.next[i]) return;
    const { front } = this.bodies[s.foe];
    let on = NOBODY, least = 26;
    for (let k = 0; k < 6 && front.length; k++) {
      const o = front[Math.floor(hash(i * 29 + k) * front.length)], d = Math.hypot(this.men.x[o] - this.men.x[i], this.men.y[o] - this.men.y[i]);
      if (d < least) (least = d), (on = o);
    }
    if (on === NOBODY) return;
    this.men.next[i] = t + 1.2;
    this.thrown.add(i);
    const hits = hash(i * 37) < 0.55;
    this.hurl(i, hits ? on : NOBODY, this.men.x[on] + (hits ? 0 : (hash(i + 5) - 0.5) * 6), this.men.y[on] + (hits ? 0 : (hash(i + 6) - 0.5) * 6), b.companies[this.men.in[i]].manner.throws ?? Means.Javelin, t + 0.5 * hash(i * 31));
  }
  private hurl(i: number, on: number, x1: number, y1: number, means: number, t: number): void {
    const far = Math.hypot(x1 - this.men.x[i], y1 - this.men.y[i]), flight = flightOf(far, means), hits = on !== NOBODY || hash(i * 37 + Math.round(t * RATE)) < 0.55, tick = Math.round((t + 0.7) * RATE) + flight;
    if (on !== NOBODY) this.stick(on, tick, means);
    this.blow({ tick, from: i, on, x0: this.men.x[i], y0: this.men.y[i], x1, y1, flight, means, result: hits ? Result.Shield : Result.Missed, part: 1 });
  }
  private blow(b: Blow): void {
    (isMissile(b.means) ? this.shots : this.blows).push(b);
  }
  /** The stroke by which a man falls to the enemy before him. */
  kill(from: number, on: number, tick: number): void {
    const { x, y, of } = this.men;
    this.blow({ tick, from, on, x0: x[from], y0: y[from], x1: x[on], y1: y[on], flight: 4, means: this.bodies[of[from]].manner.strikes[0], result: Result.Kill, part: Math.floor(hash(on) * 3) });
  }
  /** The missile that a man falls by at a tick, from somewhere among those who shoot at his unit. */
  shot(by: number, on: number, tick: number): void {
    const { living, manner: { throws } } = this.bodies[by], from = living[Math.floor(hash(on * 67 + tick) * living.length)];
    if (from === undefined || throws === undefined) return;
    this.blow({ tick, from, on, x0: this.men.x[from], y0: this.men.y[from], x1: this.men.x[on], y1: this.men.y[on], flight: flightOf(Math.hypot(this.men.x[on] - this.men.x[from], this.men.y[on] - this.men.y[from]), throws), means: throws, result: Result.Kill, part: Math.floor(hash(on) * 2) });
  }
  hurt(i: number, tick: number, part: number): void {
    if (this.men.wounds[i] < WOUNDS) this.men.wounds[i]++, this.harm.push(tick, i, part, 0);
  }
  /** A shaft stays in his shield, unless he carries it on his back to shoot. */
  stick(i: number, tick: number, means: number): void {
    if (means === Means.Stone || this.men.shafts[i] >= SHAFTS || this.bodies[this.men.of[i]].companies[this.men.in[i]].manner.throws === Means.Arrow) return;
    this.men.shafts[i]++;
    this.harm.push(tick, i, 1, means === Means.Arrow ? 2 : 1);
  }
  unhorse(i: number, tick: number): void {
    this.men.afoot[i] = 1;
    this.horses.push({ tick, on: i, x: this.men.x[i], y: this.men.y[i], facing: Math.round((this.men.yaw[i] / (2 * Math.PI)) * 256) & 255, fell: 1 });
  }
  /** Throws a man off his feet or his stride from a tick on. */
  jolt(i: number, action: number, tick: number, seconds: number): void {
    if (!this.men.alive[i]) return;
    this.men.action[i] = action;
    this.men.since[i] = tick;
    this.men.held[i] = tick / RATE + seconds;
  }
  private manner(i: number): Manner {
    return this.bodies[this.men.of[i]].manner;
  }
  /** Metres at which a man stands from an enemy he fights. */
  keeps(i: number, foe: number, m: Manner): number {
    const { drives, pike } = this.manner(foe);
    return drives ? m.reach + BULK : pike && !m.pike && hash(i * 83) > INSIDE ? POINTS : m.reach;
  }
}

/** Metres from which a unit lets its missiles go. */
export const reachOf = (b: Body): number => RANGE[b.manner.throws ?? Means.Javelin]!;
const flightOf = (far: number, means: number): number => Math.max(4, Math.round((far / FLIES[means]!) * RATE));

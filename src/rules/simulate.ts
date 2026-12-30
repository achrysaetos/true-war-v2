import type { Cause, Doing, Happening, Recording, Scenario, Side, Simulate, UnitState, Vec } from "../shared/types.ts";
import { type Body, type Face, gap, gapTo, muster, near, overlap, resize, tidy, trim } from "./body.ts";
import { PACE, RULES } from "./kinds.ts";
import { REACHED, type Ways, waysOf } from "./ways.ts";
import { atan2, cos, length, sin } from "./trig.ts";

const TICK = 0.2;
const TICKS_A_FRAME = 2;
/** Places along a front that are asked whether they reach an enemy. */
const FILES = 9;
/** How near another unit must be to matter this tick, and how near an enemy to be watched. */
const NEXT = 14;
/** Turns a fleeing unit tries, one after the other. */
const ESCAPES = [0, 0.5, -0.5, 1, -1, 1.5, -1.5, 2.1, -2.1, 2.7, -2.7];
const WATCH = 82;
/** How far before its front a unit looks for an enemy to charge. */
const AHEAD = [5, 20];
const HIT = ["front", "flank", "flank", "rear"] as const;
const HARM = HIT.map((h) => RULES.hit[h]);

/** Causes that go on once the fight in front begins. After any other, the unit fights because an enemy stood in its way. */
const KEEPS = new Set<Cause>(["faces", "strikes", "next", "horn", "target"]);

const clamp = (n: number, low: number, high: number) => Math.max(low, Math.min(high, n));

/**
 * Fights the battle. Each tick has five steps, and each step reads what the one before left for every unit, so neither
 * side ever moves first: who touches whom, what each unit does about it, moving, harm, and breaking.
 */
export const simulate: Simulate = (scenario, plans) => new Battle(scenario, plans).fight();

class Battle {
  scenario: Scenario;
  bodies: Body[];
  sides: [number[], number[]];
  home: { x: number; y: number };
  ways: Ways | null;
  slow: { foot: number; horse: number; outline: { x: number; y: number }[]; box: [number, number, number, number] }[];
  time = 0;
  still = 0;
  horn = false;
  over = -1;
  winner: Side | null = null;
  ending = "";
  happenings: Happening[] = [];
  /** When unit a last struck unit b on each side, at a * n + b. */
  lastHit: Float64Array;
  harmBy: Float64Array;
  frights: number[];
  on = [0, 0, 0, 0];
  before: Claim[];
  last: UnitState[] = [];
  xs: Float64Array;
  ys: Float64Array;
  rounds: Float64Array;
  /** For each unit those within reach of a step, friend or foe, and the enemies it may have to watch. */
  beside: Int32Array[];
  foes: Int32Array[];
  pushX: Float64Array;
  pushY: Float64Array;
  /** When each unit last did each reflex, so that one going on is told once. */
  told = new Map<string, number>();

  constructor(scenario: Scenario, plans: Parameters<Simulate>[1]) {
    this.scenario = scenario;
    this.bodies = scenario.units.map((unit) => {
      const order = plans[unit.side].find((o) => o.unit === unit.id);
      if (!order) throw new Error(`No order for ${unit.id}`);
      return muster(unit, order);
    });
    this.bodies.forEach((b) => (b.prey = b.quarry = b.order.target ? scenario.units.findIndex((u) => u.id === b.order.target) : -1));
    const n = this.bodies.length;
    this.lastHit = new Float64Array(n * n * 3).fill(-Infinity);
    this.harmBy = new Float64Array(n * n);
    this.frights = this.bodies.map(() => 0);
    this.before = this.bodies.map(() => ({ doing: "stand", prey: -1, face: 0, since: 0, foe: -1, pinned: false }));
    [this.xs, this.ys, this.rounds] = [new Float64Array(n), new Float64Array(n), new Float64Array(n)];
    // Each list begins with how long it is.
    this.beside = this.bodies.map(() => new Int32Array(n + 1));
    this.foes = this.bodies.map(() => new Int32Array(n + 1));
    this.pushX = new Float64Array(n);
    this.pushY = new Float64Array(n);
    const of = (side: Side) => this.bodies.flatMap((b, i) => (b.unit.side === side ? [i] : []));
    this.sides = [of(0), of(1)];
    this.home = homeward(scenario, this.bodies);
    this.ways = waysOf(scenario.ground);
    this.slow = scenario.ground.areas.map(({ kind, outline }) => {
      const [xs, ys] = [outline.map((p) => p.x), outline.map((p) => p.y)];
      return { ...PACE[kind], outline, box: [Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys)] };
    });
  }

  fight(): Recording {
    const frames = [this.frame()];
    for (let tick = 1; this.over < 0 || this.time < this.over + RULES.after; tick++) {
      this.time = tick * TICK;
      this.measure();
      this.touch();
      this.decide();
      this.move();
      this.hurt();
      this.settle();
      if (tick % TICKS_A_FRAME === 0) frames.push(this.frame());
    }
    const lost: [number, number] = [0, 0];
    for (const b of this.bodies) lost[b.unit.side] += b.unit.men - b.men;
    return {
      step: TICK * TICKS_A_FRAME,
      frames,
      happenings: this.happenings,
      outcome: { winner: this.winner, time: this.over, why: this.ending, lost: [Math.round(lost[0]), Math.round(lost[1])] },
    };
  }

  /** What every screen reads. A unit in which nothing changed keeps the state it had. */
  frame(): UnitState[] {
    this.last = this.bodies.map((b, i) => {
      const was = this.last[i];
      const hit = b.strike > 0 && b.fled < 0 ? HIT[b.hit] : null;
      const morale = b.health / b.fresh;
      const same = was && was.at.x === b.x && was.at.y === b.y && was.men === b.men && was.morale === morale && was.doing === b.doing && was.because === b.because && was.foe === b.foe && was.hit === hit && was.width === b.halfWidth * 2;
      const facing = atan2(b.fy, b.fx);
      if (same && was.facing === facing) return was;
      return {
        at: { x: b.x, y: b.y }, facing, width: b.halfWidth * 2, depth: b.halfDepth * 2,
        men: b.men, morale, doing: b.doing, because: b.because, foe: b.foe, hit,
      };
    });
    return this.last;
  }

  tell(kind: Happening["kind"], unit: number, foe: number, what?: string) {
    const { x, y } = this.bodies[unit];
    this.happenings.push({ time: this.time, kind, unit, foe, at: { x, y }, ...(what && { what }) });
  }

  /** Most units are far from each other, so every step looks only at those listed here. */
  measure() {
    const { bodies, xs, ys, rounds, beside, foes } = this;
    const n = bodies.length;
    for (let i = 0; i < n; i++) {
      const b = bodies[i];
      xs[i] = b.x;
      ys[i] = b.y;
      rounds[i] = b.fled < 0 ? b.round : -Infinity;
      beside[i][0] = foes[i][0] = 0;
    }
    for (let i = 0; i < n; i++) {
      if (rounds[i] < 0) continue;
      const x = xs[i];
      const y = ys[i];
      const round = rounds[i];
      const { side } = bodies[i].unit;
      for (let j = i + 1; j < n; j++) {
        const dx = xs[j] - x;
        const dy = ys[j] - y;
        const apart = dx * dx + dy * dy;
        const wide = round + rounds[j] + WATCH;
        if (wide < 0 || apart > wide * wide) continue;
        if (side !== bodies[j].unit.side) {
          foes[i][++foes[i][0]] = j;
          foes[j][++foes[j][0]] = i;
        }
        const near = wide - WATCH + NEXT;
        if (apart > near * near) continue;
        beside[i][++beside[i][0]] = j;
        beside[j][++beside[j][0]] = i;
      }
    }
  }

  /** Who reaches whom, with how many metres of front, and on which side. */
  touch() {
    for (const b of this.bodies) {
      if (b.frontFoe >= 0) [b.lastFoe, b.lastFace] = [b.frontFoe, b.frontFace];
      b.metres = b.wide = b.strike = b.harm = 0;
      b.frontFoe = b.striker = b.touch = -1;
      b.hit = 0;
      b.weight = b.fled < 0 ? (b.unit.men * b.kind.mass) / (b.halfWidth * 2) : 0;
    }
    for (const b of this.bodies) {
      if (b.behind < 0) continue;
      let front = b.behind;
      // The next one behind him adds half as much again, and so on.
      let share = RULES.support;
      for (let hops = 0; this.bodies[front].behind >= 0 && hops < this.bodies.length; hops++) [front, share] = [this.bodies[front].behind, share * RULES.support];
      this.bodies[front].weight += trim((share * b.unit.men * b.kind.mass) / (b.halfWidth * 2));
    }
    for (const i of this.sides[0]) {
      const a = this.bodies[i];
      if (a.fled >= 0) continue;
      const list = this.beside[i];
      for (let at = 1; at <= list[0]; at++) {
        const j = list[at];
        const b = this.bodies[j];
        if (b.unit.side === 0) continue;
        const o = overlap(a, b, RULES.lap * 1.5);
        if (!o) continue;
        const touching = !a.kind.shy && !b.kind.shy && o.deep > RULES.lap * 1.5 - 1.5;
        if (touching && (a.touch < 0 || this.nearer(a, j, a.touch))) a.touch = j;
        if (touching && (b.touch < 0 || this.nearer(b, i, b.touch))) b.touch = i;
        this.reach(i, j);
        this.reach(j, i);
      }
    }
  }

  nearer(b: Body, j: number, k: number) {
    const [one, two] = [this.bodies[j], this.bodies[k]];
    const [near, other] = [length(one.x - b.x, one.y - b.y), length(two.x - b.x, two.y - b.y)];
    // Of two just as near it takes the one more to its left, and not the one listed first.
    return near !== other ? near < other : (one.y - two.y) * b.fx - (one.x - two.x) * b.fy > 0;
  }

  /** The one of `who` still in the field that `measure` finds nearest, and how near, or -1 when nobody is nearer than `most`. */
  closest(b: Body, who: ArrayLike<number>, measure: (other: Body, j: number) => number, most = Infinity): [number, number] {
    let best = -1;
    let least = most;
    for (let at = 0; at < who.length; at++) {
      const j = who[at];
      const other = this.bodies[j];
      if (other.fled >= 0) continue;
      const g = measure(other, j);
      if (g < least || (best >= 0 && g === least && this.nearer(b, j, best))) [best, least] = [j, g];
    }
    return [best, least];
  }

  /** Whether enemy j counts for more than k. Between equals the nearer one does, never the one listed first. */
  beats(b: Body, much: number, most: number, j: number, k: number) {
    return much > most + 1e-6 || (k >= 0 && much > most - 1e-6 && this.nearer(b, j, k));
  }

  reach(i: number, j: number) {
    const [a, b] = [this.bodies[i], this.bodies[j]];
    if (a.kind.shy) return;
    // The middle of a's front and one step along it, as b sees them: how far ahead of b, and how far to b's left.
    const x = a.x + a.fx * a.halfDepth - b.x;
    const y = a.y + a.fy * a.halfDepth - b.y;
    const [u0, v0] = [x * b.fx + y * b.fy, y * b.fx - x * b.fy];
    const facing = a.fx * b.fx + a.fy * b.fy;
    const turned = a.fy * b.fx - a.fx * b.fy;
    const on = this.on;
    on[0] = on[1] = on[2] = on[3] = 0;
    for (let k = 0; k < FILES; k++) {
      const aside = ((k + 0.5) / FILES) * 2 * a.halfWidth - a.halfWidth;
      const u = u0 - turned * aside;
      const v = v0 + facing * aside;
      const ahead = Math.abs(u) - b.halfDepth;
      const beside = Math.abs(v) - b.halfWidth;
      if (Math.min(ahead, beside) > RULES.reach || Math.max(ahead, beside) > RULES.lap) continue;
      // The enemy must lie before this file and not behind its back.
      const cu = clamp(u, -b.halfDepth, b.halfDepth) - u;
      const cv = clamp(v, -b.halfWidth, b.halfWidth) - v;
      if (cu * facing + cv * turned < -0.5) continue;
      const end: Face = u > 0 ? 0 : 3;
      const flank: Face = v > 0 ? 1 : 2;
      if (ahead > 0 && beside > 0) on[facing < -0.5 ? 0 : facing > 0.5 ? 3 : flank]++;
      else on[ahead > beside ? end : flank]++;
    }
    const files = on[0] + on[1] + on[2] + on[3];
    if (!files) return;
    let face: Face = 0;
    for (const f of [1, 2, 3] as const) if (on[f] > on[face]) face = f;
    const each = (2 * a.halfWidth) / FILES;
    // On a side or a back the whole front crowds in, however narrow the place.
    if (face !== 0) on[face] = FILES - files + on[face];
    const metres = (face === 0 ? files : FILES) * each;
    // Skirmishers are hurt in passing. They cannot stop anybody.
    const wide = metres * (j !== a.lastFoe ? 1 : metres < RULES.pinned ? 2 : 100);
    if (!b.kind.shy && this.beats(a, wide, a.wide, j, a.frontFoe)) [a.frontFoe, a.frontFace, a.metres, a.wide] = [j, face, metres, wide];

    let harm = 0;
    const wall = this.ways && face === 0 && this.shelters(b, a) ? RULES.wall : 1;
    const barred = a.kind.mounted && !b.kind.mounted && b.health >= b.fresh * RULES.shaken;
    for (const f of [0, 1, 2, 3] as const) {
      const poor = f === 0 ? (barred ? RULES.horseOnFront : 1) * b.kind.guard * wall : 1;
      harm += on[f] * each * HARM[f] * poor;
    }
    let done = harm * a.kind.attack * TICK;
    if ((a.gives && a.struck) || (b.gives && b.struck)) done *= RULES.givingGround;
    if (!a.fighting && a.run >= RULES.run && a.kind.charge > 0) {
      const stopped = face === 0 && barred;
      if (!stopped) {
        done += harm * a.kind.charge;
        a.landed = true;
        this.tell("charge", i, j);
      }
    }
    done = trim(done * a.quality);
    b.harm += done;
    this.harmBy[j * this.bodies.length + i] += done;
    if (this.beats(b, harm, b.strike, i, b.striker)) [b.striker, b.strike] = [i, harm];
    if (HARM[face] > HARM[b.hit]) b.hit = face;
    const where = face === 0 ? 0 : face === 3 ? 2 : 1;
    const key = (i * this.bodies.length + j) * 3 + where;
    if (this.time - this.lastHit[key] > 10) this.tell((["contact", "flank", "rear"] as const)[where], i, j);
    this.lastHit[key] = this.time;
  }

  decide() {
    const { before } = this;
    // Whoever flees from a charge is never held, so without this it would land again at every tick.
    for (const b of this.bodies) if (b.landed) [b.run, b.landed] = [0, false];
    this.bodies.forEach((b, i) => {
      const claim = before[i];
      claim.doing = b.doing;
      claim.prey = b.prey;
      claim.face = b.face;
      claim.since = b.since;
      claim.foe = b.foe;
      if (b.metres > 0) b.fought = this.time;
      claim.pinned = this.time - b.fought < 3;
    });
    this.bodies.forEach((b, i) => {
      if (b.doing === "gone") return;
      const was = b.because;
      b.vx = b.vy = 0;
      b.wx = b.fx;
      b.wy = b.fy;
      b.rate = b.kind.turn;
      b.behind = -1;
      b.fighting = b.metres > 0;
      this.choose(i, b, before);
      if (b.doing !== "march" && b.doing !== "charge") b.run = 0;
      if (b.because !== was) this.reflex(i, b);
    });
  }

  reflex(i: number, b: Body) {
    const what: Partial<Record<Cause, string>> = {
      faces: "turns to face", strikes: "strikes from its place", returns: "goes back to its place", next: "goes for the next enemy",
      supports: "backs up a friend", gives: "gives ground", evades: "steps back", spent: "goes home, out of missiles", refills: "rides for more arrows", horn: "answers the horn",
    };
    if (!what[b.because]) return;
    const key = `${i} ${b.because}`;
    if (this.time - (this.told.get(key) ?? -Infinity) > 15) this.tell("reflex", i, b.foe, what[b.because]);
    this.told.set(key, this.time);
  }

  choose(i: number, b: Body, before: Claim[]) {
    const say = (doing: Doing, because: Cause, foe = -1) => {
      b.doing = doing;
      b.because = because;
      b.foe = foe;
    };
    if (b.fled >= 0) return this.flee(b);
    if (this.over >= 0) return say("stand", "over");

    if (b.kind.refill && b.missiles <= 0 && this.refill(i, b, before, say)) return;
    if (b.kind.shy && b.kind.missile && b.missiles <= 0) {
      const [hx, hy] = this.homeOf(b);
      this.go(b, b.x + hx * 50, b.y + hy * 50, b.kind.speed);
      if (!this.inside(b, b.x + hx * 11, b.y + hy * 11)) this.leave(b);
      else say("fallBack", "spent");
      return;
    }
    const waits = b.next >= b.route.length && this.time - b.fought > 3 && b.because !== "strikes" && b.because !== "next" && b.because !== "target";
    if ((b.missiles > 0 || b.kind.carries) && (!this.horn || b.kind.carries) && (b.kind.shy || waits) && this.evade(b, before, say)) {
      this.aim(i, b);
      return;
    }

    b.held = b.metres >= RULES.pinned || (b.metres > 0 && (b.held || b.striker === b.frontFoe));
    const lately = this.time - b.fought;
    // Struck by another it lets go of him sooner, but not at once, or it would turn to and fro between them.
    const last = b.held || b.lastFoe < 0 || (b.striker >= 0 && b.striker !== b.lastFoe && lately >= 3) ? null : this.bodies[b.lastFoe];
    if (last && last.fled < 0 && lately < 6 && gap(b, last, lately < 3 ? RULES.letGo : RULES.reach) < Infinity) {
      // He is out of reach for a moment only: it turns to him and follows him up.
      [b.frontFoe, b.held] = [b.lastFoe, true];
    }
    const mate = b.mate >= 0 && this.time < b.stays ? this.bodies[b.mate] : null;
    if (mate && mate.fled < 0 && (before[b.mate].pinned || before[b.mate].doing === "support") && (!b.held || b.frontFoe === mate.lastFoe) && (b.striker < 0 || b.striker === mate.lastFoe) && gap(b, mate, 14) < Infinity) return this.support(b, b.mate);
    if (b.held && !b.gives) {
      const ahead = this.friendAhead(i, b, before);
      if (ahead >= 0 && this.bodies[ahead].frontFoe === b.frontFoe) return this.support(b, ahead);
    }
    if (b.held) {
      const foe = this.bodies[b.frontFoe];
      const [nx, ny] = normal(foe, b.frontFace);
      if (b.metres > 0) [b.wx, b.wy] = [-nx, -ny];
      else this.lookAt(b, foe);
      b.rate = RULES.square;
      if (b.gives) {
        b.struck = true;
        if (this.step(b, RULES.give, false)) return say("fallBack", "gives", b.frontFoe);
      }
      const pace = b.metres > 0 || gap(b, foe, RULES.reach) < Infinity ? RULES.press : b.kind.speed;
      b.vx = b.fx * pace;
      b.vy = b.fy * pace;
      return say("fight", KEEPS.has(b.because) ? b.because : "meets", b.frontFoe);
    }
    const struckBy = b.striker >= 0 ? b.striker : b.touch;
    // Struck by two, it finishes turning to the first, or it would turn to and fro between them.
    const turning = (metres: number) => b.because === "faces" && b.prey >= 0 && this.bodies[b.prey].fled < 0 && gap(b, this.bodies[b.prey], metres) < Infinity;
    const facing = turning(struckBy >= 0 ? RULES.lap + RULES.reach : RULES.letGo) ? b.prey : struckBy;
    if (facing >= 0) {
      b.prey = facing;
      this.lookAt(b, this.bodies[facing]);
      b.rate = RULES.wheel;
      // It closes with him as it turns, or he would slip out of reach and it would turn back.
      if (!b.gives && !overlap(b, this.bodies[facing], RULES.reach - 1)) [b.vx, b.vy] = [b.wx * RULES.press, b.wy * RULES.press];
      return say("fight", "faces", facing);
    }
    if (b.because === "faces") b.prey = b.quarry;

    const shot = this.aim(i, b);
    if (b.gives && b.next < b.route.length) return say(shot >= 0 ? "shoot" : "stand", b.struck ? "gives" : "hold", shot);
    // Horse shoots as it rides.
    if (b.next < b.route.length && b.kind.shy && !b.kind.mounted && shot >= 0) {
      this.lookAt(b, this.bodies[shot]);
      return say("shoot", "path", shot);
    }
    if (b.next < b.route.length) {
      const ahead = b.kind.shy ? -1 : this.friendAhead(i, b, before);
      if (ahead >= 0) return this.support(b, ahead);
      if (this.step(b, b.kind.speed, true)) return b.left ? undefined : say(this.pace(i, b), "path", shot);
    }
    if (this.reshape(b)) return say("march", "path", shot);

    if (b.quarry >= 0) {
      if (this.bodies[b.quarry].fled < 0 && b.kind.shy) return this.stalk(b, b.quarry, shot, say);
      if (this.bodies[b.quarry].fled < 0) return this.attack(i, b, b.quarry, "target", before);
      b.quarry = -1;
      b.hunts = true;
    }
    if ((this.horn || b.hunts) && !b.kind.carries) {
      const near = this.nearest(i, b, before);
      // Light horse looks for an enemy who is busy, and otherwise keeps to its missiles.
      if (near >= 0 && b.kind.shy && b.kind.counts) return this.stalk(b, near, shot, say);
      if (near >= 0 && (this.horn || b.missiles <= 0 || before[near].pinned) && (this.horn || !this.stops(b, near, before))) return this.attack(i, b, near, this.horn ? "horn" : "next", before);
      b.prey = -1;
    }
    this.hold(i, b, shot, before, say);
  }

  /** Rides to the nearest friend who carries missiles and takes new ones there. False when there is none. */
  refill(i: number, b: Body, before: Claim[], say: (doing: Doing, because: Cause, foe?: number) => void): boolean {
    const [nearest] = this.closest(b, this.sides[b.unit.side], (f) => (f.kind.carries ? length(f.x - b.x, f.y - b.y) : Infinity));
    if (nearest < 0) return false;
    const store = this.bodies[nearest];
    if (gap(b, store, 5) < Infinity) {
      b.filled += TICK;
      if (b.filled >= b.kind.refill) [b.missiles, b.filled] = [b.kind.missile!.lasts, 0];
      say("stand", "refills");
      return true;
    }
    b.filled = 0;
    if (this.evade(b, before, say)) return true;
    this.go(b, store.x, store.y, b.kind.speed);
    say("march", "refills");
    return true;
  }

  /** Whether steady foot would only stop this horse. Of its own accord it rides at their front only when friends hold them or they are shaken. */
  stops(b: Body, j: number, before: Claim[]) {
    const foe = this.bodies[j];
    const ahead = (b.x - foe.x) * foe.fx + (b.y - foe.y) * foe.fy;
    return b.kind.mounted && !foe.kind.mounted && ahead > 0 && !before[j].pinned && foe.health >= foe.fresh * RULES.shaken;
  }

  /** Goes near enough to an enemy to shoot well, and stays there. */
  stalk(b: Body, j: number, shot: number, say: (doing: Doing, because: Cause, foe?: number) => void) {
    const foe = this.bodies[j];
    const range = b.kind.missile!.range;
    const because = this.horn ? "horn" : b.quarry === j ? "target" : "next";
    // Whoever screens him comes first, from where he can be reached.
    if (shot < 0 && gapTo(foe, b.x, b.y) > range * (b.doing === "shoot" ? 1 : RULES.stalk)) {
      this.go(b, foe.x, foe.y, b.kind.speed);
      return say("march", because, j);
    }
    this.lookAt(b, shot >= 0 ? this.bodies[shot] : foe);
    say("shoot", because, shot >= 0 ? shot : j);
  }

  /** How near an enemy may come before missile troops step back. */
  room(foe: Body) {
    return RULES.evade.metres + RULES.evade.seconds * foe.kind.speed;
  }

  /** Ground between a unit and an enemy, taken from its middle so that turning does not change it. */
  clear(b: Body, foe: Body) {
    return Math.max(0, gapTo(foe, b.x, b.y) - b.halfWidth * 0.6);
  }

  /** Missile troops keep their distance while they have something to throw. False when nobody is near, or when it is caught. */
  evade(b: Body, before: Claim[], say: (doing: Doing, because: Cause, foe?: number) => void): boolean {
    const [close] = this.closest(b, this.sides[1 - b.unit.side], (foe, j) => {
      // Whoever is busy with a friend will not come.
      const from = b.because === "evades" && j === b.foe;
      if (foe.kind.shy || (before[j].pinned && b.striker !== j && !from)) return Infinity;
      // One who stands his ground may be shot at from nearer than one who comes.
      const calm = before[j].doing === "stand" && !from;
      const room = calm ? RULES.evade.calm : this.room(foe) * (from ? 2 : 1);
      const g = this.clear(b, foe);
      return g >= room ? Infinity : from ? g * 0.6 : g;
    });
    if (close < 0) return false;
    const foe = this.bodies[close];
    const [hx, hy] = this.homeOf(b);
    const apart = length(b.x - foe.x, b.y - foe.y) || 1;
    const [ax, ay] = [(b.x - foe.x) / apart + hx, (b.y - foe.y) / apart + hy];
    const far = length(ax, ay);
    const [nx, ny] = far > 0.1 ? [ax / far, ay / far] : [hx, hy];
    if (!this.inside(b, b.x + nx * 5, b.y + ny * 5)) {
      // Nowhere left to go: it turns and waits for him.
      if (b.metres > 0 || b.striker >= 0) return false;
      this.lookAt(b, foe);
      say("stand", "hold", close);
      return true;
    }
    this.go(b, b.x + nx * 20, b.y + ny * 20, b.kind.speed);
    // Where it stops is its new place. Going back would only bring it before the same enemy again.
    b.post = { x: b.x, y: b.y, fx: -nx, fy: -ny };
    say("fallBack", "evades", close);
    return true;
  }

  /** What a unit does in the place where its order left it. */
  hold(i: number, b: Body, shot: number, before: Claim[], say: (doing: Doing, because: Cause, foe?: number) => void) {
    const { post } = b;
    const away = length(post.x - b.x, post.y - b.y);
    const list = this.foes[i];
    const [close, closest] = this.closest(b, list.subarray(1, list[0] + 1), (foe) => gap(b, foe, 80));
    const chance = close >= 0 && closest <= b.kind.ring && before[close].pinned;
    if (shot >= 0 && !chance && !this.horn && b.because !== "returns") {
      this.lookAt(b, this.bodies[shot]);
      return say("shoot", "hold", shot);
    }
    if (b.prey >= 0 && b.because === "strikes") {
      const foe = this.bodies[b.prey];
      if (foe.fled < 0 && gapTo(foe, post.x, post.y) < b.kind.ring * RULES.leash + b.halfDepth) return this.attack(i, b, b.prey, "strikes", before);
    }
    // Nobody leaves the shelter of a wall for an enemy beyond it.
    if (close >= 0 && closest <= b.kind.ring && !this.ways?.walled(b, this.bodies[close]) && (b.missiles <= 0 || before[close].pinned) && !this.bodies[close].kind.shy && !this.comesAt(b, close, before) && this.freeFace(i, b, close, before) >= 0) {
      return this.attack(i, b, close, "strikes", before);
    }
    b.prey = -1;
    // Whom it watches is judged from its middle, so that turning to him changes nothing, and it keeps to him.
    const [watched] = this.closest(b, this.sides[1 - b.unit.side], (foe, j) => gapTo(foe, b.x, b.y) * (j === b.foe && b.because !== "returns" ? 0.75 : 1), b.because === "returns" ? 45 : 75);
    const coming = watched >= 0;
    if (away > 4 && !coming) {
      this.go(b, post.x, post.y, b.kind.speed);
      return say("march", "returns");
    }
    if (coming) {
      const foe = this.bodies[watched];
      const [dx, dy] = [foe.x - b.x, foe.y - b.y];
      if (dx * b.fx + dy * b.fy < (b.because === "faces" ? 0.98 : 0.6) * length(dx, dy) && this.comesAt(b, watched, before)) {
        this.lookAt(b, foe);
        return say("march", "faces", watched);
      }
      return say("stand", "hold", watched);
    }
    b.wx = post.fx;
    b.wy = post.fy;
    say("stand", "hold");
  }

  /** Whether an enemy walks straight at this unit with nobody else to fight. Then it is better met standing. */
  comesAt(b: Body, j: number, before: Claim[]) {
    const foe = this.bodies[j];
    const { doing, pinned } = before[j];
    if (pinned || doing === "stand" || doing === "shoot" || doing === "fallBack" || doing === "support") return false;
    const [dx, dy] = [b.x - foe.x, b.y - foe.y];
    const ahead = dx * foe.fx + dy * foe.fy;
    return ahead > 0 && Math.abs(dy * foe.fx - dx * foe.fy) < b.halfWidth + foe.halfWidth;
  }

  lookAt(b: Body, foe: Body) {
    const far = length(foe.x - b.x, foe.y - b.y) || 1;
    b.wx = (foe.x - b.x) / far;
    b.wy = (foe.y - b.y) / far;
  }

  pace(i: number, b: Body): Doing {
    if (!b.kind.charge || b.run < RULES.run) return "march";
    const list = this.foes[i];
    for (let at = 1; at <= list[0]; at++) {
      const j = list[at];
      const foe = this.bodies[j];
      if (foe.fled >= 0) continue;
      for (const on of AHEAD) if (gapTo(foe, b.x + b.fx * (b.halfDepth + on), b.y + b.fy * (b.halfDepth + on)) < (b.doing === "charge" ? 20 : 15)) return "charge";
    }
    return "march";
  }

  /** Walks on along the drawn path. False once there is none left. */
  step(b: Body, speed: number, turning: boolean): boolean {
    while (b.next < b.route.length) {
      const to = b.route[b.next];
      const last = b.next === b.route.length - 1;
      const near = length(to.x - b.x, to.y - b.y);
      if (near > (last ? 1 : 4) && b.stuck < 3 && !(!last && this.beyond(b, to))) {
        this.go(b, to.x, to.y, speed, turning);
        if (last) b.post = { x: to.x, y: to.y, fx: b.wx, fy: b.wy };
        return true;
      }
      b.stuck = 0;
      b.next++;
      if (!last) continue;
      const { width, height } = this.scenario.ground;
      if (Math.min(b.x, b.y, width - b.x, height - b.y) < RULES.edge + 1 && Math.min(to.x, to.y, width - to.x, height - to.y) <= RULES.edge) {
        this.leave(b, "path");
        b.left = true;
        return true;
      }
      const { end } = b.order;
      b.post = { x: b.x, y: b.y, fx: end ? cos(end.facing) : b.post.fx, fy: end ? sin(end.facing) : b.post.fy };
      this.tell("arrive", this.bodies.indexOf(b), -1);
    }
    return false;
  }

  /** Whether a fight has carried a unit past a point of its path, so that going back for it would make no sense. */
  beyond(b: Body, to: Vec) {
    const [from, on] = [b.next ? b.route[b.next - 1] : b.order.start.at, b.route[b.next + 1]];
    const [dx, dy] = [b.x - to.x, b.y - to.y];
    return dx * (to.x - from.x) + dy * (to.y - from.y) > 0 && dx * (on.x - to.x) + dy * (on.y - to.y) > 0 && (this.ways?.open(b, on) ?? true);
  }

  /** Takes up the width drawn for the end of the path. */
  reshape(b: Body): boolean {
    const width = b.order.end?.width;
    if (width === undefined || !b.route.length) return false;
    if (Math.abs(width - b.full) < 0.01) return false;
    b.full += clamp(width - b.full, -8 * TICK, 8 * TICK);
    if (!this.ways) resize(b, b.full);
    b.wx = b.post.fx;
    b.wy = b.post.fy;
    return true;
  }

  go(b: Body, x: number, y: number, speed: number, turning = true) {
    if (this.ways) {
      if (this.time >= b.looks || (b.via && length(b.via.x - b.x, b.via.y - b.y) < REACHED)) {
        b.via = this.ways.way(b, { x, y });
        b.looks = this.time + 1;
      }
      if (b.via) ({ x, y } = b.via);
    }
    const [dx, dy] = [x - b.x, y - b.y];
    const far = length(dx, dy);
    if (far < 1e-3) return;
    const [nx, ny] = [dx / far, dy / far];
    const along = turning ? nx * b.fx + ny * b.fy : 1;
    const pace = Math.min(far / TICK, along > 0.95 ? speed : along > 0.3 ? speed * along : 0);
    b.vx = nx * pace;
    b.vy = ny * pace;
    if (turning && far > 1) {
      b.wx = nx;
      b.wy = ny;
    }
  }

  /** Takes the front that the ground leaves room for, and its own again where it can. */
  fit(b: Body, ways: Ways) {
    // On the march it begins to narrow before the gap.
    const [left, right] = ways.beside(b, b.fx, b.fy, b.halfDepth, b.halfDepth + (b.vx || b.vy ? RULES.foresees : 0), b.full + 2);
    const width = Math.min(b.full, Math.max(RULES.narrow, left + right - 2));
    const now = b.halfWidth * 2;
    // Whoever waits keeps his front, and whoever fights does not give any of it up.
    if (b.doing === "support" ? width > now : b.doing === "fight" && width < now) return;
    if (Math.abs(width - now) > 0.01) resize(b, now + clamp(width - now, -12 * TICK, 8 * TICK));
    // It keeps to the middle as far as its front needs.
    const half = width / 2 + 1;
    const aside = left < half ? Math.max(0, Math.min(half - left, right - half)) : right < half ? -Math.max(0, Math.min(half - right, left - half)) : 0;
    // Close to the side of an enemy it goes for, it has picked its place already.
    if (Math.abs(aside) < 0.01 || (b.prey >= 0 && b.nears && b.doing === "march")) return;
    const step = clamp(aside, -RULES.shuffle * TICK, RULES.shuffle * TICK);
    this.shift(b, b.fy * step, -b.fx * step);
    if (b.next >= b.route.length && b.because === "hold") [b.post.x, b.post.y] = [b.x, b.y];
  }

  /** Whether water and cliffs leave a unit room at one side of an enemy, and to get there. */
  fits(b: Body, foe: Body, face: Face, ways: Ways): boolean {
    const [nx, ny] = normal(foe, face);
    const deep = face === 0 || face === 3;
    const out = (deep ? foe.halfDepth : foe.halfWidth) + b.halfDepth * 2;
    if (ways.room(foe, nx, ny, out) < out) return false;
    return face !== 3 || (b.x - foe.x) * nx + (b.y - foe.y) * ny > 0 || this.fits(b, foe, 1, ways) || this.fits(b, foe, 2, ways);
  }

  /** Whether a unit holds its place with a wall between it and an enemy. */
  shelters(b: Body, foe: Body) {
    return b.next >= b.route.length && length(b.post.x - b.x, b.post.y - b.y) < 10 && this.ways!.walled(b, foe);
  }

  /** A friend in the way who is fighting, or waiting behind one who is. */
  friendAhead(i: number, b: Body, before: Claim[]): number {
    let best = -1;
    const list = this.beside[i];
    for (let at = 1; at <= list[0]; at++) {
      const j = list[at];
      const f = this.bodies[j];
      if (f.unit.side !== b.unit.side || f.fled >= 0 || f.kind.shy) continue;
      if (!before[j].pinned && before[j].doing !== "support") continue;
      if (f.fx * b.fx + f.fy * b.fy < 0.6) continue;
      const [dx, dy] = [f.x - b.x, f.y - b.y];
      const [mine, his] = [dx * b.fx + dy * b.fy, dx * f.fx + dy * f.fy];
      if (mine < 1 || his < 1) continue;
      // As the friend sees it, so that turning to line up with him changes nothing.
      const room = his - b.halfDepth - f.halfDepth;
      const beside = b.halfWidth + f.halfWidth - Math.abs(dy * f.fx - dx * f.fy);
      const stays = b.because === "supports";
      if (room < (stays ? 10 : 4) && beside > (stays ? 0.3 : 0.6) * Math.min(b.halfWidth, f.halfWidth) && (best < 0 || (best !== b.mate && (j === b.mate || this.nearer(b, j, best))))) best = j;
    }
    return best;
  }

  support(b: Body, j: number) {
    const f = this.bodies[j];
    // It lines up behind him and keeps step.
    const room = (f.x - b.x) * f.fx + (f.y - b.y) * f.fy - b.halfDepth - f.halfDepth - 1.5;
    // It steps back only when he is driven into it.
    const pace = clamp((room > 0 ? room : Math.min(0, room + 5)) / 2, -RULES.press * 2, RULES.press * 2);
    b.vx = f.fx * pace;
    b.vy = f.fy * pace;
    b.wx = f.fx;
    b.wy = f.fy;
    b.behind = j;
    // Once behind him it stays a while, or every step he takes would send it off again.
    if (b.mate !== j || this.time > b.stays) [b.mate, b.stays] = [j, this.time + RULES.stays];
    b.doing = "support";
    b.because = "supports";
    b.foe = this.before[j].foe;
  }

  /** The enemy it can reach soonest on a side that no friend has taken. */
  nearest(i: number, b: Body, before: Claim[]): number {
    if (b.prey >= 0 && this.time < b.thinks && this.bodies[b.prey].fled < 0) return b.prey;
    const enemies = this.sides[1 - b.unit.side];
    // Foot could never catch horse archers.
    const far = (foe: Body, j: number) => (foe.kind.shy && !(foe.kind.counts && (b.kind.mounted || b.kind.shy)) ? Infinity : length(foe.x - b.x, foe.y - b.y) - (j === b.prey ? 25 : 0));
    const [any] = this.closest(b, enemies, far);
    if (any < 0 || this.freeFace(i, b, any, before) >= 0) return any;
    const [best] = this.closest(b, enemies, (foe, j) => (far(foe, j) < Infinity && this.freeFace(i, b, j, before) >= 0 ? far(foe, j) : Infinity));
    return best >= 0 ? best : any;
  }

  /** The nearest side of an enemy that no friend is on, or on his way to since before this unit. */
  freeFace(i: number, b: Body, j: number, before: Claim[]): Face | -1 {
    const foe = this.bodies[j];
    const taken = [false, false, false, false];
    for (const k of this.sides[b.unit.side]) {
      const f = this.bodies[k];
      if (k === i || f.fled >= 0) continue;
      if (before[k].pinned && before[k].foe === j) taken[f.frontFoe === j ? f.frontFace : f.lastFace] = true;
      else if (before[k].prey === j && before[k].since > 0 && (b.prey !== j || before[k].since < b.since || (before[k].since === b.since && this.nearer(foe, k, i)))) taken[before[k].face] = true;
    }
    let best = -1 as Face | -1;
    let least = Infinity;
    for (const f of [0, 1, 2, 3] as const) {
      if (taken[f]) continue;
      const [nx, ny] = normal(foe, f);
      const out = (f === 0 || f === 3 ? foe.halfDepth : foe.halfWidth) + b.halfDepth;
      const beyond = (b.x - foe.x) * nx + (b.y - foe.y) * ny;
      if (this.ways && !this.fits(b, foe, f, this.ways)) continue;
      if (this.crowded(i, b, foe, f, before)) continue;
      const way = length(foe.x + nx * out - b.x, foe.y + ny * out - b.y) + (beyond < 0 ? 60 : 0) - (b.prey === j && b.face === f ? 20 : 0);
      if (way < least) [best, least] = [f, way];
    }
    return best;
  }

  /** Whether a friend who fights already stands where the unit would have to. */
  crowded(i: number, b: Body, foe: Body, face: Face, before: Claim[]): boolean {
    const [nx, ny] = normal(foe, face);
    const out = (face === 0 || face === 3 ? foe.halfDepth : foe.halfWidth) + b.halfDepth;
    const place = { ...b, x: foe.x + nx * out, y: foe.y + ny * out, fx: -nx, fy: -ny };
    return this.sides[b.unit.side].some((k) => {
      const f = this.bodies[k];
      if (k === i || f.fled >= 0 || f.kind.shy || !before[k].pinned) return false;
      const o = overlap(place, f);
      return o !== null && o.deep > RULES.crowd;
    });
  }

  /** How far a unit stands from its place at one side of an enemy. */
  toFace(b: Body, foe: Body, face: Face) {
    const [nx, ny] = normal(foe, face);
    const out = (face === 0 || face === 3 ? foe.halfDepth : foe.halfWidth) + b.halfDepth;
    return length(foe.x + nx * out - b.x, foe.y + ny * out - b.y);
  }

  attack(i: number, b: Body, j: number, because: Cause, before: Claim[]) {
    const foe = this.bodies[j];
    const keeps = b.prey === j && this.time < b.thinks;
    const free = keeps ? b.face : this.freeFace(i, b, j, before);
    if (!keeps) b.thinks = this.time + RULES.thinks;
    const ahead = this.friendAhead(i, b, before);
    const face: Face = free === -1 ? b.face : free;
    if (ahead >= 0 && (free < 0 || (before[ahead].foe === j && this.toFace(b, foe, face) < (b.because === "supports" ? 30 : 15)))) return this.support(b, ahead);
    if (b.prey !== j || b.face !== face) b.since = this.time;
    if (b.prey !== j) b.nears = false;
    b.nears = length(foe.x - b.x, foe.y - b.y) - foe.round - b.round < RULES.round * (b.nears ? 2 : 1);
    b.prey = j;
    b.face = face;
    b.foe = j;
    b.because = because;
    if (!before[j].pinned || !b.nears) {
      // He is free to turn and meet it, or still far off, so there is no side to go round to yet.
      this.go(b, foe.x, foe.y, b.kind.speed);
      b.doing = this.pace(i, b);
      return;
    }
    const [nx, ny] = normal(foe, face);
    const deep = face === 0 || face === 3;
    const out = (deep ? foe.halfDepth : foe.halfWidth) + b.halfDepth;
    const [dx, dy] = [b.x - foe.x, b.y - foe.y];
    const beyond = dx * nx + dy * ny;
    const aside = dy * nx - dx * ny;
    const clear = (deep ? foe.halfWidth : foe.halfDepth) + b.halfWidth + 8;
    // Going round, it must be well past the corner before it turns in.
    b.rounds = beyond < out - (b.rounds ? 0 : 8);
    if (!b.rounds) {
      this.go(b, foe.x + nx * (out + 0.5), foe.y + ny * (out + 0.5), b.kind.speed);
      if (beyond < out + 30) {
        // Close in, it faces the side it goes for and slides into place.
        const far = length(foe.x + nx * out - b.x, foe.y + ny * out - b.y) || 1;
        const pace = Math.min(b.kind.speed, far / TICK) * (Math.abs(aside) > beyond - out + 5 ? 0.6 : 1);
        b.vx = ((foe.x + nx * out - b.x) / far) * pace;
        b.vy = ((foe.y + ny * out - b.y) / far) * pace;
        b.wx = -nx;
        b.wy = -ny;
      }
    } else {
      // The side lies round the corner: out past the end first, then along.
      const hand = aside < 0 ? -1 : 1;
      const wide = Math.max(clear, Math.abs(aside));
      // The two run into each other, or an enemy who turns a little would send it back to the first.
      const along = beyond + (out + 5 - beyond) * clamp((Math.abs(aside) - clear + 16) / 12, 0, 1);
      this.go(b, foe.x + nx * along - ny * hand * wide, foe.y + ny * along + nx * hand * wide, b.kind.speed);
    }
    b.doing = this.pace(i, b);
  }

  /** The nearest enemy within a throw, or -1. Shooting goes on while it walks. */
  aim(i: number, b: Body): number {
    const { missile } = b.kind;
    if (!missile || b.missiles <= 0) return -1;
    // From its middle, so that turning never brings an enemy into range or out of it. The one it was sent against comes first.
    const [best] = this.closest(b, this.sides[1 - b.unit.side], (foe, j) => {
      const g = gapTo(foe, b.x, b.y) * (b.doing === "shoot" && j === b.foe ? 0.8 : 1);
      return j === b.quarry && g < missile.range ? -1 : g;
    }, missile.range);
    if (best < 0) return -1;
    if (b.missiles === missile.lasts) this.tell("volley", i, best);
    b.missiles -= TICK;
    const done = b.men * missile.attack * b.quality * TICK;
    const marks = best === b.quarry ? null : this.marks(b, missile.range * RULES.spread);
    for (const [j, share] of marks ?? [[best, 1]]) {
      const through = trim(done * share * this.bodies[j].kind.cover);
      this.bodies[j].harm += through;
      this.harmBy[j * this.bodies.length + i] += through;
    }
    return best;
  }

  /** The enemies before a unit's front and the share of its missiles that each gets, by how much of that front he covers. */
  marks(b: Body, range: number): [number, number][] | null {
    const marks: [number, number][] = [];
    let all = 0;
    for (const j of this.sides[1 - b.unit.side]) {
      const foe = this.bodies[j];
      if (foe.fled >= 0 || gapTo(foe, b.x, b.y) >= range) continue;
      const [dx, dy] = [foe.x - b.x, foe.y - b.y];
      if (dx * b.fx + dy * b.fy < 0) continue;
      const aside = dy * b.fx - dx * b.fy;
      const half = foe.halfWidth * Math.abs(foe.fx * b.fx + foe.fy * b.fy) + foe.halfDepth * Math.abs(foe.fx * b.fy - foe.fy * b.fx);
      const covers = trim(Math.min(b.halfWidth, aside + half) - Math.max(-b.halfWidth, aside - half));
      if (covers <= 0) continue;
      marks.push([j, covers]);
      all += covers;
    }
    for (const mark of marks) mark[1] /= all;
    return marks.length ? marks : null;
  }

  /** Walks off the field unbroken. */
  leave(b: Body, because: Cause = "spent") {
    b.doing = "gone";
    b.because = because;
    b.foe = -1;
    b.fled = 0;
  }

  homeOf(b: Body): [number, number] {
    return b.unit.side === 0 ? [this.home.x, this.home.y] : [-this.home.x, -this.home.y];
  }

  flee(b: Body) {
    const [hx, hy] = this.homeOf(b);
    let [x, y] = [hx, hy];
    let chased = false;
    for (const j of this.sides[1 - b.unit.side]) {
      const foe = this.bodies[j];
      if (foe.fled >= 0) continue;
      const g = gapTo(foe, b.x, b.y);
      if (g < RULES.cutDown.within) chased = true;
      if (g < 50) {
        const far = length(b.x - foe.x, b.y - foe.y) || 1;
        const k = (1.2 * (50 - g)) / 50 / far;
        x += (b.x - foe.x) * k;
        y += (b.y - foe.y) * k;
      }
    }
    const far = length(x, y);
    if (far < 0.1) [x, y] = [hx, hy];
    else [x, y] = [x / far, y / far];
    if (this.ways) [x, y] = this.escape(b, x, y);
    b.wx = x;
    b.wy = y;
    b.rate = 3;
    b.vx = x * b.kind.speed * 1.2;
    b.vy = y * b.kind.speed * 1.2;
    if (chased) b.men *= 1 - RULES.cutDown.share * TICK;
    b.fled += TICK;
    b.foe = -1;
    const { width, height } = this.scenario.ground;
    if (b.x < -20 || b.y < -20 || b.x > width + 20 || b.y > height + 20) b.doing = "gone";
  }

  /** The way nearest to the one a fleeing unit wants on which it does not run into water or a wall. */
  escape(b: Body, x: number, y: number): [number, number] {
    let best: [number, number] = [x, y];
    let most = -1;
    for (const turn of ESCAPES) {
      const [c, s] = [cos(turn), sin(turn)];
      const [tx, ty] = [x * c - y * s, y * c + x * s];
      const room = this.ways!.room(b, tx, ty, 30);
      if (room >= 30) return [tx, ty];
      if (room > most) [best, most] = [[tx, ty], room];
    }
    return best;
  }

  inside(b: Body, x: number, y: number) {
    const { width, height } = this.scenario.ground;
    return x > 10 && y > 10 && x < width - 10 && y < height - 10 && this.footing(b, x, y) > 0;
  }

  /** Share of its speed the unit keeps here. */
  footing(b: Body, x: number, y: number): number {
    let pace = 1;
    for (const { foot, horse, outline, box } of this.slow) {
      if (x < box[0] || y < box[1] || x > box[2] || y > box[3]) continue;
      let within = false;
      for (let i = 0, j = outline.length - 1; i < outline.length; j = i++) {
        const [p, q] = [outline[i], outline[j]];
        if (p.y > y !== q.y > y && x < ((q.x - p.x) * (y - p.y)) / (q.y - p.y) + p.x) within = !within;
      }
      if (within) pace = Math.min(pace, b.kind.mounted ? horse : foot);
    }
    return pace;
  }

  move() {
    for (const b of this.bodies) {
      if (b.doing === "gone") continue;
      const across = b.fx * b.wy - b.fy * b.wx;
      const along = b.fx * b.wx + b.fy * b.wy;
      if (along < 0 || Math.abs(across) > 1e-4 * along) {
        const turn = clamp(atan2(across, along), -b.rate * TICK, b.rate * TICK);
        const c = cos(turn);
        const s = sin(turn);
        const x = b.fx * c - b.fy * s;
        const y = b.fy * c + b.fx * s;
        const size = length(x, y);
        b.fx = trim(x / size);
        b.fy = trim(y / size);
      }
      // Counted from here, for the room it makes and the step it takes can cancel each other.
      const [ox, oy] = [b.x, b.y];
      if (this.ways && b.fled < 0) this.fit(b, this.ways);
      const wish = length(b.vx, b.vy) * TICK;
      if (!wish) continue;
      const pace = b.fled >= 0 ? 1 : this.footing(b, b.x, b.y) || 1;
      this.shift(b, b.vx * TICK * pace, b.vy * TICK * pace);
      const moved = length(b.x - ox, b.y - oy);
      b.run += moved;
      if ((b.doing === "march" || b.doing === "charge") && moved < wish * 0.05) b.stuck += TICK;
      else b.stuck = 0;
    }
    const { bodies, pushX, pushY } = this;
    pushX.fill(0);
    pushY.fill(0);
    for (let i = 0; i < bodies.length; i++) {
      const a = bodies[i];
      if (a.fled >= 0 || loose(a)) continue;
      const list = this.beside[i];
      for (let at = 1; at <= list[0]; at++) {
        const j = list[at];
        if (j < i) continue;
        const b = bodies[j];
        if (b.fled >= 0 || loose(b) || !near(a, b, 0)) continue;
        const friends = a.unit.side === b.unit.side;
        if (!friends && (a.kind.shy || b.kind.shy)) continue;
        // Friends may walk through each other, but not fight or stand on the same ground.
        if (friends && !(settled(a) && settled(b))) continue;
        const o = overlap(a, b, friends ? 0 : 1);
        if (!o || (friends && o.deep < 2)) continue;
        const firm = !friends && this.ways ? [this.shelters(a, b), this.shelters(b, a)] : null;
        const share = !friends ? (firm && firm[0] !== firm[1] ? (firm[0] ? 0 : 1) : b.weight / (a.weight + b.weight)) : a.metres > 0 === b.metres > 0 ? 0.5 : a.metres > 0 ? 0 : 1;
        // Half at a time, or a unit between two enemies would be thrown to and fro.
        const most = friends ? Math.min(o.deep - 2, RULES.shuffle) * TICK : Math.min(o.deep / 2, 2);
        const to = friends ? [this.within(a, o.x, o.y), this.within(b, -o.x, -o.y)] : [[o.x, o.y], [-o.x, -o.y]];
        // Rounded, so that the sum is the same in whatever order the units are listed.
        pushX[i] += trim(to[0][0] * most * share);
        pushY[i] += trim(to[0][1] * most * share);
        pushX[j] += trim(to[1][0] * most * (1 - share));
        pushY[j] += trim(to[1][1] * most * (1 - share));
      }
    }
    this.bodies.forEach((b, i) => {
      if (b.fled >= 0 || (!pushX[i] && !pushY[i])) return;
      this.shift(b, pushX[i], pushY[i]);
      // Making room for a friend moves its place too, or it would walk straight back into him.
      if (b.because === "hold") [b.post.x, b.post.y] = [b.x, b.y];
    });
  }

  /** Where a friend may push a unit: not back out of its fight, only along its front. */
  within(b: Body, x: number, y: number): [number, number] {
    const back = -(x * b.fx + y * b.fy);
    const foe = b.frontFoe >= 0 ? b.frontFoe : b.foe;
    if (back <= 0 || b.doing !== "fight" || foe < 0) return [x, y];
    // The closer it stands to its enemy, the more room it has to give.
    const close = overlap(b, this.bodies[foe], 1.5);
    const kept = back * (1 - Math.min(1, close ? close.deep : 0));
    return [x + kept * b.fx, y + kept * b.fy];
  }

  /** Moves a unit, as far as the river and the edge of the field allow. */
  shift(b: Body, dx: number, dy: number) {
    // The step is rounded and not the place, which would round differently in a mirror.
    let [x, y] = [b.x + tidy(dx), b.y + tidy(dy)];
    if (b.fled < 0) {
      const { width, height } = this.scenario.ground;
      x = clamp(x, 0, width);
      y = clamp(y, 0, height);
      if (!this.footing(b, x, y)) {
        if (this.footing(b, b.x, y)) x = b.x;
        else if (this.footing(b, x, b.y)) y = b.y;
        else return;
      }
    }
    b.x = x;
    b.y = y;
  }

  hurt() {
    this.bodies.forEach((b, i) => {
      if (b.fled >= 0) return;
      b.health = Math.max(0, tidy(b.health - b.harm - this.frights[i]));
      this.frights[i] = 0;
      const morale = b.health / b.fresh;
      b.men = Math.min(b.men, b.unit.men * (1 - RULES.fallen * (1 - morale)));
      if (!b.wavered && morale > 0 && morale < 0.3) {
        b.wavered = true;
        this.tell("waver", i, this.worst(i));
      }
    });
  }

  /** The enemy that did a unit most harm, or -1 when fright did more. */
  worst(i: number): number {
    const n = this.bodies.length;
    const b = this.bodies[i];
    let best = -1;
    let most = this.harmBy[i * n + i];
    for (const j of this.sides[1 - b.unit.side]) if (this.harmBy[i * n + j] > most) [best, most] = [j, this.harmBy[i * n + j]];
    return best;
  }

  settle() {
    const broke = this.bodies.flatMap((b, i) => (b.fled < 0 && b.health <= 0 ? [i] : []));
    for (const i of broke) this.break(i, "broken");
    for (const i of broke) {
      const b = this.bodies[i];
      for (const j of this.sides[b.unit.side]) {
        const f = this.bodies[j];
        if (f.fled >= 0 || gap(b, f, RULES.fright.within) === Infinity) continue;
        const loss = trim((f.fresh * RULES.fright.share * b.unit.men) / RULES.fright.men);
        this.frights[j] += loss;
        this.harmBy[j * this.bodies.length + j] += loss;
      }
      for (const j of this.sides[1 - b.unit.side]) if (this.bodies[j].frontFoe === i) this.bodies[j].hunts = true;
    }
    if (this.over >= 0) return;

    const broken = this.sides.map((side) => {
      let [all, gone] = [0, 0];
      const only = side.every((i) => !this.bodies[i].kind.counts);
      for (const i of side) {
        if (this.bodies[i].left || (!this.bodies[i].kind.counts && !only)) continue;
        all += this.bodies[i].unit.men;
        if (this.bodies[i].fled >= 0) gone += this.bodies[i].unit.men;
      }
      return all ? gone / all : 1;
    });
    const name = (side: number) => this.scenario.armies[side].name;
    if (Math.max(...broken) >= RULES.armyBreaks) {
      if (Math.abs(broken[0] - broken[1]) < 0.02) return this.end(null, "Both armies broke at once.");
      const loser = broken[0] > broken[1] ? 0 : 1;
      this.end(loser === 0 ? 1 : 0, `Half of ${name(loser)}'s men had broken, and the rest gave up.`);
      for (const i of this.sides[loser]) if (this.bodies[i].fled < 0) this.break(i, "over");
      return;
    }
    const { goal } = this.scenario;
    // Marching off the way it came is no way past the enemy.
    const past = ({ x, y, left, unit, order }: Body) => {
      const { at } = order.start;
      return left && unit.side !== goal?.holds && ((x - at.x) * this.home.x + (y - at.y) * this.home.y) * (unit.side === 0 ? 1 : -1) < 0;
    };
    if (goal && this.bodies.some(past)) return this.end(goal.holds === 0 ? 1 : 0, `${name(1 - goal.holds)} got past the enemy.`);
    if (goal && this.time >= goal.until) return this.end(goal.holds, `Evening came, and ${name(goal.holds)} was still standing.`);
    if (this.time >= RULES.evening) {
      const left = this.sides.map((side) => {
        let [all, now] = [0, 0];
        for (const i of side) if (!this.bodies[i].left) [all, now] = [all + this.bodies[i].fresh, now + this.bodies[i].health * (this.bodies[i].fled < 0 ? 1 : 0)];
        return now / all;
      });
      if (Math.abs(left[0] - left[1]) < 0.02) return this.end(null, "Evening came with neither army ahead.");
      const best = left[0] > left[1] ? 0 : 1;
      return this.end(best, `Evening came, and ${name(best)} had more of its army left.`);
    }
    const busy = this.bodies.some((b) => b.fled < 0 && b.doing !== "gone" && (b.fighting || !((b.doing === "stand" && b.because !== "refills") || b.because === "spent")));
    this.still = busy ? 0 : this.still + TICK;
    if (this.still >= RULES.quiet) this.horn = true;
  }

  break(i: number, because: Cause) {
    const b = this.bodies[i];
    b.fled = 0;
    b.doing = "rout";
    b.because = because;
    b.foe = -1;
    b.behind = -1;
    b.fighting = false;
    if (because === "broken") this.tell("break", i, this.worst(i));
  }

  end(winner: Side | null, why: string) {
    this.over = this.time;
    this.winner = winner;
    this.ending = why;
  }
}

/** What every unit was doing when the tick began, so that nobody decides on news from this tick. */
interface Claim {
  doing: Doing;
  prey: number;
  face: Face;
  since: number;
  foe: number;
  pinned: boolean;
}

const settled = (b: Body) => (b.doing === "fight" || b.doing === "stand" || b.doing === "shoot" || b.doing === "support");
/** Skirmishers on foot stand among their friends on purpose, and riders crowd round whoever brings them arrows. */
const loose = (b: Body) => (b.kind.shy && !b.kind.mounted) || b.because === "refills";

/** The way out from one side of a body. */
function normal(b: Body, face: Face): [number, number] {
  if (face === 0) return [b.fx, b.fy];
  if (face === 3) return [-b.fx, -b.fy];
  return face === 1 ? [-b.fy, b.fx] : [b.fy, -b.fx];
}

/** The way home for side 0; the other side's is the opposite. */
function homeward({ armies }: Scenario, bodies: Body[]) {
  const zone = (side: Side) => {
    const { min, max } = armies[side].zone;
    return { x: (min.x + max.x) / 2, y: (min.y + max.y) / 2 };
  };
  const starts = (side: Side) => {
    const ours = bodies.filter((b) => b.unit.side === side);
    const sum = ours.reduce((at, b) => ({ x: at.x + b.x, y: at.y + b.y }), { x: 0, y: 0 });
    return { x: sum.x / ours.length, y: sum.y / ours.length };
  };
  // Armies that may both start anywhere have their homes behind them.
  for (const middle of [zone, starts]) {
    const [own, other] = [middle(0), middle(1)];
    const far = length(own.x - other.x, own.y - other.y);
    if (far > 1) return { x: (own.x - other.x) / far, y: (own.y - other.y) / far };
  }
  return { x: 0, y: -1 };
}

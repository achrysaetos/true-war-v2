import { easyPitch, type Camera, type Pose } from "./camera.ts";
import type { Chronicle } from "./chronicle.ts";
import { WORDS, type UnitMoment } from "./footage.ts";
import { action, type Lookout, type Pair } from "./lookout.ts";
import { clamp, hash, lerp, smooth, turn } from "./math.ts";

/** What the camera does at one place, from when it sets out for there. */
export interface Take {
  why: string;
  /** Where it wants to be at a battle second, after so many seconds of film there. */
  pose(t: number, held: number, dt: number): Pose;
  /** Says that there is nothing left to see here. */
  spent?(): boolean;
}
/** Something to look at from the air: a place, and how many metres it takes to hold it. */
export interface Aim { x: number; y: number; across: number }

/** Where two bodies of men are nearest to each other: the place between them, the metres that part them there, and the man of the second who stands there. */
interface Touch { x: number; y: number; gap: number; foe: { x: number; y: number } }

/** Heights from which both the men and the battle can be made out, in metres. */
export const LOW = 60, HIGH = 150;
/** Men on their feet in the middle of a picture below which it shows an empty place. */
const FEW = 8;
/** How many make a body of men worth a look from the air, and metres within which one is searched for. */
const THRONG = 20, SEARCHED = 300;
/** Metres to each side of the enemy's middle within which a beast in a long row is taken to strike him, and from the end of a row to the man whom the camera goes along with. */
const STRIKES = 15, INWARD = 10;
/** Men hurt and blows struck around a place in some seconds from which it is busy there. */
const BUSY = 25;
/** How many men of a unit are looked at to find where it meets another. */
const SAMPLED = 120;
/** Metres between two bodies from which on the place where they meet is known by their men. */
const CLOSED = 120;
/** Metres from the winners within which the beaten run. */
const WATCHED = 120;

/** The angle between the way a line faces and the way the camera looks along it. */
const ABREAST = 1.3;

/** The share of the way to cover this frame, whatever the frame rate. */
export const ease = (dt: number, rate: number): number => 1 - Math.exp(-dt * rate);
/** How steeply the camera looks down on men and battle together: far less than on a map. */
const slant = (d: number): number => lerp(0.25, 0.46, smooth(Math.log(40), Math.log(HIGH), Math.log(d)));

/** Every kind of take a film is made of. They know the whole battle and where each man stands around the moment on show. */
export class Takes {
  private count = 0;
  /** The battle second on show, and whether the camera is nearly there. */
  last = 0;
  near = false;
  private readonly rec: Chronicle;
  private readonly look: Lookout;
  private readonly camera: Camera;

  constructor(rec: Chronicle, look: Lookout, camera: Camera) {
    this.rec = rec;
    this.look = look;
    this.camera = camera;
  }

  /** From the air at a slant, going with whatever it is aimed at. `along` is the way a line of men faces there, which is seen from its side. */
  above(why: string, aim: (t: number) => Aim, along?: (t: number) => number, pair?: readonly [number, number]): Take {
    const s0 = hash(++this.count), now = this.camera.now.heading, face = along?.(this.last);
    // from whichever side the camera turns least
    const ways = face === undefined ? [now] : [face + 1.05, face - 1.05], heading = ways.reduce((a, b) => (Math.abs(turn(now, b)) < Math.abs(turn(now, a)) ? b : a)), side = s0 > 0.5 ? 1 : -1;
    let at: Aim | undefined, touch: { x: number; y: number } | undefined, asked = -Infinity;
    const bodies = pair?.map((unit) => this.some(unit));
    const deserted = this.deserted();
    let aside: { x: number; y: number } | undefined, sought = -Infinity;
    return {
      why,
      spent: () => !!at && deserted(at.x, at.y, Math.max(25, at.across / 2)),
      pose: (t, held, dt) => {
        // men lag behind the place the rules give their unit, so the camera looks where they really meet
        if (bodies && t > asked + 1) (asked = t), (touch = this.touch(bodies, t) ?? touch);
        const place = aim(t);
        // nor do they always stand where the rules let them fight: where next to nobody is, the camera goes to those nearest
        if (!pair && t > sought + 1) (sought = t), (aside = this.crowd(place.x, place.y, 35));
        const to = { ...place, ...touch, ...aside }, k = at ? ease(dt, this.near ? 0.9 : 3) : 1;
        at = { x: lerp(at?.x ?? to.x, to.x, k), y: lerp(at?.y ?? to.y, to.y, k), across: lerp(at?.across ?? to.across, to.across, k) };
        const distance = clamp(at.across * 1.05, LOW, HIGH) * (1 - 0.012 * Math.min(held, 14));
        return { x: at.x, y: at.y, lift: 0, distance, heading: heading + side * 0.016 * held, pitch: slant(distance) };
      },
    };
  }

  /** Beside the place where a line is about to give way, looking down it with both sides in the picture. The camera stays when they turn and run. */
  brink(unit: number, at: number): Take {
    const u = this.look.unit(at - 1, unit)!, fx = Math.sin(u.facing), fy = Math.cos(u.facing), edge = this.look.heart(at - 3, u.x + (fx * u.depth) / 2, u.y + (fy * u.depth) / 2, 60);
    // no further along the line than its own men stand
    const off = clamp((edge.x - u.x) * fy - (edge.y - u.y) * fx, -u.width * 0.35, u.width * 0.35), x0 = u.x + (fx * u.depth) / 2 + fy * off, y0 = u.y + (fy * u.depth) / 2 - fx * off;
    const now = this.camera.now.heading, side = Math.abs(turn(now, u.facing + 1.3)) < Math.abs(turn(now, u.facing - 1.3)) ? 1 : -1;
    let to: { x: number; y: number } | undefined, asked = -1;
    let x = x0, y = y0;
    return {
      why: "the brink",
      pose: (t, held, dt) => {
        // the men stand a little behind the place the rules give them, so the camera looks for them
        if (t < at && t > asked) (asked = t + 1), (to = this.foremost(unit, x0, y0, fx, fy));
        // and once they run it goes along with the last of them
        else if (t > Math.max(at, asked)) (asked = t + 0.5), (to = this.stragglers(unit, x, y) ?? to);
        const k = this.near ? ease(dt, 1.2) : 1;
        (x = lerp(x, to?.x ?? x0, k)), (y = lerp(y, to?.y ?? y0, k));
        return { x, y, lift: 1.2, distance: 25 - 5 * smooth(0, 6, held), heading: u.facing + side * (1.3 + 0.012 * held), pitch: 0.2 };
      },
    };
  }

  /** On the ground between two lines that come together, looking down it with one on either hand, nearer and nearer as it closes. */
  clash(pair: readonly [number, number], aim: (t: number) => Aim, along: (t: number) => number): Take {
    const bodies = pair.map((unit) => this.some(unit)), now = this.camera.now.heading, face = along(this.last), side = Math.abs(turn(now, face + ABREAST)) < Math.abs(turn(now, face - ABREAST)) ? 1 : -1;
    let touch: Touch | undefined, asked = -Infinity, last: Pose | undefined;
    return {
      why: "the lines close",
      pose: (t, held, dt) => {
        if (t > asked + 0.5) (asked = t), (touch = this.touch(bodies, t, Infinity) ?? touch);
        // two who are still far apart do not fit in one picture, so it stays with the second of them until they do
        const { x: mx, y: my, gap, foe } = touch ?? { ...aim(t), gap: LOW, foe: aim(t) }, aside = clamp((gap - LOW) / LOW), x = lerp(mx, foe.x, aside), y = lerp(my, foe.y, aside), k = last && this.near ? ease(dt, 0.9) : 1;
        const distance = clamp(gap * 1.7 + 8, 24, 90);
        return (last = { x: lerp(last?.x ?? x, x, k), y: lerp(last?.y ?? y, y, k), lift: 1.2, distance: lerp(last?.distance ?? distance, distance, k), heading: face + side * (ABREAST + 0.012 * held), pitch: 0.17 });
      },
    };
  }

  /** Beside one man, near enough to know him: he falls or he stays, and the camera with him. */
  him(man: number, mounted: boolean, far = 0): Take {
    let last: Pose | undefined, heading: number | undefined;
    const side = hash(++this.count) > 0.5 ? 1 : -1;
    return {
      why: "one man",
      pose: (t, held, dt) => {
        // before his part of the record is open the camera goes to where his unit stands
        const u = this.look.unit(t, this.rec.roster.men[man * 4 + 1] & 65535)!, s = this.look.sight(man, t) ?? { x: u.x, y: u.y, facing: u.facing, up: true, gone: false };
        if (s.gone) return last ?? { ...this.camera.now };
        if (heading === undefined && this.near) heading = this.open(t, s, 8 + far);
        const want: Pose = { x: s.x, y: s.y, lift: s.up ? (mounted ? 1.7 : 1.2) : 0.6, distance: ((mounted ? 9.5 : 7) + far) * (1 - 0.012 * Math.min(held, 12)), heading: (heading ?? s.facing + Math.PI - side * 0.6) + side * 0.012 * held, pitch: far ? 0.2 : 0.13 };
        if (!last) return (last = want);
        const k = ease(dt, 5);
        return (last = { ...want, x: lerp(last.x, want.x, k), y: lerp(last.y, want.y, k), lift: lerp(last.lift, want.lift, k), heading: last.heading + turn(last.heading, want.heading) * ease(dt, 1.4) });
      },
    };
  }

  /** Low beside the leading men of a body on its way, going along with them, or beside those of a long row who will strike at `there`. */
  beside(unit: number, there?: { x: number; y: number }): Take {
    const r = this.rec.roster, side = hash(++this.count) > 0.5 ? 1 : -1, kind = r.kinds[r.units[unit].kind], distance = kind.drives ? 20 : kind.mounted ? 12 : 8;
    const men = this.men(unit);
    let leader: number | undefined, last: Pose | undefined;
    return {
      why: "on their way",
      pose: (t, held, dt) => {
        const u = this.look.unit(t, unit);
        if (!u) return last ?? { ...this.camera.now };
        const fx = Math.sin(u.facing), fy = Math.cos(u.facing);
        // when he falls the camera goes on with another
        if (this.near && (leader === undefined || !this.look.sight(leader, t)?.up)) {
          // one of the foremost on the camera's side, so that the rest are seen coming on behind him, but not the last of the row, or half the picture is empty
          const aim = there ? (there.x - u.x) * fy - (there.y - u.y) * fx : side * Math.max(0, u.width / 2 - INWARD), wide = there ? STRIKES : 2;
          const up = men.flatMap((i) => {
            const s = this.look.sight(i, t);
            return s?.up ? [{ i, ahead: (s.x - u.x) * fx + (s.y - u.y) * fy, off: Math.max(0, Math.abs((s.x - u.x) * fy - (s.y - u.y) * fx - aim) - wide) }] : [];
          });
          // of those abreast of that place, whichever way their block still has to turn; the very first may have strayed from the others and would show nothing but himself
          const row = up.filter(({ off }) => off === 0).sort((p, q) => q.ahead - p.ahead);
          leader = (row[Math.min(2, row.length - 1)] ?? up.sort((p, q) => p.off - q.off)[0])?.i;
        }
        const he = leader === undefined ? undefined : this.look.sight(leader, t);
        const x = he?.up ? he.x : u.x + (fx * u.depth) / 2, y = he?.up ? he.y : u.y + (fy * u.depth) / 2;
        const want: Pose = { x: x - fx * 1.5, y: y - fy * 1.5, lift: distance > 9 ? 1.6 : 1.25, distance: distance * (1 - 0.01 * Math.min(held, 12)), heading: u.facing + Math.PI + side * (0.8 + 0.03 * held), pitch: 0.09 };
        if (!last) return (last = want);
        const k = ease(dt, 5);
        return (last = { ...want, x: lerp(last.x, want.x, k), y: lerp(last.y, want.y, k), heading: last.heading + turn(last.heading, want.heading) * ease(dt, 1.2) });
      },
    };
  }

  /** Down among the men where blows fall, with two who fight each other in the middle. */
  among(at: number, x: number, y: number): Take {
    const place = this.look.thickest(at, 14, { x, y, reach: 90 }) ?? { x, y }, line = this.look.across(at, place.x, place.y);
    let pair: Pair | null | undefined, last: Pose | undefined, next = -1, misses = 0, aside: { x: number; y: number } | undefined;
    const deserted = this.deserted(), far = hash(++this.count), side = far > 0.5 ? 1 : -1, near = 6 + 3 * hash(this.count + 5);
    return {
      why: "the men",
      spent: () => misses > 2 || (last !== undefined && deserted(last.x, last.y, 15)),
      pose: (t, held, dt) => {
        const hot = this.look.thickest(t, 6, { x: place.x, y: place.y, reach: 60 }) ?? place, c = this.look.heart(t, hot.x, hot.y, 24);
        const meeting: Pose = { x: aside?.x ?? c.x, y: aside?.y ?? c.y, lift: 1, distance: 24, heading: line + side * 1.3, pitch: 0.2 };
        if (!pair && t > next) {
          next = t + 1;
          pair = this.look.fighters(t + 1, { ...(this.look.thickest(t + 1, 14, { ...c, reach: 90 }) ?? c), reach: 40 }, true);
          if (pair === null) misses++;
          // until two are found it looks at the nearest men, never at an empty place
          if (!pair) aside = this.crowd(c.x, c.y, 15);
        } else if (pair && t > pair.over + 3.5 && t > next) {
          // their quarrel is settled: drift to the nearest one still going on
          next = t + 2;
          const then = this.look.fighters(t + 1, { x: pair.x, y: pair.y, reach: 16 }, true) ?? this.look.fighters(t + 1, { ...(this.look.thickest(t, 12, { x: pair.x, y: pair.y, reach: 50 }) ?? pair), reach: 24 }, true);
          if (then) pair = then;
          else if (then === null) misses++;
        }
        // nobody has struck here for a while, nor will soon: move on
        if (held > 2 && this.look.heat(t - 2, c.x, c.y, 24, 7) < BUSY / 4 && !(pair && this.look.heat(t - 2, pair.x, pair.y, 14, 7) > 0.5)) misses = 3;
        const goal = pair && this.look.between(t, pair, near, this.camera.now.heading);
        const want: Pose = goal ? { x: goal.x, y: goal.y, lift: pair!.room ? 1.5 : 1.15, distance: (near + pair!.room) * (1 - 0.01 * Math.min(held, 16)), heading: goal.heading + side * 0.012 * held, pitch: 0.08 + 0.05 * far } : meeting;
        if (!last) return (last = want);
        const k = ease(dt, 2.4);
        return (last = { x: lerp(last.x, want.x, k), y: lerp(last.y, want.y, k), lift: want.lift, distance: lerp(last.distance, want.distance, k), heading: last.heading + turn(last.heading, want.heading) * ease(dt, 1.4), pitch: lerp(last.pitch, want.pitch, k) });
      },
    };
  }

  /** Along the front of men who stand and wait, close enough to see them breathe. */
  faces(unit: number): Take {
    const start = this.look.unit(this.last, unit)!, side = hash(++this.count) > 0.5 ? 1 : -1;
    let { x, y, facing } = start;
    return {
      why: "men waiting",
      pose: (t, held, dt) => {
        const k = this.near ? ease(dt, 1.5) : 1, u = this.look.unit(t, unit) ?? start, half = Math.max(2, u.width / 2 - 5), along = side * clamp(-Math.min(half, 5) + 0.62 * held, -half, half);
        facing += turn(facing, u.facing) * k;
        const fx = Math.sin(facing), fy = Math.cos(facing);
        (x = lerp(x, u.x + fx * u.depth * 0.5, k)), (y = lerp(y, u.y + fy * u.depth * 0.5, k));
        return { x: x + fy * along, y: y - fx * along, lift: 1.35, distance: 6.6, heading: facing + Math.PI - side * 0.75, pitch: 0.06 };
      },
    };
  }

  /** Beside men who shoot, with those they shoot at beyond them, or the other way round. */
  volley(at: number, x: number, y: number): Take | undefined {
    let ends = this.look.exchange(at, x, y, 50);
    if (!ends) return undefined;
    const s0 = hash(++this.count), side = s0 > 0.5 ? 1 : -1, behindShooters = this.look.men(at, ...ends.from) * (0.4 + hash(this.count + 11)) > this.look.men(at, ...ends.to) * 0.9;
    const near = [...(behindShooters ? ends.from : ends.to)] as [number, number], far = [...(behindShooters ? ends.to : ends.from)] as [number, number], deserted = this.deserted();
    let heading: number | undefined, seen: Pose | undefined;
    return {
      why: "the shooting",
      spent: () => !!seen && deserted(seen.x, seen.y, 30),
      pose: (t, held, dt) => {
        const target = behindShooters ? far : near, k = ease(dt, 0.8);
        ends = this.look.exchange(Math.max(t, at), target[0], target[1], 50) ?? ends!;
        const [n, f] = behindShooters ? [ends.from, ends.to] : [ends.to, ends.from];
        for (const i of [0, 1] as const) (near[i] = lerp(near[i], n[i], k)), (far[i] = lerp(far[i], f[i], k));
        const gap = Math.hypot(far[0] - near[0], far[1] - near[1]), way = Math.atan2(far[0] - near[0], far[1] - near[1]);
        heading = heading === undefined ? way : heading + turn(heading, way) * ease(dt, 0.5);
        // from far apart the nearer body fills the foreground and the other stands beyond
        const share = Math.min(0.4, 12 / gap), distance = clamp(gap * share + 30, 45, 70) * (1 - 0.01 * Math.min(held, 14));
        return (seen = { x: lerp(near[0], far[0], share), y: lerp(near[1], far[1], share), lift: 0, distance, heading: heading + side * (0.2 + 0.012 * held), pitch: 0.17 });
      },
    };
  }

  /** Before those who won, who shout and watch the beaten run, where their faces are seen. */
  triumph(at: number, lost: number): Take | undefined {
    const { units, kinds } = this.rec.roster, row = this.look.row(at), beaten = row.filter((u) => units[u.unit].side === lost && u.standing + u.running >= 12);
    const close = (u: UnitMoment): number => beaten.reduce((n, o) => n + (Math.hypot(o.x - u.x, o.y - u.y) < WATCHED ? o.standing + o.running : 0), 0);
    // riders keep to the saddle and show less of their joy
    const score = (u: UnitMoment): number => ((kinds[units[u.unit].kind].mounted ? 0.4 : 1) * Math.min(u.standing, 400) * Math.min(close(u), 800)) / (200 + Math.hypot(u.x - this.camera.now.x, u.y - this.camera.now.y)), won = row.filter((u) => units[u.unit].side !== lost && !u.broken && u.standing >= 40 && !kinds[units[u.unit].kind].drives);
    const u = won.length ? won.reduce((a, b) => (score(b) > score(a) ? b : a)) : undefined;
    if (!u || !score(u)) return undefined;
    const mounted = kinds[units[u.unit].kind].mounted, side = hash(++this.count) > 0.5 ? 1 : -1, men = this.men(u.unit);
    let man: number | undefined, looks = u.facing, last: Pose | undefined;
    return {
      why: "those who won",
      pose: (t, held, dt) => {
        if (man === undefined) {
          // most have turned to watch the beaten, wherever those run, so the camera goes to where they look from
          const seen = men.flatMap((i) => { const he = this.look.sight(i, t); return he?.up ? [{ i, ...he }] : []; });
          looks = Math.atan2(seen.reduce((n, he) => n + Math.sin(he.facing), 0), seen.reduce((n, he) => n + Math.cos(he.facing), 0));
          const fx = Math.sin(looks), fy = Math.cos(looks), off = (he: { x: number; y: number }): number => Math.abs((he.x - u.x) * fy - (he.y - u.y) * fx) - 2 * ((he.x - u.x) * fx + (he.y - u.y) * fy);
          // one of the foremost near the middle: where a body has come apart, nobody stands in the middle of it
          if (seen.length && this.near) man = seen.reduce((a, b) => (off(b) < off(a) ? b : a)).i;
        }
        const he = man === undefined ? undefined : this.look.sight(man, t), x = he?.up ? he.x : u.x + (Math.sin(looks) * u.depth) / 2, y = he?.up ? he.y : u.y + (Math.cos(looks) * u.depth) / 2, k = last ? ease(dt, 1.5) : 1, heading = looks + Math.PI + side * (0.6 - 0.015 * held);
        return (last = { x: lerp(last?.x ?? x, x, k), y: lerp(last?.y ?? y, y, k), lift: mounted ? 1.7 : 1.3, distance: (mounted ? 13 : 9.5) + 0.25 * held, heading: last ? last.heading + turn(last.heading, heading) * k : heading, pitch: 0.09 + 0.004 * held });
      },
    };
  }

  /** An army and everybody around it, from high enough to see that there is no way out. */
  ring(side: number): Take {
    const from = clamp(turn(0, this.camera.now.heading), -0.5, 0.5), box = (t: number): Aim => {
      const mine = this.look.foot(t, side), all = this.look.row(t).filter((u) => !u.broken && u.standing >= 12 && !this.rec.roster.kinds[this.rec.roster.units[u.unit].kind].loose && mine.some((o) => Math.hypot(u.x - o.x, u.y - o.y) < 200));
      const ends = (of: "x" | "y"): [number, number] => [Math.min(...all.map((u) => u[of] - Math.max(u.width, u.depth) / 2)), Math.max(...all.map((u) => u[of] + Math.max(u.width, u.depth) / 2))];
      const [x0, x1] = ends("x"), [y0, y1] = ends("y");
      return { x: (x0 + x1) / 2, y: (y0 + y1) / 2, across: Math.max(x1 - x0, (y1 - y0) * 1.5) };
    };
    let at = box(this.last);
    return {
      why: "the ring",
      pose: (t, held, dt) => {
        const to = box(t), k = this.near ? ease(dt, 0.7) : 1;
        if (Number.isFinite(to.across)) at = { x: lerp(at.x, to.x, k), y: lerp(at.y, to.y, k), across: lerp(at.across, to.across, k) };
        const distance = (at.across + 60) * 1.15 * (1 - 0.008 * Math.min(held, 20));
        return { x: at.x, y: at.y, lift: 0, distance, heading: from + 0.008 * held, pitch: easyPitch(distance) * 0.9 };
      },
    };
  }

  /** The whole action, turning a very little. `apart` while the armies still face each other: then nearly everyone is in the picture, and later the view leans toward where they fight. */
  wide(apart: boolean): Take {
    const s0 = hash(++this.count), way = s0 > 0.5 ? 1 : -1, base = (s0 - 0.5) * 0.5;
    // where the armies are, leaving out the few who have strayed far from everyone
    const span = (v: [number, number][], cut: number): [number, number] => {
      v.sort((p, q) => p[0] - q[0]);
      const all = v.reduce((n, p) => n + p[1], 0), at = (share: number): number => {
        let n = 0;
        for (const p of v) if ((n += p[1]) >= all * share) return p[0];
        return v[v.length - 1][0];
      };
      return [at(cut), at(1 - cut)];
    };
    const box = (t: number): [number, number, number] => {
      const xs: [number, number][] = [], ys: [number, number][] = [], sides: [number, number][][] = [[], []];
      for (const m of this.look.row(t)) {
        if (m.broken || m.standing < 12) continue;
        xs.push([m.x - m.width / 2, m.standing], [m.x + m.width / 2, m.standing]);
        ys.push([m.y, m.standing]);
        sides[this.rec.roster.units[m.unit].side].push([m.y, m.standing]);
      }
      if (!xs.length) return [0, 0, 700];
      let hot = 0;
      const fx: [number, number][] = [], fy: [number, number][] = [];
      for (let s = Math.max(0, Math.floor(t) - 10); s < t + 10; s++) for (const c of this.rec.fights[s] ?? []) {
        const k = action(c) * this.look.part(t, c.x, c.y);
        if (k > 0) (hot += k), fx.push([c.x, k]), fy.push([c.y, k]);
      }
      const lean = apart ? 0 : 0.8 * clamp(hot / 40), cut = apart ? 0.004 : lerp(0.01, 0.08, clamp(hot / 40)), [x0, x1] = span(xs, cut), ends = apart ? sides.filter((v) => v.length).flatMap((v) => span(v, 0.08)) : span(ys, cut), y0 = Math.min(...ends), y1 = Math.max(...ends);
      const need = (w: number, h: number): number => Math.max(w, h * 1.5, 260), all = need(x1 - x0, (y1 - y0) * (apart ? 1.2 : 1.1) + 60);
      if (!lean) return [(x0 + x1) / 2, (y0 + y1) / 2, all];
      const [u0, u1] = span(fx, 0.1), [v0, v1] = span(fy, 0.1);
      return [lerp((x0 + x1) / 2, (u0 + u1) / 2, lean), lerp((y0 + y1) / 2, (v0 + v1) / 2, lean), Math.min(all, lerp(all, need(u1 - u0 + 120, v1 - v0 + 100), lean))];
    };
    let [cx, cy, across] = box(this.last);
    return {
      why: "the field",
      pose: (t, held, dt) => {
        const k = ease(dt, 0.6), [bx, by, bw] = box(t);
        (cx = lerp(cx, bx, k)), (cy = lerp(cy, by, k)), (across = lerp(across, bw, k));
        const distance = clamp(across * 1.08 + 50, 260, 6500) * (1 - (apart ? 0.002 : 0.006) * Math.min(held, 25));
        return { x: cx, y: cy, lift: 0, distance, heading: base + way * 0.01 * held, pitch: easyPitch(distance) * (apart ? 1 : 0.86) };
      },
    };
  }

  /** A few of a unit's men, from all over it. */
  private some(unit: number): number[] {
    const all = this.men(unit), step = Math.max(1, Math.floor(all.length / SAMPLED));
    return all.filter((_, n) => n % step === 0);
  }
  private men(unit: number): number[] {
    const { men, people } = this.rec.roster, found: number[] = [];
    for (let i = 0; i < people; i++) if ((men[i * 4 + 1] & 65535) === unit) found.push(i);
    return found;
  }
  /** Where the men of two units stand nearest to each other, and how far apart they are there. */
  private touch(bodies: readonly number[][], t: number, within = CLOSED): Touch | undefined {
    const [a, b] = bodies.map((men) => men.flatMap((i) => { const s = this.look.sight(i, t); return s?.up ? [s] : []; }));
    let best: Touch | undefined, least = Infinity;
    for (const p of a) {
      // the nearest of all counts less than where many are near, or one stray man would draw the camera
      const near = b.map((q) => ({ q, d: Math.hypot(p.x - q.x, p.y - q.y) })).sort((x, y) => x.d - y.d).slice(0, 4), far = near.reduce((sum, { d }) => sum + d, 0) / near.length;
      if (far < least) (least = far), (best = { x: (p.x + near[0].q.x) / 2, y: (p.y + near[0].q.y) / 2, gap: far, foe: near[0].q });
    }
    return least < within ? best : undefined;
  }
  /** Where the foremost men of a unit stand near a place, looking the way it faces. */
  private foremost(unit: number, x: number, y: number, fx: number, fy: number): { x: number; y: number } | undefined {
    const near = this.men(unit).flatMap((i) => {
      const s = this.look.sight(i, this.last);
      return s?.up && Math.abs((s.x - x) * fy - (s.y - y) * fx) < 8 ? [{ x: s.x, y: s.y, ahead: (s.x - x) * fx + (s.y - y) * fy }] : [];
    }).sort((a, b) => b.ahead - a.ahead);
    return near[Math.min(6, near.length - 1)];
  }
  /** The middle of those of a unit's men who are nearest to a place. */
  private stragglers(unit: number, x: number, y: number): { x: number; y: number } | undefined {
    const all = this.men(unit).flatMap((i) => { const s = this.look.sight(i, this.last); return s?.up ? [{ x: s.x, y: s.y, far: Math.hypot(s.x - x, s.y - y) }] : []; }).sort((a, b) => a.far - b.far);
    // beasts are few and run far apart, and in the middle of them all there is nobody
    const up = all.slice(0, Math.min(2 * THRONG, Math.ceil(all.length / 4)));
    return up.length ? { x: up.reduce((n, s) => n + s.x, 0) / up.length, y: up.reduce((n, s) => n + s.y, 0) / up.length } : undefined;
  }
  /** Where the nearest body of men stands, if next to nobody is around a place. */
  private crowd(x: number, y: number, reach: number): { x: number; y: number } | undefined {
    const w = this.rec.around(this.last * this.rec.roster.ticks_per_second)?.a.words;
    if (!w) return undefined;
    const f = new Float32Array(w.buffer, w.byteOffset, w.length), cells = new Map<number, { n: number; x: number; y: number }>();
    let near = 0;
    for (let i = 0; i < w.length; i += WORDS) {
      if (((w[i + 2] >>> 24) & 15) !== 0) continue;
      const dx = f[i] - x, dy = f[i + 1] - y;
      if (Math.abs(dx) > SEARCHED || Math.abs(dy) > SEARCHED) continue;
      if (Math.abs(dx) < reach && Math.abs(dy) < reach && ++near >= 2 * THRONG) return undefined;
      const key = Math.round(dx / 30) * 1000 + Math.round(dy / 30), c = cells.get(key) ?? { n: 0, x: 0, y: 0 };
      c.n++, (c.x += f[i]), (c.y += f[i + 1]);
      cells.set(key, c);
    }
    return [...cells.values()].filter((c) => c.n >= THRONG).map((c) => ({ x: c.x / c.n, y: c.y / c.n })).sort((a, b) => Math.hypot(a.x - x, a.y - y) - Math.hypot(b.x - x, b.y - y))[0];
  }
  /** Tells when a place has had next to nobody on his feet for a while: riders may have gone through, or never come. */
  private deserted(): (x: number, y: number, reach: number) => boolean {
    let looked = -1e9, empty = 0;
    return (x, y, reach) => {
      if (this.last < looked + 1) return false;
      looked = this.last;
      const w = this.rec.around(this.last * this.rec.roster.ticks_per_second)?.a.words;
      if (!w) return false;
      const f = new Float32Array(w.buffer, w.byteOffset, w.length);
      let up = 0;
      for (let i = 0; i < w.length && up < FEW; i += WORDS) if (((w[i + 2] >>> 24) & 15) === 0 && Math.abs(f[i] - x) < reach && Math.abs(f[i + 1] - y) < reach) up++;
      empty = up < FEW ? empty + 1 : 0;
      return empty > 1;
    };
  }
  /** The side from which a man's face or fight is best seen, with the fewest others in the way. */
  private open(t: number, s: { x: number; y: number; facing: number }, distance: number): number {
    const w = this.rec.around(t * this.rec.roster.ticks_per_second)?.a.words;
    let best = s.facing + Math.PI - 0.6, least = Infinity;
    if (w) for (const by of [-2.6, -2.1, -1.6, 1.6, 2.1, 2.6]) {
      const cost = this.look.hidden(new Float32Array(w.buffer, w.byteOffset, w.length), w, s.x, s.y, s.facing + by, distance) + (3.14 - Math.abs(by)) * 0.8 + Math.abs(turn(this.camera.now.heading, s.facing + by)) * 0.4;
      if (cost < least) (least = cost), (best = s.facing + by);
    }
    return best;
  }
}

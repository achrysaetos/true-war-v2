import { duration, wentHome } from "../shared/moment.ts";
import type { Recording, Scenario, UnitState, Vec } from "../shared/types.ts";
import { Arms, reachOf, type News } from "./arms.ts";
import { bodiesOf, leads, roomOf, type Body } from "./bodies.ts";
import { cornerOf } from "./corner.ts";
import { Dry } from "./dry.ts";
import { Action, Means, NOBODY, WORDS } from "./footage.ts";
import { clamp, hash, turn } from "./math.ts";
import { fights, meeting } from "./meeting.ts";
import { Men, RATE, STEP } from "./men.ts";
import { Nearby } from "./nearby.ts";
import { trouble } from "./nerve.ts";
import { FOOT, HORSE, type Manner } from "./people.ts";
import { Ranks } from "./ranks.ts";
import { Staff } from "./staff.ts";
import { Trunks } from "./trunks.ts";

/** Steps the men take from one frame to the next. */
const PACES = 2;
/** Metres a second of men who leave the field unbeaten. */
const HOMEWARD = 1.6;
/** Seconds between two looks at who has fallen, when the men are put in the middle of a battle. */
const COARSE = 4;
/** Seconds a man who was thrown down lies stunned and gets up again. */
const STUNNED = 1.2, RISES = 1.2;
/** Metres a second of a rider who has lost his horse. */
const AFOOT = 5;
/** Seconds in which a body that has broken becomes a loose crowd. */
const SCATTER = 12;
/** Times as far as a round crowd that men who flee are strung out along their way, and to each side of it. */
const STREAMS = [2, 0.75];
/** Metres ahead that a fleeing man looks for water and walls, and how far he turns from his way to keep clear of them. */
const AHEAD = 9, ASIDE = [0, 0.5, -0.5, 1, -1, 1.5, -1.5, 2.1, -2.1];
/** Most metres that front ranks run out before their unit to throw. */
const OUT = 60;
/** How many metres a second a company's front moves to meet the enemy. */
const HEAVE = 2.2;
/** The same as a share of the pace at which its men run, for those who ride; and seconds for which a charge that has struck home carries them on at full pace. */
const CLOSES = 0.4, CARRIES = 6;
/** Battle seconds in which a marching column becomes a line: as long as the rules hold it for ragged. Its companies set off one after another, at so many times their walk. */
const FORMING = 6, AFTER = 0.5, BRISK = 1.6;
/** Ranks that level their pikes, and metres within which they pick out an enemy. */
const LEVEL = 5, PICK = 13;
/** Seconds within which the bodies of the winners see that it is over, and for which nearly everybody shouts then. */
const HEARS = 5, EXULTS = 10;
/** Metres that they come out of their places, to each side and, if they stand in front, ahead; and seconds they take for it. */
const LOOSENS = 1.6, STEPS_OUT = 7, SLACKENS = 12;
/** The cosine of the angle between a body's front and its way from which its men look along the way. */
const ALONG = 0.7;
/** Seconds for which a frightened man looks behind him, the share of such men who do when their unit is about to run, and metres a second above which they look where they go. */
const GLANCE = 2.2, GLANCES = 0.5, WALKING = 1.2;
/** Metres that riders who ride down a broken enemy leave their ranks, ahead and to each side. */
const CHASES = [16, 7];
/** Metres off, as in `threat`, at which the first and the last man of a front that waits raise their shields, and within which such men shout at whoever comes. */
const BRACES = [45, 15], DEFIES = 110;
/** The cosine of the angle between the way an enemy faces and the way to a unit, from which he comes at it. */
const TOWARD = 0.7;
/** Ranks that stand ready to meet a charge, or run in with weapons lowered. */
const READY = 3;
/** Seconds in which the ranks of infantry that charges come apart; metres that each rank then falls behind the one before it, that the boldest get ahead, and that they stray to each side; and seconds for which nearly everybody shouts first. */
const BURSTS = 2.5, TRAILS = 0.35, BOLD = 1.6, SWERVES = 0.3, ROARS = 2;
const LIFE = { Able: 0, Dead: 2, Gone: 3 };

/**
 * Turns the tracks of units into soldiers, in real metres and seconds. Each man walks to his place in the ranks, closes with
 * the enemy before him, falls when the rules say his unit has lost more, and runs when it breaks. Nothing he does reaches the
 * rules, so a battle can be taken up at any second: `raise` puts everyone about where he would be by then.
 */
export class Drill {
  readonly people: number;
  /** Leaders come after all the men of the ranks. */
  readonly staff: Staff;
  private readonly men: Men;
  private readonly bodies: Body[];
  private readonly ranks: Ranks;
  private readonly arms: Arms;
  private readonly nearby: Nearby;
  private readonly dry: Dry;
  private readonly trunks: Trunks;
  private readonly scenario: Scenario;
  /** The field in real metres. */
  private readonly width: number;
  private readonly height: number;
  private readonly corner: Vec;
  private course!: Recording;
  private fates: number[] = [];
  /** Who cheers, and at which second. */
  private cheer: [number, number][] = [];
  /** The same of whoever charges home. */
  private charges: [number, number][] = [];
  /** Which side wins, and at which second. */
  private won: { side: number; at: number } | undefined;
  /** Seconds of one pace. */
  private dt = 0;
  /** The share of a change of speed that a man on foot and a rider make in one pace. */
  private gathers = [0, 0];

  /** `trees` as in `Scenery`. */
  constructor(scenario: Scenario, trees: Float32Array = new Float32Array()) {
    this.scenario = scenario;
    this.trunks = new Trunks(trees);
    this.dry = new Dry(scenario);
    this.staff = new Staff(scenario);
    this.bodies = bodiesOf(scenario);
    this.men = new Men(this.bodies);
    this.people = this.men.count + this.staff.leaders.length;
    this.ranks = new Ranks(scenario, this.bodies, this.men, this.trunks);
    this.arms = new Arms(this.bodies, this.men, this.ranks);
    this.nearby = new Nearby(scenario, this.bodies, this.men);
    this.width = scenario.ground.width * scenario.scale;
    this.height = scenario.ground.height * scenario.scale;
    this.corner = cornerOf(scenario);
  }
  get tick(): number {
    return this.men.tick;
  }

  take(course: Recording): void {
    this.course = course;
    this.fates = this.staff.fates(course, this.scenario);
    this.ranks.take(course);
    this.won = course.outcome.winner === null ? undefined : { side: course.outcome.winner, at: course.outcome.time * this.scenario.scale };
    this.cheer = course.happenings.filter((h) => h.kind === "break" && h.foe >= 0).map((h) => [h.time * this.scenario.scale + 0.8, h.foe]);
    this.charges = course.happenings.filter((h) => h.kind === "charge").map((h) => [h.time * this.scenario.scale, h.unit]);
  }
  /** Seconds the men have to act, a few after the end included. */
  get lasts(): number {
    return duration(this.course) * this.scenario.scale + 6;
  }

  /** Puts everyone where he would be at a second of the battle, and those who have fallen by then about where they fell. */
  raise(time: number, only?: Set<number>): News {
    this.men.tick = Math.round((time * RATE) / STEP) * STEP;
    const t = this.men.tick / RATE;
    this.arms.clear();
    this.arms.rearm();
    this.ranks.clear();
    this.staff.rise();
    this.bodies.forEach((b, u) => {
      if (only && !only.has(u)) return;
      b.living = Array.from({ length: b.count }, (_, k) => b.first + k);
      b.front = [];
      b.broke = b.left = Infinity;
      b.cheers = b.drives = -1;
      b.threat = Infinity;
      b.charged = -Infinity;
      b.chased = -Infinity;
      b.slotted = t;
      b.formed = -Infinity;
      b.settled = false;
      b.companies.forEach((c) => ((c.living = b.each), (c.ahead = 0), (c.filled = t)));
      for (let i = b.first; i < b.first + b.count; i++) {
        this.men.alive[i] = 1;
        this.men.wounds[i] = this.men.shafts[i] = this.men.afoot[i] = this.men.held[i] = 0;
        this.men.vx[i] = this.men.vy[i] = 0;
        this.men.foe[i] = NOBODY;
        this.men.gap[i] = 1e9;
        this.men.next[i] = t + hash(i * 3 + 1) * 2;
        this.men.action[i] = Action.Stand;
        this.men.since[i] = this.men.tick;
      }
      for (let c = 0; c < t; c = Math.min(t, c + COARSE)) this.strew(b, this.ranks.at(u, Math.min(t, c + COARSE)), Math.min(t, c + COARSE));
      this.ranks.array(b, this.ranks.at(u, t));
    });
    const now = this.bodies.map((_, u) => this.ranks.at(u, t));
    // a company goes half the way to one that comes to meet it, so a few looks bring both to rest
    for (let k = 0; k < 4; k++) this.bodies.forEach((_, u) => this.ranks.dress(u, now, Infinity, false));
    this.bodies.forEach((b, u) => {
      this.ranks.seatAll(b, now[u]);
      if (only && !only.has(u)) return;
      const s = now[u];
      const flies = b.broke < Infinity, since = flies ? t - b.broke : 0, spread = crowdOf(s, since);
      for (const i of b.living) {
        const [x, y] = this.ranks.post(b, s, i, 0), [on, by] = strewn(i, spread), loose = flies ? clamp(since / SCATTER) : 0, c = Math.cos(s.facing), n = Math.sin(s.facing);
        this.men.x[i] = x + (s.at.x + c * on - n * by - x) * loose;
        this.men.y[i] = y + (s.at.y + n * on + c * by - y) * loose;
        if (flies) this.land(i, s.at.x, s.at.y);
        this.men.yaw[i] = Math.PI / 2 - s.facing;
      }
      this.scar(b, 1 - s.men / b.unit.men);
    });
    return this.arms.news(false);
  }
  /** Gives the living of a unit the wounds, worn shields and lost horses that come with such a loss, the first ranks more than the last. */
  private scar(b: Body, lost: number): void {
    if (lost < 0.01) return;
    for (const i of b.living) {
      const share = lost * (this.men.deep[i] < 4 ? 2 : 1), roll = hash(i * 71);
      if (roll < share * 0.8) this.arms.hurt(i, this.men.tick, Math.floor(hash(i * 71 + 1) * 4));
      if (hash(i * 71 + 2) < share) this.arms.stick(i, this.men.tick, Means.Javelin);
      if (b.manner.mounted && !b.manner.drives && roll > 1 - share * 0.15) this.arms.unhorse(i, this.men.tick);
    }
  }

  /** Lets those fall whom a unit has lost by a second of the battle, along the side on which it is struck. */
  private strew(b: Body, s: UnitState, t: number): void {
    if (s.doing === "rout" && b.broke === Infinity) b.broke = t;
    if (s.doing === "gone" && b.left === Infinity) {
      b.left = t;
      if (!wentHome(s)) b.broke = Math.min(b.broke, t);
    }
    const c = Math.cos(s.facing), n = Math.sin(s.facing);
    for (let lost = b.living.length - this.left(b, s); lost > 0; lost--) {
      const at = Math.floor(hash(b.first + b.living.length * 7) * b.living.length), chosen = b.living[at];
      // the leader, the standard and the trumpet last
      const who = leads(b, chosen) ? (b.living.find((o) => !leads(b, o)) ?? chosen) : chosen, p = (hash(who * 61) + hash(who * 61 + 4) - 1) * 0.7, q = hash(who * 61 + 1), thick = (q + hash(who * 61 + 5) - 1) * 0.7, wide = b.broke < t;
      b.living[b.living.indexOf(who)] = b.living[b.living.length - 1];
      b.living.pop();
      // thinner toward the edges, so that no outline of the unit is left on the ground
      const ahead = wide ? thick * s.depth * 2 : s.hit === null ? thick * s.depth : s.hit === "rear" ? -s.depth / 2 + q * 5 : s.hit === "flank" ? p * s.depth : s.depth / 2 + 2 - q * 6;
      const side = !wide && s.hit === "flank" ? (hash(who * 61 + 2) < 0.5 ? -1 : 1) * (s.width / 2 - q * 5) : p * s.width * (wide ? 1.4 : 1);
      this.men.x[who] = s.at.x + c * ahead + n * side;
      this.men.y[who] = s.at.y + n * ahead - c * side;
      this.men.yaw[who] = hash(who * 61 + 3) * 2 * Math.PI;
      this.men.alive[who] = 0;
      b.companies[this.men.in[who]].living--;
      this.men.action[who] = Action.Lie;
      this.men.since[who] = Math.max(0, Math.round((t - q * COARSE) * RATE));
    }
  }
  private left(b: Body, s: UnitState): number {
    return s.doing === "gone" ? Math.min(b.living.length, Math.round((s.men / b.unit.men) * b.count)) : Math.round((s.men / b.unit.men) * b.count);
  }

  /** Goes on to the next frame and says what happened on the way. */
  step(ticks: number): News {
    this.arms.clear();
    this.dt = ticks / RATE / PACES;
    this.gathers = [FOOT, HORSE].map(({ quick }) => 1 - Math.exp(-this.dt * quick));
    for (let p = 0; p < PACES; p++) this.pace((this.men.tick + ((p + 1) * ticks) / PACES) / RATE);
    this.men.tick += ticks;
    return this.arms.news(this.men.tick / RATE >= this.lasts);
  }

  private pace(t: number): void {
    const now = this.bodies.map((_, u) => this.ranks.at(u, t)), before = this.bodies.map((_, u) => this.ranks.at(u, t - this.dt));
    for (const [at, u] of this.cheer) if (at <= t && at > t - this.dt && now[u].morale > 0.2) (this.bodies[u].cheers = t + 3.5), (this.bodies[u].settled = false);
    for (const [at, u] of this.charges) if (at <= t && at > t - this.dt) this.bodies[u].drives = t + CARRIES;
    this.nearby.chart(now);
    const beaten = now.filter((s, u) => this.bodies[u].side !== this.won?.side && s.doing !== "gone");
    for (const b of this.bodies) b.fire = -1;
    now.forEach((s, u) => s.doing === "shoot" && s.foe >= 0 && (this.bodies[s.foe].fire = u));
    this.bodies.forEach((b, u) => {
      const s = now[u];
      b.threat = this.threat(u, now, before);
      if (s.doing === "charge" && before[u].doing !== "charge") b.charged = t;
      if (s.doing === "rout" && b.broke === Infinity) b.broke = t;
      if (s.doing === "gone" && b.left === Infinity) b.left = t;
      const home = wentHome(s);
      if (b.left < Infinity && b.broke === Infinity && !home) b.broke = b.left;
      if (b.left + 40 < t) return;
      this.bury(b, s, t);
      let vx = (s.at.x - before[u].at.x) / this.dt, vy = (s.at.y - before[u].at.y) / this.dt;
      if (b.left < Infinity && home) {
        // on their way home they march on past the place where the rules let them go
        [vx, vy] = [Math.cos(s.facing) * HOMEWARD, Math.sin(s.facing) * HOMEWARD];
        now[u] = { ...s, at: { x: s.at.x + vx * (t - b.left), y: s.at.y + vy * (t - b.left) } };
      }
      if (b.broke < Infinity) return this.run(b, s, vx, vy, t);
      // whoever goes after the beaten cheers once he has stopped
      if (s.because === "over" && s.doing === "pursue") b.chased = t;
      const wins = this.won?.side === b.side && b.chased !== t ? Math.min(t - this.won.at - hash(b.first) * HEARS, t - b.chased) : -1;
      const troubled = trouble(s.morale) > 0, low = !!s.hidden && !b.manner.mounted, same = b.low === low && before[u].doing === s.doing && vx === 0 && vy === 0 && before[u].facing === s.facing && before[u].width === s.width;
      this.ranks.dress(u, now, (b.drives > t || s.doing === "charge" ? b.manner.run : Math.max(HEAVE, b.manner.run * CLOSES)) * this.dt, b.drives > t);
      if (b.settled && same && !troubled && wins < 0 && !b.front.length && b.cheers < t && b.fire < 0 && b.threat > DEFIES && s.doing !== "shoot") return;
      b.low = low;
      // the rules have the whole column in line at once, and the men need time to get there
      if (b.unit.column && s.width > before[u].width * 1.2 && t > b.formed + FORMING * this.scenario.scale) b.formed = t;
      if (this.ranks.draw(b, s)) this.ranks.reform(b, s, t);
      this.keep(b, now[u], vx, vy, t, this.out(u, now), wins, wins > 0 ? nearest(s.at, beaten) : undefined);
      if (!same) b.settled = false;
    });
  }

  /** How far off an enemy is who comes at a unit that stands and waits, as `Body.threat` counts it. */
  private threat(u: number, now: UnitState[], before: UnitState[]): number {
    const s = now[u], { side, manner } = this.bodies[u];
    if (s.doing !== "stand" || s.hidden || manner.mounted) return Infinity;
    return now.reduce((least, o, v) => {
      if (this.bodies[v].side === side || (o.doing !== "march" && o.doing !== "charge")) return least;
      const dx = s.at.x - o.at.x, dy = s.at.y - o.at.y, far = Math.hypot(dx, dy);
      if (far > (DEFIES * HORSE.run) / FOOT.run + s.width + o.width || dx * Math.cos(o.facing) + dy * Math.sin(o.facing) < TOWARD * far) return least;
      const [p, q] = meeting(s, o), speed = Math.hypot(o.at.x - before[v].at.x, o.at.y - before[v].at.y) / this.dt;
      return speed < 0.5 ? least : Math.min(least, Math.hypot(q.x - p.x, q.y - p.y) * Math.min(1, FOOT.run / speed));
    }, Infinity);
  }

  /** Metres the front ranks of a unit that throws go out to reach the enemy. */
  private out(u: number, now: UnitState[]): number {
    const s = now[u], o = now[s.foe];
    if (!o || o.doing === "gone" || s.doing !== "shoot" || this.bodies[u].manner.throws === Means.Arrow || this.bodies[u].unit.kind === "engines") return 0;
    const [p, q] = meeting(s, o);
    return clamp(Math.hypot(q.x - p.x, q.y - p.y) - reachOf(this.bodies[u]) * 0.8, 0, OUT);
  }

  /** Men in their ranks: each goes to his place, and those who can reach an enemy fight him. `wins` is for how many seconds they have known that the battle is won, and `beaten` where those run whom they watch leave. */
  private keep(b: Body, s: UnitState, ux: number, uy: number, t: number, out: number, wins: number, beaten: Vec | undefined): void {
    const { manner: m } = b, won = wins > 0, fears = won || m.drives ? 0 : trouble(s.morale), slack = clamp(wins / SLACKENS), fighting = !won && fights(s.doing), pace = Math.hypot(ux, uy), run = Math.max(m.run, pace * (m.mounted ? 1.2 : 1.5)), forming = !fighting && t < b.formed + FORMING * this.scenario.scale, cheers = b.cheers > t, chases = s.doing === "pursue" && (m.mounted || s.because === "over") && !m.drives;
    const bursts = s.doing === "charge" && !m.mounted && !m.pike ? clamp((t - b.charged) / BURSTS) : 0;
    // a man taking long paces must not run past his place
    const pull = Math.min(1.7, 1 / this.dt);
    const brisk = (company: number): number => (forming ? (t < b.formed + company * AFTER ? 0 : m.walk * BRISK) : run), there = this.ranks.march(b, s, ux, uy, brisk, t, this.dt);
    // a line that walks to its side or back turns man by man and marches off, and fronts again where it halts
    const files = s.doing === "march" && pace > 0.5 && Math.cos(s.facing) * ux + Math.sin(s.facing) * uy < ALONG * pace;
    // men whose company makes for another place in the unit look where they go
    const looks = b.companies.map((c) => (files || Math.hypot(c.vx - ux, c.vy - uy) > 1 ? null : Math.PI / 2 - c.way)), astray = b.companies.map(() => 0);
    let worst = 0;
    for (const i of b.living) {
      const company = this.men.in[i], { x: mx, y: my, vx, vy, spin } = b.companies[company];
      let [tx, ty] = this.ranks.post(b, s, i, out);
      if (won && !m.drives) {
        const wide = (hash(i * 13) * 2 - 1) * LOOSENS * slack, ahead = ((hash(i * 13 + 1) * 2 - 1) * LOOSENS + (this.men.deep[i] < 3 ? hash(i * 13 + 2) ** 2 * STEPS_OUT : 0)) * slack, c = Math.cos(b.companies[company].way), n = Math.sin(b.companies[company].way);
        [tx, ty] = [tx + c * ahead + n * wide, ty + n * ahead - c * wide];
      }
      if (chases) {
        // each after a man of his own, the boldest far out in front
        const wide = (hash(i * 37) * 2 - 1) * CHASES[1], ahead = (hash(i * 37 + 1) * 1.5 - 0.5) * CHASES[0], c = Math.cos(b.companies[company].way), n = Math.sin(b.companies[company].way);
        [tx, ty] = [tx + c * ahead + n * wide, ty + n * ahead - c * wide];
      }
      if (bursts) {
        const wide = (hash(i * 41) * 2 - 1) * SWERVES * bursts, ahead = (hash(i * 41 + 1) * BOLD - this.men.deep[i] * TRAILS) * bursts, c = Math.cos(b.companies[company].way), n = Math.sin(b.companies[company].way);
        [tx, ty] = [tx + c * ahead + n * wide, ty + n * ahead - c * wide];
      }
      const dx = tx - this.men.x[i], dy = ty - this.men.y[i], off = Math.sqrt(dx * dx + dy * dy);
      astray[company] += off;
      if (off > worst) worst = off;
      const haste = forming && !this.nearby.hot[i] ? brisk(company) : won ? m.walk : run * 1.3;
      const watched = this.men.foe[i];
      let wx = vx - spin * (ty - my) + dx * pull, wy = vy + spin * (tx - mx) + dy * pull, face = looks[company], act: number = Action.Stand, foe = NOBODY;
      if (this.nearby.hot[i]) {
        foe = this.nearby.look(i, b.side, m.room);
        const { px, py } = this.nearby;
        wx += px * 2.5;
        wy += py * 2.5;
        if (foe !== NOBODY && (fighting || this.men.gap[i] < this.arms.keeps(i, foe, m) + 0.6) && off < 9) {
          // up to him and no farther, each at his own moment, so that the line heaves and never stands still
          const ex = this.men.x[foe] - this.men.x[i], ey = this.men.y[foe] - this.men.y[i], d = this.men.gap[i] || 1, want = this.arms.keeps(i, foe, m) + 0.25 * Math.sin(t * 1.9 + this.men.slant[i] * 40), k = clamp((d - want) * 1.6, -1.4, m.mounted ? 4 : 2.4);
          wx = wx * 0.35 + (ex / d) * k + px * 2;
          wy = wy * 0.35 + (ey / d) * k + py * 2;
          face = Math.atan2(ex, ey);
          act = Action.Guard;
          if (d < this.arms.keeps(i, foe, m) + 0.7) this.arms.strike(b, i, foe, t);
        }
      } else if (this.men.foe[i] !== NOBODY) (this.men.foe[i] = NOBODY), (this.men.gap[i] = 1e9);
      if (m.pike && act === Action.Stand && s.foe >= 0 && (fighting || s.doing === "charge")) {
        act = Action.Guard;
        if (this.men.deep[i] < LEVEL && foe === NOBODY) this.men.foe[i] = watched !== NOBODY && this.men.alive[watched] && Math.hypot(this.men.x[watched] - this.men.x[i], this.men.y[watched] - this.men.y[i]) < PICK ? watched : this.arms.target(i, s.foe, PICK);
      }
      if (act === Action.Stand && this.men.deep[i] < READY && (fighting || b.threat < BRACES[1] + (BRACES[0] - BRACES[1]) * hash(i * 43))) act = Action.Guard;
      if (s.doing === "shoot" && s.foe >= 0 && m.throws === Means.Bolt) this.arms.release(b, i, s, t);
      else if (s.doing === "shoot" && s.foe >= 0 && m.throws === Means.Arrow) {
        this.arms.loose(i, s.foe, t);
        // the bow stays in his hand, whether he rides or stands
        if (act === Action.Stand) act = Action.Shoot;
      } else if (s.doing === "shoot" && this.men.deep[i] < 2 && s.foe >= 0) this.arms.shoot(b, i, s, out, t);
      else if (m.volley && s.foe >= 0 && fighting && this.men.deep[i] < 2 && foe === NOBODY) this.arms.volley(b, i, s, t);
      if (b.fire >= 0 && foe === NOBODY && act !== Action.Guard && this.men.deep[i] < 4 && !m.mounted && hash(i * 5 + Math.floor(t / 4)) < 0.6) act = Action.Pinned;
      // foot that lies in wait keeps low until it moves; a rider stays in the saddle
      if (b.low && act === Action.Stand && pace < 0.3 && off < 1) act = Action.Crouch;
      if (s.doing === "charge" && foe === NOBODY && hash(i * 3 + Math.floor(t / 2)) < (t - b.charged < ROARS ? 0.7 : 0.3)) act = Action.Shout;
      // they shout at whoever comes, more of them the nearer he is
      else if (act === Action.Stand && b.threat < DEFIES && hash(i * 3 + Math.floor(t / 2 + hash(i))) < 0.4 * (1 - b.threat / DEFIES)) act = Action.Shout;
      if (won && foe === NOBODY) {
        if (hash(i * 3 + Math.floor(t / 1.5 + hash(i))) < (wins < EXULTS ? 0.75 : 0.35)) act = Action.Shout;
        // most watch those who run, and the others turn to their friends
        face = beaten && hash(i * 17) < 0.7 ? Math.atan2(beaten.x - this.men.x[i], beaten.y - this.men.y[i]) : (face ?? 0) + (hash(i * 17 + Math.floor(t / 6 + hash(i))) - 0.5) * 3;
      } else if (cheers && foe === NOBODY && hash(i * 3 + Math.floor(t)) < 0.7) act = Action.Shout;
      // men who may soon run look round for the way out, those at the back above all
      else if (fears && foe === NOBODY && pace < WALKING && this.men.deep[i] > 1 && hash(i * 29 + Math.floor(t / GLANCE + hash(i * 29))) < GLANCES * fears) (face = Math.PI * 1.5 - b.companies[company].way + (hash(i * 29 + 1) - 0.5)), (act = Action.Stand);
      this.go(i, wx, wy, haste, m, off > 2.5 && pace < 0.5 ? null : face, act, t);
    }
    b.settled = there && !won && worst < 0.6 && atRest(this.men.action, b.living);
    b.companies.forEach((c, k) => astray[k] / Math.max(1, c.living) > (m.mounted ? 7 : 4.5) + out && t - c.filled > 2 && this.ranks.refill(b, c, t));
  }

  /** Brings a man who would stand in water or a wall back toward the middle of his unit, as far as he must come. */
  private land(i: number, x: number, y: number): void {
    const dx = this.men.x[i] - x, dy = this.men.y[i] - y;
    for (let k = 1; k >= 0 && !this.dry.at(this.men.x[i], this.men.y[i]); k -= 0.125) (this.men.x[i] = x + dx * k), (this.men.y[i] = y + dy * k);
    [this.men.x[i], this.men.y[i]] = this.dry.at(this.men.x[i], this.men.y[i]) ? [this.men.x[i], this.men.y[i]] : this.dry.shore(this.men.x[i], this.men.y[i]);
  }

  /** Men who have broken: every one for himself, thinning out as they go, away from whoever is behind them. */
  private run(b: Body, s: UnitState, ux: number, uy: number, t: number): void {
    const { manner: m } = b, gone = b.left < t, since = t - b.broke, c = Math.cos(s.facing), n = Math.sin(s.facing);
    const lead = Math.max(Math.hypot(ux, uy), gone ? m.run * 0.8 : m.run * 0.55), ax = s.at.x, ay = s.at.y, spread = crowdOf(s, since);
    for (const i of b.living) {
      const wake = clamp((since - hash(i * 11) * 5) / 0.7), own = lead * (0.72 + 0.6 * hash(i * 11 + 1)), way = (hash(i * 11 + 2) - 0.5) * 1.1 + 0.35 * Math.sin(t * 0.7 + this.men.slant[i] * 9), cw = Math.cos(way), sw = Math.sin(way);
      let wx = (c * cw - n * sw) * own, wy = (n * cw + c * sw) * own;
      const dx = ax - this.men.x[i], dy = ay - this.men.y[i], far = Math.sqrt(dx * dx + dy * dy);
      if (!gone) {
        // each drifts to a place of his own in the crowd, or they would all end up along its edge
        const [on, by, r] = strewn(i, spread), loose = clamp(since / SCATTER), pull = Math.min(0.25, (m.run * 0.4) / (far + r + 1));
        wx += (ux + (dx + c * on - n * by) * pull - wx) * loose * 0.8;
        wy += (uy + (dy + n * on + c * by) * pull - wy) * loose * 0.8;
      }
      if (this.nearby.hot[i]) {
        const foe = this.nearby.look(i, b.side, m.room);
        wx += this.nearby.px * 2;
        wy += this.nearby.py * 2;
        if (foe !== NOBODY) {
          const d = this.men.gap[i] || 1;
          wx -= ((this.men.x[foe] - this.men.x[i]) / d) * 1.2;
          wy -= ((this.men.y[foe] - this.men.y[i]) / d) * 1.2;
        }
      } else this.men.foe[i] = NOBODY;
      const wasX = this.men.x[i], wasY = this.men.y[i], v = Math.hypot(wx, wy);
      if (!this.dry.at(wasX, wasY)) {
        const [x, y] = this.dry.shore(wasX, wasY), d = Math.hypot(x - wasX, y - wasY) || 1;
        (wx = ((x - wasX) / d) * m.run), (wy = ((y - wasY) / d) * m.run);
      } else if (v > 0.1) {
        const free = ASIDE.find((a) => [0.4, 1].every((k) => this.dry.at(wasX + ((wx * Math.cos(a) - wy * Math.sin(a)) / v) * AHEAD * k, wasY + ((wy * Math.cos(a) + wx * Math.sin(a)) / v) * AHEAD * k))) ?? Math.PI;
        if (free) [wx, wy] = [wx * Math.cos(free) - wy * Math.sin(free), wy * Math.cos(free) + wx * Math.sin(free)];
      }
      [wx, wy] = this.trunks.round(wasX, wasY, wx, wy, roomOf(m));
      this.go(i, wx * wake, wy * wake, m.run * 1.25, m, null, wake > 0 ? (m.drives ? Action.Rampage : Action.Flee) : Action.Backstep, t);
      // nobody is carried over the edge by his own speed
      if (this.dry.at(wasX, wasY) && !this.dry.at(this.men.x[i], this.men.y[i])) (this.men.x[i] = wasX), (this.men.y[i] = wasY), (this.men.vx[i] = this.men.vy[i] = 0);
    }
  }

  /** One step of one man toward the speed he wants. `face` is null when he looks where he goes. */
  private go(i: number, wx: number, wy: number, most: number, m: Manner, face: number | null, act: number, t: number): void {
    if (this.men.held[i] > 0) {
      if (this.men.held[i] > t) return void (this.men.vx[i] = this.men.vy[i] = 0);
      const down = this.men.action[i], at = Math.round(this.men.held[i] * RATE);
      this.men.held[i] = 0;
      if (down === Action.Fall || down === Action.HorseFall) return this.arms.jolt(i, Action.Lie, at, STUNNED * (0.5 + hash(i + at)));
      if (down === Action.Lie) return this.arms.jolt(i, Action.Rise, at, RISES);
    }
    const rides = m.mounted && !this.men.afoot[i];
    if (!rides && most > AFOOT * 1.4) most = AFOOT * 1.4;
    const want = Math.sqrt(wx * wx + wy * wy), cap = want > most ? most / want : 1, k = m.mounted ? this.gathers[1] : this.gathers[0];
    this.men.vx[i] += (wx * cap - this.men.vx[i]) * k;
    this.men.vy[i] += (wy * cap - this.men.vy[i]) * k;
    let v = Math.sqrt(this.men.vx[i] ** 2 + this.men.vy[i] ** 2);
    if (v < 0.12) this.men.vx[i] = this.men.vy[i] = v = 0;
    this.men.x[i] += this.men.vx[i] * this.dt;
    this.men.y[i] += this.men.vy[i] * this.dt;
    if (this.trunks.any) [this.men.x[i], this.men.y[i]] = this.trunks.out(this.men.x[i], this.men.y[i], roomOf(m));
    // a horse goes where it looks, a man may side-step
    const look = face === null || (rides && v > 2 && act !== Action.Guard) ? (v > 0.6 ? Math.atan2(this.men.vx[i], this.men.vy[i]) : this.men.yaw[i]) : face;
    let by = look - this.men.yaw[i];
    if (by > Math.PI || by < -Math.PI) by = turn(this.men.yaw[i], look);
    this.men.yaw[i] += clamp(by, -m.turns * this.dt, m.turns * this.dt);
    const seen = !rides && v > 0.1 && act !== Action.Guard && this.dry.climbs(this.men.x[i], this.men.y[i]) ? Action.Climb : (act === Action.Stand || act === Action.Pinned) && v > 0.3 ? (v > m.walk * 1.7 ? Action.Run : Action.Walk) : act;
    if (seen !== this.men.action[i]) (this.men.action[i] = seen), (this.men.since[i] = Math.round(t * RATE));
  }

  /** Lets as many men fall as the rules have taken from the unit, first of all those who have an enemy before them. */
  private bury(b: Body, s: UnitState, t: number): void {
    if (b.left < Infinity) return;
    let lost = b.living.length - this.left(b, s);
    if (lost > 0) b.settled = false;
    while (lost-- > 0 && b.living.length > 0) {
      // a sample is enough: those fighting are many, and nobody can tell that it was not the very nearest
      const beat = Math.round(t * RATE) * 31 + lost, pool = b.front.length ? b.front : b.living;
      let i = NOBODY, least = Infinity;
      for (let k = 0; k < 12; k++) {
        const o = pool[Math.floor(hash(beat * 24 + k + b.first) * pool.length)], cost = this.men.gap[o] + this.men.deep[o] * 0.1 + (leads(b, o) ? 9 : 0);
        if (this.men.alive[o] && cost < least) (least = cost), (i = o);
      }
      if (i === NOBODY) i = b.living[b.living.length - 1];
      const foe = this.men.foe[i], tick = Math.round(t * RATE) + Math.floor(hash(i + 9) * 2), at = b.living.indexOf(i);
      b.living[at] = b.living[b.living.length - 1];
      b.living.pop();
      this.men.alive[i] = 0;
      this.men.action[i] = Action.Fall;
      this.men.since[i] = tick;
      if (foe !== NOBODY && this.men.alive[foe] && this.men.gap[i] < 3) this.arms.kill(foe, i, tick);
      else if (b.fire >= 0) this.arms.shot(b.fire, i, tick);
      // the file behind him steps up
      const m = b.companies[this.men.in[i]], own: number[] = [];
      for (let o = m.first; o < m.first + b.each; o++) {
        if (!this.men.alive[o]) continue;
        if (this.men.deep[o] > this.men.deep[i] && Math.abs(this.men.along[o] - this.men.along[i]) < b.file / 2) this.men.deep[o]--;
        own.push(o);
      }
      if (--m.living === 0) this.ranks.close(b);
      // files grown very unequal are made even again
      else if (++m.lost >= b.plan.files) this.ranks.fill(b, m, own.sort((p, q) => this.men.deep[p] - this.men.deep[q] || this.men.along[p] - this.men.along[q]));
    }
  }

  /** Writes where everyone is now, as the graphics chip wants it. */
  write(words: Uint32Array, only?: Set<number>): void {
    const F = new Float32Array(words.buffer, words.byteOffset, words.length), t = this.men.tick / RATE;
    this.bodies.forEach((b, u) => {
      if (only && !only.has(u)) return;
      const s = this.ranks.at(u, t), flees = b.broke < t, out = b.left + 40 < t, fear = clamp(flees ? 0.9 : 0.75 - s.morale), drop = flees ? clamp((t - b.broke) / 20) * 0.7 : 0;
      const breath = Math.round(255 * (0.95 - 0.4 * clamp(t / this.lasts))) | (Math.round(255 * fear) << 8) | (b.manner.throws === undefined ? 0 : 1 << 28);
      for (let i = b.first, w = i * WORDS; i < b.first + b.count; i++, w += WORDS) {
        const x = this.men.x[i], y = this.men.y[i];
        let act = this.men.action[i], life = LIFE.Able;
        if (!this.men.alive[i]) {
          life = LIFE.Dead;
          if (act === Action.Fall && this.men.tick > this.men.since[i] + 12) (this.men.action[i] = act = Action.Lie), (this.men.since[i] += 12);
        } else if (out || Math.abs(x - this.corner.x - this.width / 2) > this.width * 0.75 || Math.abs(y - this.corner.y - this.height / 2) > this.height * 0.75) life = LIFE.Gone;
        F[w] = x;
        F[w + 1] = y;
        words[w + 2] = (Math.round(((this.men.yaw[i] + (act < 2 ? 0.55 : 0.3) * this.men.slant[i]) / (2 * Math.PI)) * 256) & 255) | (act << 8) | (this.men.detail[i] << 16) | (life << 24);
        words[w + 3] = (breath | ((this.men.gap[i] < 3 ? 120 : 30) << 16) | (this.men.wounds[i] << 24) | (this.men.afoot[i] << 29) | (hands(this.men.drops[i] < drop, b.manner) << 30)) >>> 0;
        words[w + 4] = act === Action.Guard ? this.men.foe[i] : NOBODY;
        words[w + 5] = this.men.since[i];
      }
    });
    this.staff.write(words, this.men.count, t, RATE, (unit, second) => this.ranks.stood(unit, second), (unit, visit) => this.bodies[unit].living.forEach((i) => visit(this.men.x[i], this.men.y[i])), this.fates, this.trunks);
  }
}

/** Where the nearest of these units is. */
const nearest = (from: Vec, units: UnitState[]): Vec | undefined => units.map(({ at }) => at).sort((p, q) => Math.hypot(p.x - from.x, p.y - from.y) - Math.hypot(q.x - from.x, q.y - from.y))[0];
/** Metres from the middle of a crowd that has broken to its edge. */
const crowdOf = (s: UnitState, since: number): number => Math.max(s.width, s.depth) / 2 + 6 + since * 1.6;
/** A man's own place in such a crowd: metres along its way and across it, and how far out he would be if it were round. */
const strewn = (i: number, spread: number): [along: number, across: number, out: number] => {
  const a = hash(i * 11 + 4) * 2 * Math.PI, r = spread * Math.sqrt(hash(i * 11 + 5));
  return [Math.cos(a) * r * STREAMS[0], Math.sin(a) * r * STREAMS[1], r];
};
/** Whether a man still has his shield, or whether an elephant has lost its driver, as the shaders read it. */
const hands = (dropped: boolean, { drives }: Manner): number => (drives ? (dropped ? 1 : 0) : dropped ? 0 : 3);
/** Whether everyone has come to rest. */
const atRest = (action: Uint8Array, men: number[]): boolean => men.every((i) => action[i] === Action.Stand || action[i] === Action.Crouch);

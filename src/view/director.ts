import { easyPitch, type Camera, type Pose } from "./camera.ts";
import type { Chronicle } from "./chronicle.ts";
import { film, flight, together, type Scene } from "./film.ts";
import { path } from "./flight.ts";
import { Lookout } from "./lookout.ts";
import { clamp, lerp, smooth, turn } from "./math.ts";
import { ease, Takes, type Take } from "./takes.ts";
import type { Tiding } from "./tidings.ts";

/** The slowest and the fastest that a battle runs while the camera flies, so that it is there in time. */
const SLOWEST = 0.8, HURRIED = 8;
/** Battle seconds to one of the film that may pass on a flight, where nothing worth a visit lies between two scenes. */
const LEAPT = 4.5;
/** Seconds of film between two lines of news, and for which one that belongs to the picture may still be read there. */
const NEXT = 3.4, READ = 3.2;
/** Battle seconds for which news without a scene of its own may still be told, if the camera sees it from no farther than that many metres. */
const FRESH = 6, NEARBY = 420;
/** Of 21 places in a unit how many must be in the picture for it to be there. */
const SHARE = 4;
/** Battle seconds within which the same men make one piece of news. */
const SAME = 10;
/** What news must weigh to be told, and how much of the way must be flown by then. */
const SPOKEN = 0.8, THERE = 0.8;

/** Shows the film of a battle: flies from scene to scene, tells how fast the battle runs, and says a line once its picture is there. */
export class Director {
  /** Whether a place on the ground is in the picture as it stands. The stage knows. */
  sees: (x: number, y: number) => boolean = () => true;
  readonly scenes: readonly Scene[];
  /** The leader who goes with a unit. */
  private readonly leaders = new Map<number, { man: number; mounted: boolean }>();
  private readonly rec: Chronicle;
  private readonly camera: Camera;
  private readonly look: Lookout;
  private readonly takes: Takes;
  private readonly news: readonly Tiding[];
  private readonly planned: ReadonlySet<Tiding>;
  /** The scene on show, or on the way to, and what the camera does there. */
  private at = -1;
  private take?: Take;
  private from: Pose;
  private flown = 0;
  private held = 0;
  private last = -1;
  private runs = 1;
  /** Seconds filmed, when the last line came up, and the lines that have been told. */
  private filmed = 0;
  private spoke = -Infinity;
  private readonly told = new Set<Tiding>();

  constructor(rec: Chronicle, camera: Camera, news: readonly Tiding[]) {
    this.rec = rec;
    this.camera = camera;
    this.look = new Lookout(rec);
    this.takes = new Takes(rec, this.look, camera);
    this.news = news.filter((n) => n.weight >= SPOKEN);
    const { men, people, units, kinds } = rec.roster;
    for (let man = units.reduce((n, u) => n + u.count, 0); man < people; man++) this.leaders.set(men[man * 4 + 1] & 65535, { man, mounted: kinds[men[man * 4 + 1] >>> 16].mounted });
    this.scenes = film(rec, this.look, this.news, this.leaders);
    this.planned = new Set(this.scenes.flatMap((s) => s.news));
    this.from = { ...camera.now };
  }

  /** What the camera is showing, in a few words. */
  get about(): string {
    return this.take?.why ?? "";
  }
  /** Battle seconds to one of the film. */
  get speed(): number {
    return this.runs;
  }

  /** Goes on from wherever the viewer has left the camera. */
  resume(): void {
    this.last = -1;
  }

  update(dt: number, second: number): void {
    // a paused battle holds the camera still with it
    if (second === this.last || !this.scenes.length) return;
    if (this.last < 0 || second < this.last - 1 || second > this.last + 40) this.begin(second);
    this.last = this.takes.last = second;
    this.filmed += dt;
    const next = this.scenes[this.at + 1], scene = this.scenes[this.at], now = this.camera.now;
    if (next && this.flown >= 1 && second >= Math.max(scene.to, next.from - flight(now, next.spot) * LEAPT) && this.filmed >= this.spoke + READ) this.go(this.at + 1);
    else if (this.flown >= 1 && this.held > 1.5 && this.take!.spent?.()) this.elsewhere(second);
    const goal = this.take!.pose(second, this.held, dt), way = path(this.from, goal), time = flight(this.from, goal);
    const there = this.flown >= 1;
    this.flown = Math.min(1, this.flown + dt / time);
    this.takes.near = this.flown > 0.5;
    if (there) this.held += dt;
    const k = smooth(0, 1, this.flown), p = way.at(k * way.length);
    now.x = lerp(this.from.x, goal.x, p.along);
    now.y = lerp(this.from.y, goal.y, p.along);
    now.distance = p.width;
    now.heading = this.from.heading + turn(this.from.heading, goal.heading) * k;
    // tilt belongs to the height it passes through, and only the two ends may bend it
    now.pitch = easyPitch(p.width) + (this.from.pitch - easyPitch(this.from.distance)) * (1 - k) + (goal.pitch - easyPitch(goal.distance)) * k;
    now.lift = lerp(this.from.lift, goal.lift, k) * (1 - smooth(20, 90, p.width));
    this.camera.want = { ...now };
    // on the way there the battle runs just so fast that the camera arrives in time
    const to = this.scenes[this.at], left = (1 - this.flown) * time, wants = there ? to.pace : clamp((to.from - second) / Math.max(left, 0.3), SLOWEST, HURRIED);
    this.runs = lerp(this.runs, wants, ease(dt, 4));
  }

  /** The general the camera stands beside, by name and by his number among the men. */
  get beside(): { name: string; man: number } | undefined {
    const n = this.scenes[this.at]?.news[0], he = n?.who && this.scenes[this.at].spot.distance < 40 ? this.leaders.get(n.unit) : undefined;
    return he && { name: n!.who!, man: he.man };
  }

  /** What is to be told now, if anything: each line once, and only over its own picture. */
  says(second: number): Tiding | undefined {
    if (this.filmed < this.spoke + NEXT || this.at < 0) return undefined;
    const tps = this.rec.roster.ticks_per_second, scene = this.scenes[this.at], after = (n: Tiding): number => second - n.tick / tps;
    const own = scene.news.find((n) => !this.told.has(n) && after(n) >= 0 && this.flown > THERE && (scene.spot.distance < 60 || n.matter === "end" || n.matter === "evening" || n.matter === "fall" || this.shows(n)));
    const n = own ?? (this.flown >= 1 && this.camera.now.distance < NEARBY && scene.to - second > READ * scene.pace && !scene.news.some((o) => !this.told.has(o))
      ? this.news.find((o) => !this.planned.has(o) && !this.told.has(o) && after(o) >= 0 && after(o) < FRESH && !this.news.some((p) => this.told.has(p) && together(p, o, SAME * tps)) && this.shows(o)) : undefined);
    if (!n) return undefined;
    this.told.add(n);
    this.spoke = this.filmed;
    return n;
  }
  /** Where a man stands, if his part of the record is open. */
  man(man: number): { x: number; y: number } | undefined {
    return this.look.sight(man, this.last);
  }
  /** Whether the men a piece of news is about, and those they fight, are in the picture. */
  shows({ unit, foe, matter }: Tiding): boolean {
    if (matter === "ring") return true;
    const { x, y, distance } = this.camera.now;
    return [unit, foe].every((i) => {
      const u = i === undefined || i < 0 ? undefined : this.look.unit(this.last, i);
      if (!u) return true;
      const c = Math.cos(u.facing), s = Math.sin(u.facing);
      return [-0.45, -0.3, -0.15, 0, 0.15, 0.3, 0.45].flatMap((k) => [-0.4, 0, 0.4].map((l) => [k * u.width, l * u.depth])).filter(([k, l]) => {
        const px = u.x + c * k + s * l, py = u.y - s * k + c * l;
        return Math.hypot(px - x, py - y) < 25 + 1.3 * distance && this.sees(px, py);
      }).length >= SHARE;
    });
  }

  private begin(second: number): void {
    const at = this.scenes.findIndex((s) => s.to > second + 2);
    this.told.clear();
    for (const n of this.news) if (n.tick / this.rec.roster.ticks_per_second < second - FRESH) this.told.add(n);
    this.spoke = -Infinity;
    this.last = this.takes.last = second;
    this.go(at < 0 ? this.scenes.length - 1 : at);
  }
  private go(at: number): void {
    this.from = { ...this.camera.now };
    (this.at = at), (this.flown = 0), (this.held = 0);
    this.takes.near = false;
    this.take = this.scenes[at].take(this.takes);
  }
  /** Where nobody is left to see, the camera goes over to the nearest fight. */
  private elsewhere(second: number): void {
    const { x, y } = this.camera.now, hot = this.look.scene(second + 3, 10, (cx, cy) => 1 / (1 + Math.hypot(cx - x, cy - y) / 300));
    this.from = { ...this.camera.now };
    (this.flown = 0), (this.held = 0);
    this.takes.near = false;
    this.take = hot ? this.takes.above("the fight", (t) => ({ ...this.look.heart(t, hot.x, hot.y, 60), across: 90 }), (t) => this.look.across(t, hot.x, hot.y)) : this.takes.wide(false);
  }
}

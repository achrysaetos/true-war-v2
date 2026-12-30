import { moment } from "../shared/moment.ts";
import type { Happening, Recording, Scenario, UnitState, Vec } from "../shared/types.ts";
import { easyPitch, FOV, type Camera } from "./camera.ts";
import { clamp, lerp, smooth, turn } from "./math.ts";
import { meeting } from "./meeting.ts";

/** A close look at something that happens, from a little before it until a little after. */
interface Shot { from: number; to: number; units: [number, number]; at: { x: number; y: number }; heading: number; distance: number }

/** How much each kind of news is worth going down to see. What is left out is never visited. */
const WORTH: Partial<Record<Happening["kind"], number>> = { rear: 5, flank: 4, break: 3.5, general: 4.5, contact: 1.5, charge: 1.5 };
/** Real seconds a look begins before its news and lasts after it, the way down from above included, and seconds as watched of the whole field between two looks. */
const BEFORE = 10, AFTER = 5, BETWEEN = 24;

/** Films a battle that is known from beginning to end: the whole field most of the time, and close by whenever something decides it. */
export class Film {
  private readonly scenario: Scenario;
  private readonly recording: Recording;
  private readonly shots: Shot[] = [];
  /** Real metres to a metre of the scenario, and real seconds to one as watched. */
  private readonly scale: number;
  private clock = 0;
  private was = 0;

  constructor(scenario: Scenario, recording: Recording) {
    this.scenario = scenario;
    this.scale = scenario.scale;
    this.recording = recording;
    const seen = new Set<string>(), first = recording.happenings.find((h) => h.kind === "contact")?.time ?? 0;
    const news = recording.happenings
      .map((h) => ({ h, worth: (WORTH[h.kind] ?? 0) * (h.time < first + 3 && h.kind === "contact" ? 3 : 1) * ([h.unit, h.foe].some((u) => this.scenario.units[u]?.kind === "skirmisher") ? 0.2 : 1) }))
      .filter((n) => n.worth > 0)
      .sort((a, b) => b.worth - a.worth || a.h.time - b.h.time);
    for (const { h, worth } of news) {
      // the same kind of news again is worth less than something new
      if (worth < 1 || (seen.has(h.kind) && worth < 2) || h.time < 3 || h.time > recording.outcome.time) continue;
      const from = h.time - BEFORE / this.scale, to = h.time + AFTER / this.scale;
      if (this.shots.some((s) => from < s.to + BETWEEN && to > s.from - BETWEEN)) continue;
      seen.add(h.kind);
      this.shots.push(this.frame(h, from, to));
    }
    this.shots.sort((a, b) => a.from - b.from);
  }

  /** Stands the camera beside the two bodies, so that they are seen from the side and the player's own army keeps to the bottom of the picture. */
  private frame(h: Happening, from: number, to: number): Shot {
    const [a, b] = this.pair(h, h.time), along = b ? Math.atan2(b.at.x - a.at.x, b.at.y - a.at.y) : Math.PI / 2 - a.facing;
    // across the line between them, whichever way is nearer to looking up the map
    const sides = [along + Math.PI / 2, along - Math.PI / 2].map((s) => turn(0, s)), side = Math.abs(sides[0]) < Math.abs(sides[1]) ? sides[0] : sides[1];
    return { from, to, units: [h.unit, h.foe], at: b ? middle(a, b) : h.at, heading: clamp(side, -1.2, 1.2), distance: h.kind === "contact" || h.kind === "charge" ? 90 : 230 };
  }
  private pair(h: { unit: number; foe: number }, time: number): [UnitState, UnitState | null] {
    const now = moment(this.recording, time);
    return [now[h.unit], h.foe >= 0 ? now[h.foe] : null];
  }

  /** Tells the camera where to go at a second of the battle. */
  guide(camera: Camera, time: number, dt: number, aspect: number): void {
    this.clock += dt;
    const jumped = Math.abs(time - this.was) > 2, { width, height } = this.scenario.ground, K = this.scale, shot = this.shots.find((s) => time >= s.from && time < s.to);
    this.was = time;
    camera.ease = jumped ? 0.5 : shot ? 1.1 : 1.5;
    if (shot) {
      const k = (time - shot.from) / (shot.to - shot.from), [a, b] = this.pair({ unit: shot.units[0], foe: shot.units[1] }, time);
      const { x, y } = b ? middle(a, b) : a.at, near = clamp(1 - Math.hypot(x - shot.at.x, y - shot.at.y) / 80), distance = shot.distance * lerp(1.1, 0.85, k);
      Object.assign(camera.want, { x: (lerp(shot.at.x, x, near) - width / 2) * K, y: (lerp(shot.at.y, y, near) - height / 2) * K, distance, heading: shot.heading + 0.12 * (k - 0.5), pitch: easyPitch(distance) + 0.04, lift: 1 });
      return;
    }
    // everybody who still counts, now and a few seconds from now
    let x0 = Infinity, x1 = -Infinity, y0 = Infinity, y1 = -Infinity;
    for (const t of [time, time + 5])
      moment(this.recording, t).forEach((u, i) => {
        if (u.doing === "gone" || u.doing === "rout" || this.scenario.units[i].kind === "skirmisher") return;
        const r = Math.max(u.width, u.depth) / 2;
        (x0 = Math.min(x0, u.at.x - r)), (x1 = Math.max(x1, u.at.x + r)), (y0 = Math.min(y0, u.at.y - r)), (y1 = Math.max(y1, u.at.y + r));
      });
    if (x0 > x1) [x0, x1, y0, y1] = [0, width, 0, height];
    const pitch = 0.92, tall = K * ((y1 - y0) * Math.sin(pitch) + 40), wide = K * (x1 - x0 + 40) / Math.min(aspect, 2.2);
    const distance = clamp((Math.max(tall, wide) * 1.04) / 2 / Math.tan(FOV / 2) * Math.min(1, Math.max(aspect, 0.4)), 260 * K, 2400 * K);
    Object.assign(camera.want, { x: ((x0 + x1) / 2 - width / 2) * K, y: ((y0 + y1) / 2 - height / 2) * K - distance * 0.02, distance, heading: 0.16 * Math.sin(this.clock * 0.05), pitch: lerp(pitch, 1.05, smooth(700 * K, 1500 * K, distance)), lift: 0 });
  }
}

/** The middle of where two bodies touch, or of the gap between them. */
function middle(a: UnitState, b: UnitState): Vec {
  const [p, q] = meeting(a, b);
  return { x: (p.x + q.x) / 2, y: (p.y + q.y) / 2 };
}

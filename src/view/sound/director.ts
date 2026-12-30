import type { Kind, Recording, Scenario, Side, UnitState, Vec } from "../../shared/types.ts";
import { type Cue, CUES, type Scene, type Voice, endCues, heardOnce, pencilTick, setDown, startCues } from "./cues.ts";
import type { LoopName, SoundName } from "./synth/bank.ts";
import { clamp } from "./synth/dsp.ts";

export interface Ear {
  /** Ground point the middle of the picture looks at. */
  x: number;
  y: number;
  /** Camera height above ground, m. */
  height: number;
  /** The picture's right-hand direction on the ground, radians. */
  right: number;
}
export interface Heard {
  recording: Recording;
  time: number;
  mode: "plan" | "watch";
  ear: Ear;
}

export const LANES = [-0.9, -0.45, 0, 0.45, 0.9] as const;
/** How loud each bed may grow. */
const BEDS = { clashNear: 0.3, clashFar: 0.22, roarMine: 0.34, roarTheirs: 0.4, alarm: 0.28, march: 0.22, rout: 0.16, hoovesNear: 0.32, hoovesFar: 0.3, murmur: 0.08 } as const satisfies Partial<Record<LoopName, number>>;
export type BedName = keyof typeof BEDS;
export const BED_NAMES = Object.keys(BEDS) as BedName[];
/** Loops with one place. They sound on when the battle is still. */
export const LAND = ["wind", "river", "pencil"] as const satisfies readonly LoopName[];

export interface Lane {
  gain: number;
  cutoff: number;
}
export interface Shot {
  sound: SoundName;
  /** Any whole number; the player wraps it to the variants it has. */
  variant: number;
  /** Seconds from now. */
  delay: number;
  gain: number;
  pan: number;
  cutoff: number;
  /** Share sent to the open air behind the sound. */
  wet: number;
  rate: number;
  /** A shot ends the one before it in the same slot. */
  slot?: string;
}
export interface Score {
  beds: Record<BedName, Lane[]>;
  land: Record<(typeof LAND)[number], { gain: number; pan: number }>;
  shots: Shot[];
  /** Silence whatever is sounding or waiting. */
  cut: boolean;
  /** How far the beds step back for a cry or a horn. 1 is not at all. */
  duck: number;
}

/** Seconds a voice keeps its slot, and how many slots there are. Each side has its own horn. */
const SLOTS: Record<Exclude<Voice, "small">, { hold: number; many: number }> = { horn: { hold: 2.8, many: 1 }, cry: { hold: 2.4, many: 3 }, crash: { hold: 0.7, many: 3 } };
const MOST_SHOTS = 16;
/** Seconds the picture may leap ahead before it counts as a jump, and may stand before it counts as paused. */
const LEAP = 1;
const PAUSE = 0.15;
/** Seconds a drag must rest before the plan answers. */
const REST = 0.25;

const smooth = (x: number, from: number, to: number) => {
  const p = clamp((x - from) / (to - from), 0, 1);
  return p * p * (3 - 2 * p);
};
/** 0 to 1, the same for the same unit and moment on every viewing. */
const chance = (a: number, b: number, salt: number) => {
  let h = Math.imul(a ^ 0x9e3779b9, 0x85ebca6b) ^ Math.imul(b | 0, 0xc2b2ae35) ^ Math.imul(salt, 0x27d4eb2f);
  h = Math.imul(h ^ (h >>> 15), 0x2c1b3c6d);
  h = Math.imul(h ^ (h >>> 12), 0x297a2d39);
  return ((h ^ (h >>> 15)) >>> 0) / 4294967296;
};
const ridden = (kind: Kind) => kind === "cavalry" || kind === "lightCavalry";
/** Air takes the treble first. */
const airCutoff = (metres: number) => Math.max(600, 17000 / (1 + (metres / 500) ** 1.15));

/** How a unit's fight goes, 0 to 1. Hits from the side and behind weigh more than nerve. */
function fortune(u: UnitState, foe: UnitState | undefined) {
  const nerve = 0.5 + 0.9 * (u.morale - (foe?.morale ?? u.morale)) + 0.2 * (u.morale - 0.5);
  return clamp((nerve + turnedBy(foe) * 0.25) * (1 - turnedBy(u) * 0.6), 0.05, 1);
}
/** How far a unit is hit where it cannot answer. */
const turnedBy = (u: UnitState | undefined) => (u?.hit === "rear" ? 1 : u?.hit === "flank" ? 0.6 : 0);
const running = (u: UnitState) => u.doing === "rout";

/** One place on the field as heard from the picture. */
function hearing(ear: Ear) {
  const up = Math.max(1.7, ear.height / 2), rx = Math.cos(ear.right), ry = Math.sin(ear.right);
  /** Metres at which a sound has halved. It grows as the camera climbs, as the ear adapts to a wide view. */
  const reference = clamp(ear.height * 0.5, 8, 600);
  return {
    reference,
    near: 1 - smooth(ear.height, 50, 170),
    from(p: Vec) {
      const x = p.x - ear.x, y = p.y - ear.y, d = Math.hypot(x, y, up);
      return { d, gain: reference / (reference + d), pan: clamp((x * rx + y * ry) / (d + reference * 0.25), -0.9, 0.9) };
    },
  };
}
type Hearing = ReturnType<typeof hearing>;

/**
 * Decides what is heard at one moment from one place. It makes no sound and knows nothing of Web Audio.
 * A happening is heard in the picture that passes its time, however far off it is: this is a game to be read by ear.
 */
export class Director {
  private readonly scenario: Scenario;
  private mode: Heard["mode"] | null = null;
  private seen: Recording | null = null;
  private happenings: ReturnType<typeof heardOnce> | null = null;
  /** The plan as it was before the drag that is still going on. */
  private before: Recording | null = null;
  private time = 0;
  private rate = 1;
  /** Real seconds, in all and since the picture last moved or the plan last changed. */
  private clock = 0;
  /** Seconds listened to while the battle moved. Feet and blows keep time by it, so they never slow down with the picture. */
  private heard = 0;
  private still = 0;
  private duckUntil = 0;
  private slots = new Map<string, { until: number; rank: number }>();

  constructor(scenario: Scenario) {
    this.scenario = scenario;
  }

  update({ recording, time, mode, ear }: Heard, elapsed: number): Score {
    this.clock += elapsed;
    const near = hearing(ear);
    const score: Score = { beds: {} as Score["beds"], land: this.land(near, ear), shots: [], cut: false, duck: 1 };
    for (const bed of BED_NAMES) score.beds[bed] = LANES.map(() => ({ gain: 0, cutoff: 2000 }));
    if (mode !== this.mode) {
      score.cut = this.mode !== null;
      this.before = null;
      this.still = REST;
    }
    if (mode === "plan") this.plan(recording, elapsed, near, score);
    else this.watch(recording, time, elapsed, near, score);
    if (score.cut) {
      this.slots.clear();
      this.duckUntil = 0;
    }
    this.mode = mode;
    this.seen = recording;
    if (this.clock < this.duckUntil) score.duck = 0.55;
    return score;
  }

  private plan(recording: Recording, elapsed: number, near: Hearing, score: Score) {
    if (this.seen && recording !== this.seen) {
      this.before ??= this.seen;
      this.still = 0;
    } else this.still += elapsed;
    if (!this.before) return;
    if (this.still < REST) {
      score.land.pencil.gain = 0.12;
      return;
    }
    const old = this.before.frames[0], states = recording.frames[0];
    const moved = states.map((s, i) => Math.hypot(s.at.x - old[i].at.x, s.at.y - old[i].at.y) + 25 * Math.abs(Math.sin((s.facing - old[i].facing) / 2)) + Math.abs(s.width - old[i].width));
    const most = Math.max(...moved), unit = moved.indexOf(most);
    this.before = null;
    this.sound([most > 0.01 ? setDown({ units: this.scenario.units, states }, unit) : pencilTick({ x: this.scenario.ground.width / 2, y: this.scenario.ground.height / 2 })], near, 0, score);
  }

  private watch(recording: Recording, time: number, elapsed: number, near: Hearing, score: Score) {
    const fresh = this.mode !== "watch" || recording !== this.seen;
    if (fresh) {
      this.happenings = heardOnce(recording);
      this.rate = 1;
      this.still = 0;
      if (time <= LEAP) this.time = 0;
    }
    const step = time - this.time, end = (recording.frames.length - 1) * recording.step;
    const jumped = step < 0 || step > LEAP + this.rate * elapsed;
    const last = this.time;
    this.time = time;
    this.still = step === 0 ? this.still + elapsed : 0;
    if (jumped) {
      score.cut = true;
      return;
    }
    if (step === 0) {
      const paused = this.still >= PAUSE;
      // The cheering at the end rings out over a battle that no longer moves.
      if (paused && this.still - elapsed < PAUSE && time < end) score.cut = true;
      if (!paused) this.surf(recording, near, score);
      return;
    }
    if (elapsed > 0) this.rate = clamp(step / elapsed, 0.1, 16);
    const before = this.heard;
    this.heard += Math.min(elapsed, LEAP);
    this.surf(recording, near, score);

    const { units } = this.scenario;
    const scene = (at: number): Scene => ({ units, states: recording.frames[clamp(Math.round(at / recording.step), 0, recording.frames.length - 1)] });
    const cues: Cue[] = last === 0 ? startCues(scene(0)) : [];
    for (const h of this.happenings!) if ((h.time > last || (last === 0 && h.time === 0)) && h.time <= time) cues.push(...CUES[h.kind](h, scene(h.time)));
    const { winner, time: decided } = recording.outcome, over = Math.min(decided, end);
    if (last < over && time >= over) cues.push(...endCues(scene(over), winner));
    this.sound(cues, near, time, score);
    this.volleys(scene(time), before, near, score);
    if (this.rate < 2.5) this.feet(scene(time), before, near, score);
    if (near.near > 0.01) this.blows(scene(time), before, near, score);
  }

  /** The unbroken sound of everything at once. */
  private surf(recording: Recording, near: Hearing, score: Score) {
    const f = clamp(this.time / recording.step, 0, recording.frames.length - 1), i = Math.min(Math.floor(f), Math.max(0, recording.frames.length - 2));
    const states = recording.frames[i], next = recording.frames[Math.min(i + 1, recording.frames.length - 1)];
    const { units } = this.scenario;
    const power = {} as Record<BedName, { energy: number; metres: number }[]>;
    for (const bed of BED_NAMES) power[bed] = LANES.map(() => ({ energy: 0, metres: 0 }));
    const roars: [number, number] = [0, 0];
    let fighting = 0;

    states.forEach((s, u) => {
      if (s.doing === "gone") return;
      const { side, kind } = units[u], horse = ridden(kind), mine = side === 0;
      const speed = Math.hypot(next[u].at.x - s.at.x, next[u].at.y - s.at.y) / recording.step;
      const fight = s.doing === "fight", well = fortune(s, states[s.foe]);
      const trouble = running(s) ? 0.6 : clamp(smooth(s.morale, 0.6, 0.1) + 0.7 * turnedBy(s), 0, 1.3);
      if (fight) {
        fighting += s.men;
        roars[side] += s.men * well;
      }
      // A wide front is heard along its whole length.
      for (const along of [-1 / 3, 0, 1 / 3]) {
        const men = s.men / 3, place = near.from({ x: s.at.x - Math.sin(s.facing) * s.width * along, y: s.at.y + Math.cos(s.facing) * s.width * along });
        const lanes = (1 + place.pan / 0.9) * 2, lane = clamp(Math.floor(lanes), 0, 3), part = clamp(lanes - lane, 0, 1), close = 1 / (1 + (place.d / 80) ** 2);
        const add = (bed: BedName, energy: number) => {
          for (const [k, share] of [[lane, 1 - part], [lane + 1, part]]) {
            const e = energy * share * place.gain * place.gain;
            power[bed][k].energy += e;
            power[bed][k].metres += e * place.d;
          }
        };
        if (fight) {
          add("clashNear", men * close);
          add("clashFar", men * (1 - close));
          add(mine ? "roarMine" : "roarTheirs", men * 2.2 * well * well);
        } else if (s.doing === "charge") add(mine ? "roarMine" : "roarTheirs", men * 0.5);
        if (fight || running(s) || trouble > 0.2) add("alarm", men * trouble * (mine ? 1.2 : 0.08));
        if (horse) {
          const pace = Math.min(1.3, speed / 9), e = men * 4 * pace * pace;
          add("hoovesNear", e * close);
          add("hoovesFar", e * (1 - close));
        } else {
          const pace = Math.min(1.6, speed / 4);
          add(running(s) ? "rout" : "march", men * 1.5 * pace * pace);
        }
        if (!fight && !running(s)) add("murmur", men * (0.5 + 0.5 * trouble));
      }
    });

    const usual = 5 + 0.8 * near.reference, balance = roars[0] / (roars[0] + roars[1] || 1), hush = 1 - 0.7 * smooth(fighting, 0, 400);
    // Loudness is felt as a ratio, so the side that has the better of it is lifted and the other pressed down.
    const lift: Partial<Record<BedName, number>> = { roarMine: 0.35 + 1.1 * balance, roarTheirs: 1.45 - 1.1 * balance, murmur: hush * hush, march: hush };
    for (const bed of BED_NAMES) score.beds[bed] = power[bed].map(({ energy, metres }) => {
      const x = Math.sqrt(energy / usual), gain = BEDS[bed] * (lift[bed] ?? 1) * (x / (1 + 0.8 * x));
      return { gain: gain < 0.002 ? 0 : gain, cutoff: airCutoff(energy > 0 ? metres / energy : 500) };
    });
  }

  private land(near: Hearing, ear: Ear): Score["land"] {
    let bank = Infinity, pan = 0;
    for (const { kind, outline } of this.scenario.ground.areas) {
      if (kind !== "river" && kind !== "ford") continue;
      outline.forEach((b, i) => {
        const a = outline.at(i - 1)!, vx = b.x - a.x, vy = b.y - a.y;
        const p = clamp(((ear.x - a.x) * vx + (ear.y - a.y) * vy) / (vx * vx + vy * vy || 1), 0, 1);
        const place = near.from({ x: a.x + p * vx, y: a.y + p * vy });
        if (place.d < bank) [bank, pan] = [place.d, place.pan];
      });
    }
    return { wind: { gain: 0.05 + 0.05 * smooth(near.reference, 15, 300), pan: 0 }, river: { gain: bank === Infinity ? 0 : (0.2 * 70) / (70 + bank), pan }, pencil: { gain: 0, pan: 0 } };
  }

  /** Shooting goes on after the first volley, for as long as a unit is seen to shoot. */
  private volleys(scene: Scene, last: number, near: Hearing, score: Score) {
    scene.states.forEach((s, unit) => {
      const turn = (t: number) => Math.floor(t / 2.4 + chance(unit, 0, 1));
      if (s.doing !== "shoot" || turn(this.heard) === turn(last)) return;
      this.sound(CUES.volley({ kind: "volley", time: this.time, unit, foe: s.foe, at: s.at }, scene).map((c) => ({ ...c, loud: c.loud * 0.7 })), near, this.time, score);
    });
  }

  /** Foot near at hand is heard step by step, about two a second at a march and three in a charge. All keep one beat, or it blurs into surf. */
  private feet({ units, states }: Scene, last: number, near: Hearing, score: Score) {
    states.forEach((s, unit) => {
      if (ridden(units[unit].kind) || (s.doing !== "march" && s.doing !== "charge")) return;
      const place = near.from(s.at), beats = s.doing === "charge" ? 2.9 : 2;
      const step = (t: number) => Math.floor(t * beats + 0.12 * chance(unit, 0, 2));
      if (place.d > 220 || step(this.heard) === step(last)) return;
      this.sound([{ sound: units[unit].kind === "heavy" ? "tramp.tight" : "tramp.loose", voice: "small", side: units[unit].side, at: s.at, loud: 0.38 * smooth(place.d, 220, 30), rank: 0 }], near, step(this.heard), score);
    });
  }

  /** Close to a fight, single blows are heard along the front. */
  private blows({ units, states }: Scene, last: number, near: Hearing, score: Score) {
    const SLOT = 0.09;
    const cues: Cue[] = [];
    for (let slot = Math.max(Math.floor(last / SLOT) + 1, Math.floor(this.heard / SLOT) - 3); slot * SLOT <= this.heard; slot++) states.forEach((s, unit) => {
      if (s.doing !== "fight" || chance(unit, slot, 3) > 0.3) return;
      const along = (chance(unit, slot, 4) - 0.5) * s.width, ahead = s.depth / 2, c = Math.cos(s.facing), n = Math.sin(s.facing);
      const at = { x: s.at.x + c * ahead - n * along, y: s.at.y + n * ahead + c * along };
      if (near.from(at).d > 90) return;
      const roll = chance(unit, slot, 5), horse = ridden(units[unit].kind);
      const [sound, loud]: [SoundName, number] = roll < 0.34 ? ["shieldWood", 0.6] : roll < 0.44 ? ["shieldBoss", 0.55] : roll < 0.6 ? ["blades", 0.42] : roll < 0.66 ? ["helmet", 0.4]
        : roll < 0.7 ? ["mail", 0.4] : roll < 0.76 ? ["flesh", 0.5] : roll < 0.84 ? [horse ? "hoof" : "hurt", 0.4] : ["grunt", 0.42];
      cues.push({ sound, voice: "small", side: units[unit].side, at, loud: 0.65 * loud * near.near, rank: 0, rate: 0.92 + 0.16 * chance(unit, slot, 6), delay: SLOT * chance(unit, slot, 7) });
    });
    this.sound(cues, near, Math.floor(this.heard / SLOT), score);
  }

  /** Turns cues into shots, the weightiest first, as far as there is room. `moment` chooses the variant. */
  private sound(cues: Cue[], near: Hearing, moment: number, score: Score) {
    cues.sort((a, b) => b.rank - a.rank || b.loud - a.loud).forEach((c, n) => {
      const place = near.from(c.at), carries = c.voice !== "small", gain = c.loud * place.gain ** (carries ? 0.25 : 0.5), delay = c.delay ?? 0;
      if (gain < 0.01 || score.shots.length >= MOST_SHOTS) return;
      const slot = c.voice === "small" ? undefined : this.claim(c.voice, c.side, c.rank, delay);
      if (slot === null) return;
      if (c.voice === "horn" || c.voice === "cry") this.duckUntil = Math.max(this.duckUntil, this.clock + delay + 2 * Math.min(1, c.loud));
      score.shots.push({
        sound: c.sound, variant: Math.floor(chance(Math.round(moment * 10), Math.round(c.at.x + 7 * c.at.y), n) * 997), delay, gain, pan: place.pan,
        cutoff: airCutoff(carries ? place.d * 0.4 : place.d), wet: 0.03 + 0.4 * (1 - 1 / (1 + place.d / 300)), rate: c.rate ?? 1, slot,
      });
    });
  }

  /** A free slot, or that of something less weighty, or null. */
  private claim(voice: keyof typeof SLOTS, side: Side, rank: number, delay: number): string | null {
    const { hold, many } = SLOTS[voice], names = Array.from({ length: many }, (_, i) => `${voice}${voice === "horn" ? side : i}`);
    const weight = (name: string) => {
      const held = this.slots.get(name);
      return held && held.until > this.clock ? held.rank : -1;
    };
    const name = names.reduce((a, b) => (weight(b) < weight(a) ? b : a));
    if (weight(name) >= rank) return null;
    this.slots.set(name, { until: this.clock + delay + hold, rank });
    return name;
  }
}

import type { Call, HornName } from "./brass.ts";
import { ensemble } from "./brass.ts";
import { type Rng, RATE, between, fadeEnds, filter, gauss, mix, peak, pick, rms, rng, scaleTo, seconds, soften } from "./dsp.ts";
import * as beasts from "./beasts.ts";
import * as drums from "./drums.ts";
import * as engines from "./engines.ts";
import * as hit from "./impacts.ts";
import * as land from "./land.ts";
import * as v from "./voice.ts";

export type LoopName =
  | "clashNear" | "clashFar" | "roarMine" | "roarTheirs" | "alarm" | "march" | "closing" | "rout" | "hoovesNear" | "hoovesFar" | "murmur"
  | "arrows" | "drums" | "treads" | "wheels" | "wind" | "river" | "waves" | "leaves" | "rain" | "cicadas" | "pencil";
export type ShotName =
  | "blades" | "shieldWood" | "shieldBoss" | "helmet" | "mail" | "flesh" | "javelinShield" | "passJavelin" | "passSling" | "passArrow" | "arrowShield" | "body" | "hoof" | "footGeared" | "footLight"
  | "grunt" | "shout" | "hurt" | "pant" | "wail" | "mutter" | "whinny" | "snort"
  | "tramp.tight" | "tramp.loose" | "crash.foot" | "crash.horse" | "strike.foot" | "strike.horse" | "giveWay" | "gallop" | `volley.${"javelin" | "sling" | "arrow"}` | `patter.${"javelin" | "sling" | "arrow"}`
  | "drum" | "bells" | "tread" | "trumpeting" | "rumble" | "settle.elephant" | "engineShot" | "winding"
  | "settle.foot" | "settle.horse" | "grounded" | "dismay" | "pencilTick"
  | `voice.${v.CryStyle}` | `cry.${v.CryStyle}` | `joy.${v.CryStyle}` | `cheer.${v.CryStyle}` | `horn.${HornName | "drums"}.${Call}`;
export type SoundName = LoopName | ShotName | "openAir";

/** Whose voices each army roars with. */
export type Armies = readonly [readonly v.CryStyle[], readonly v.CryStyle[]];
export interface Wanted { names: SoundName[]; armies: Armies }

interface Recipe {
  /** The sounds it is made of, which are made first. */
  of: SoundName[];
  variants: number;
  loop: boolean;
  /** Peak for single sounds, average loudness for loops. */
  level: number;
  make: (r: Rng, ...parts: Float32Array[][]) => Float32Array;
}
const shot = (variants: number, level: number, make: Recipe["make"], of: SoundName[] = []): Recipe => ({ of, variants, loop: false, level, make });
const loop = (level: number, make: Recipe["make"], of: SoundName[] = []): Recipe => ({ of, variants: 1, loop: true, level, make });

type Source = readonly [bufs: readonly Float32Array[], weight: number];
interface Spread { uneven?: number; swell?: number; low?: number; high?: number }

function choose(r: Rng, sources: readonly Source[]) {
  let w = r() * sources.reduce((s, [, weight]) => s + weight, 0);
  for (const [bufs, weight] of sources) if ((w -= weight) <= 0) return pick(r, bufs);
  return pick(r, sources[0][0]);
}

/** Scatters many single sounds around a closed loop. A few are loud and most are not, as in a real crowd. */
function scatter(r: Rng, dur: number, perSecond: number, sources: readonly Source[], { uneven = 0.6, swell = 0.3, low = 0.9, high = 1.1 }: Spread = {}) {
  const out = seconds(dur);
  const waves = [1, 2, 3, 5].map((k) => [k, r() * 6.28, between(r, 0.4, 1) / k] as const);
  for (let i = Math.round(dur * perSecond); i > 0; i--) {
    const t = r() * dur;
    const wave = waves.reduce((s, [k, p, a]) => s + a * Math.sin((2 * Math.PI * k * t) / dur + p), 0);
    mix(out, choose(r, sources), t, Math.exp(gauss(r) * uneven + swell * wave), between(r, low, high), true);
  }
  return out;
}

/** Filters a loop while keeping it seamless, by running the filter through the end before the start. */
function filterLoop(buf: Float32Array, kind: "low" | "high", freq: number) {
  const k = Math.round(0.6 * RATE), long = new Float32Array(buf.length + k);
  long.set(buf.subarray(buf.length - k));
  long.set(buf, k);
  return filter(long, kind, freq).slice(k);
}

/** Many sounds around one moment. `late` is how far the tail straggles, in seconds. */
function burst(r: Rng, dur: number, n: number, late: number, sources: readonly Source[], low = 0.9, high = 1.12) {
  const out = seconds(dur);
  for (let i = 0; i < n; i++) mix(out, choose(r, sources), Math.abs(gauss(r)) * late, between(r, 0.25, 1), between(r, low, high));
  return out;
}

/** Few enough voices that each is still a man's: a hundred at once are heard as one rush of air. */
const CROWD: Record<v.CryStyle, { men: number; ragged: number; length: number }> = {
  roman: { men: 35, ragged: 0.18, length: 2 },
  gaul: { men: 35, ragged: 1.1, length: 5 },
  libyan: { men: 35, ragged: 0.16, length: 2.2 },
  iberian: { men: 35, ragged: 0.6, length: 3.2 },
  numidian: { men: 45, ragged: 0.6, length: 3 },
  greek: { men: 35, ragged: 0.05, length: 5.3 },
  macedonian: { men: 40, ragged: 0.2, length: 2.5 },
  persian: { men: 25, ragged: 0.5, length: 3.8 },
  parthian: { men: 40, ragged: 0.7, length: 3.4 },
  german: { men: 35, ragged: 0.32, length: 7 },
};
const HORN_PLAYERS: Record<HornName, number> = { carnyx: 3, cornu: 2, tuba: 2, clayHorn: 2, longTrumpet: 2 };
const CALL_NAMES: readonly Call[] = ["advance", "charge", "halt", "withdraw", "rally"];

/** Three beats and a breath, twice a second. A few horses gallop; the same hooves by the dozen sound like a helicopter. */
function gallop(r: Rng, hooves: readonly Float32Array[], dur: number, horses: number) {
  const out = seconds(dur);
  for (let h = 0; h < horses; h++) {
    const strides = Math.round(dur * between(r, 1.88, 2.12)), off = r(), g = between(r, 0.25, 1), rate = between(r, 0.85, 1.15);
    for (let s = 0; s < strides; s++) {
      const late = gauss(r) * 0.02;
      for (const [beat, weight] of [[0, 0.6], [0.17, 1], [0.34, 0.8]]) {
        const t = ((s + off + beat) * dur) / strides + late + gauss(r) * 0.006;
        mix(out, pick(r, hooves), Math.max(0, t), g * weight * Math.exp(gauss(r) * 0.3), rate * between(r, 0.93, 1.07), true);
      }
    }
  }
  return out;
}

/** One army's whole throat. Several lanes play it at once, so it is kept thin: too many voices blur into an engine. Both are made alike; `low` and `high` set how deep it sounds. */
const roar = (styles: readonly v.CryStyle[], low: number, high: number, tone: (b: Float32Array) => Float32Array) =>
  loop(0.13, (r, shouts, grunts, ...voices) => tone(scatter(r, 9, 22, [[shouts, 45], [grunts, 8], ...voices.map((b): Source => [b, 47 / voices.length])], { uneven: 0.7, swell: 0.45, low, high })), ["shout", "grunt", ...styles.map((s) => `voice.${s}` as const)]);

/** Weight driven into weight: a low body under the splinter of wood, with the men who made it heard inside. */
function crash(r: Rng, body: number, parts: Float32Array[]) {
  const out = seconds(1.7);
  for (const [k, part] of parts.entries()) mix(out, scaleTo(part, peak, k ? 0.8 : 1), 0);
  for (let i = 0; i < 9; i++) mix(out, hit.thud(r, 0.5, [[between(r, 55, 85), 1.1, 0.07, 1], [between(r, 130, 210), 1.2, 0.04, 0.7]], 0.004), Math.abs(gauss(r)) * 0.09, body * between(r, 0.4, 1));
  return soften(scaleTo(fadeEnds(out, 0, 0.4), peak, 1.6), 1);
}

/** A charge striking home. One blow lands before the rest, so that it is told from a crash, and what it threw down falls after it. */
function strike(r: Rng, weight: number, first: Float32Array[], fallen: Float32Array[], voices: Float32Array[]) {
  const out = seconds(2.6);
  mix(out, scaleTo(hit.thud(r, 0.9, [[62, 1, 0.09, 1], [120, 1.1, 0.06, 0.9], [240, 1.1, 0.03, 0.6]], 0.015), peak, weight), 0);
  for (const [part, gain] of [[filter(burst(r, 1, 70, 0.13, [[first, 1]], 0.7, 1), "low", 3500), 0.9], [burst(r, 1.8, 26, 0.45, [[fallen, 1]], 0.75, 1), 0.5]] as const) mix(out, scaleTo(part, peak, gain), 0.004);
  mix(out, scaleTo(burst(r, 2.2, 22, 0.35, [[voices, 1]], 0.85, 1.1), peak, 1), 0.06);
  return soften(scaleTo(fadeEnds(out, 0, 0.7), peak, 2.4), 1);
}

function recipesFor(armies: Armies): Record<string, Recipe> {
  const all: Record<string, Recipe> = {
    openAir: shot(2, 0.05, land.openAir),
    wind: loop(0.12, land.wind),
    river: loop(0.12, land.river),
    waves: loop(0.1, land.waves),
    leaves: loop(0.12, land.leaves),
    rain: loop(0.12, land.rain),
    cicadas: loop(0.1, land.cicadas),
    pencil: loop(0.1, hit.pencil),
    pencilTick: shot(3, 0.5, hit.pencilTick),

    blades: shot(10, 0.8, hit.blades),
    shieldWood: shot(12, 0.9, (r) => hit.shieldWood(r, between(r, 0.92, 1.1))),
    shieldBoss: shot(8, 0.9, hit.shieldBoss),
    helmet: shot(5, 0.8, hit.helmet),
    mail: shot(5, 0.7, hit.mail),
    flesh: shot(6, 0.8, hit.flesh),
    javelinShield: shot(6, 0.9, hit.javelinShield),
    passJavelin: shot(5, 0.5, (r) => hit.pass(r, "javelin")),
    passSling: shot(5, 0.5, (r) => hit.pass(r, "sling")),
    passArrow: shot(5, 0.5, (r) => hit.pass(r, "arrow")),
    arrowShield: shot(8, 0.7, hit.arrowShield),
    bells: shot(6, 0.5, drums.bells),
    drum: shot(6, 0.9, drums.drum, ["bells"]),
    tread: shot(6, 0.9, beasts.tread),
    trumpeting: shot(6, 0.9, beasts.trumpet),
    rumble: shot(3, 0.8, beasts.rumble),
    engineShot: shot(5, 0.9, engines.engineShot),
    winding: shot(2, 0.5, engines.winding),
    body: shot(5, 0.8, (r) => hit.bodyFall(r, true)),
    hoof: shot(10, 0.8, hit.hoof),
    footGeared: shot(10, 0.6, (r) => hit.footfall(r, true)),
    footLight: shot(8, 0.5, (r) => hit.footfall(r, false)),

    grunt: shot(14, 0.7, v.grunt),
    shout: shot(16, 0.8, v.shout),
    hurt: shot(12, 0.8, v.hurt),
    pant: shot(5, 0.4, v.pant),
    wail: shot(12, 0.8, v.wail),
    mutter: shot(8, 0.5, v.mutter),
    whinny: shot(3, 0.7, v.whinny),
    snort: shot(4, 0.6, v.snort),

    clashNear: loop(0.13, (r, blades, wood, boss, helmet, mail, grunt, shout) => scatter(r, 9, 30, [[blades, 26], [wood, 42], [boss, 14], [helmet, 4], [mail, 5], [grunt, 14], [shout, 3]], { uneven: 0.8, swell: 0.25 }), ["blades", "shieldWood", "shieldBoss", "helmet", "mail", "grunt", "shout"]),
    clashFar: loop(0.1, (r, blades, wood, boss, helmet, flesh) => filterLoop(filterLoop(scatter(r, 9, 40, [[blades, 26], [wood, 44], [boss, 20], [helmet, 6], [flesh, 6]], { uneven: 1, swell: 0.4 }), "high", 260), "low", 6500), ["blades", "shieldWood", "shieldBoss", "helmet", "flesh"]),
    roarMine: roar(armies[0], 1, 1.25, (b) => filterLoop(b, "high", 350)),
    roarTheirs: roar(armies[1], 0.74, 0.94, (b) => filterLoop(b, "low", 1800)),
    alarm: loop(0.13, (r, hurt, shout, wail, pant) => scatter(r, 9, 30, [[hurt, 45], [shout, 25], [wail, 25], [pant, 10]], { uneven: 0.7, swell: 0.35, low: 0.98, high: 1.28 }), ["hurt", "shout", "wail", "pant"]),
    // Without a shared beat many feet wash together like the sea. Two steps a second.
    march: loop(0.1, (r, geared, light) => {
      const out = seconds(6);
      for (let step = 0; step < 12; step++) for (let man = 0; man < 26; man++) mix(out, choose(r, [[geared, 80], [light, 20]]), 0.2 + step / 2 + gauss(r) * 0.06, between(r, 0.3, 1), between(r, 0.8, 1.05), true);
      return filterLoop(filterLoop(out, "high", 110), "low", 1800);
    }, ["footGeared", "footLight"]),
    // A line that nears the enemy: the same step, harder, and the shields struck on every second one.
    closing: loop(0.12, (r, geared, wood) => {
      const out = seconds(4);
      for (let step = 0; step < 8; step++) {
        for (let man = 0; man < 30; man++) mix(out, pick(r, geared), 0.2 + step / 2 + gauss(r) * 0.035, between(r, 0.4, 1), between(r, 0.7, 0.95), true);
        if (step % 2) for (let man = 0; man < 26; man++) mix(out, pick(r, wood), 0.22 + step / 2 + gauss(r) * 0.05, between(r, 0.1, 0.35), between(r, 0.5, 0.7), true);
      }
      return filterLoop(filterLoop(out, "high", 60), "low", 2000);
    }, ["footGeared", "shieldWood"]),
    rout: loop(0.12, (r, light, geared, pant, hurt, body) => {
      const out = scatter(r, 9, 170, [[light, 70], [geared, 30]], { uneven: 0.4, low: 1, high: 1.25 });
      mix(out, scatter(r, 9, 16, [[pant, 60], [hurt, 12], [body, 4]], { uneven: 0.7 }), 0, 0.8, 1, true);
      return out;
    }, ["footLight", "footGeared", "pant", "hurt", "body"]),
    hoovesNear: loop(0.09, (r, hoof) => gallop(r, hoof, 7, 2), ["hoof"]),
    hoovesFar: loop(0.09, (r, hoof) => filterLoop(gallop(r, hoof, 9, 3), "high", 90), ["hoof"]),
    murmur: loop(0.1, (r, mutter, mail, snort) => scatter(r, 8, 15, [[mutter, 86], [mail, 4], [snort, 1]], { low: 0.85 }), ["mutter", "mail", "snort"]),

    // Dense enough to hiss like hail. Fewer and harder, it sounds like gunfire.
    arrows: loop(0.12, (r, stuck, pass) => filterLoop(filterLoop(scatter(r, 9, 230, [[stuck, 45], [pass, 80]], { uneven: 0.35, swell: 0.4, low: 0.75, high: 1.4 }), "high", 260), "low", 7000), ["arrowShield", "passArrow"]),
    drums: loop(0.12, (r, drum, shaken) => {
      const out = drums.field(r, drum, 12, 3);
      mix(out, scatter(r, 12, 26, [[shaken, 1]], { uneven: 0.8, swell: 0.5 }), 0, 0.03, 1, true);
      return out;
    }, ["drum", "bells"]),
    // A herd walks in no step. Laid out evenly it is heard as feet, and at random as gunfire.
    treads: loop(0.12, (r, tread) => {
      const out = seconds(8);
      for (let k = 0; k < 22; k++) mix(out, pick(r, tread), ((k + 1 + between(r, -0.3, 0.3)) * 8) / 22, between(r, 0.4, 1), between(r, 0.85, 1.1), true);
      return filterLoop(out, "low", 1500);
    }, ["tread"]),
    wheels: loop(0.12, beasts.wheels, ["blades"]),

    "tramp.tight": shot(4, 0.9, (r, feet) => hit.tramp(r, feet, 0.022), ["footGeared"]),
    "tramp.loose": shot(4, 0.9, (r, feet) => hit.tramp(r, feet, 0.07), ["footLight"]),
    // Few hard ticks and nearly all wood: dense sharp sounds read as gunfire.
    "crash.foot": shot(3, 0.95, (r, wood, boss, foot, grunt, shout) => crash(r, 0.15, [burst(r, 1.5, 80, 0.3, [[wood, 50], [boss, 5], [foot, 12]], 0.75, 1.05), burst(r, 1.6, 40, 0.4, [[grunt, 12], [shout, 24]])]), ["shieldWood", "shieldBoss", "footGeared", "grunt", "shout"]),
    "crash.horse": shot(3, 0.95, (r, hoof, wood, body, grunt, shout, whinny) => crash(r, 0.25, [burst(r, 1.5, 70, 0.3, [[hoof, 30], [wood, 16], [body, 10]], 0.75, 1), burst(r, 1.6, 26, 0.4, [[grunt, 9], [shout, 8], [whinny, 4]])]), ["hoof", "shieldWood", "body", "grunt", "shout", "whinny"]),
    "strike.foot": shot(2, 0.95, (r, wood, body, shout, hurt) => strike(r, 0.45, wood, body, [...shout, ...hurt]), ["shieldWood", "body", "shout", "hurt"]),
    "strike.horse": shot(2, 0.95, (r, hoof, wood, body, hurt, whinny) => strike(r, 0.7, [...hoof, ...wood], body, [...hurt, ...hurt, ...whinny]), ["hoof", "shieldWood", "body", "hurt", "whinny"]),
    gallop: shot(1, 0.9, (r, hoof) => fadeEnds(soften(scaleTo(gallop(r, hoof, 3.2, 3), peak, 3), 1), 0.25, 0.8), ["hoof"]),
    // Shields thrown down, men crying out one after another, and feet that run and are gone.
    giveWay: shot(2, 0.95, (r, wood, boss, hurt, shout, foot) => {
      const out = seconds(3.6);
      mix(out, scaleTo(burst(r, 1.6, 44, 0.22, [[wood, 3], [boss, 1]], 0.7, 1.05), peak, 1), 0);
      for (let i = 0; i < 36; i++) mix(out, choose(r, [[shout, 4], [hurt, 1]]), 2 * r() ** 1.8, Math.exp(gauss(r) * 0.6) * 0.7, between(r, 0.85, 1.12));
      for (let i = 0; i < 260; i++) { const p = r(); mix(out, pick(r, foot), 0.25 + 2.9 * p, 0.35 * (1 - p) * between(r, 0.4, 1), between(r, 1, 1.25)); }
      return soften(scaleTo(fadeEnds(out, 0, 1.2), peak, 2.2), 1);
    }, ["shieldWood", "shieldBoss", "hurt", "shout", "footLight"]),
    "volley.javelin": shot(3, 0.6, (r, pass, grunt) => burst(r, 1.2, 34, 0.17, [[pass, 24], [grunt, 7]], 0.8, 1.15), ["passJavelin", "grunt"]),
    "volley.sling": shot(3, 0.6, (r, pass) => burst(r, 1.1, 34, 0.2, [[pass, 1]], 0.85, 1.2), ["passSling"]),
    "volley.arrow": shot(3, 0.55, (r, pass) => {
      const out = burst(r, 1.2, 60, 0.18, [[pass, 1]], 0.8, 1.2);
      for (let i = 0; i < 26; i++) mix(out, hit.thud(r, 0.1, [[between(r, 170, 260), 4, 0.014, 1], [between(r, 700, 1100), 2, 0.005, 0.35]], 0.0008), Math.abs(gauss(r)) * 0.13, between(r, 0.05, 0.22));
      return out;
    }, ["passArrow"]),
    "patter.arrow": shot(4, 0.65, (r, stuck, pass) => filter(burst(r, 1.5, 120, 0.3, [[stuck, 50], [pass, 60]], 0.75, 1.3), "low", 6000), ["arrowShield", "passArrow"]),
    "patter.javelin": shot(4, 0.8, (r, stuck, wood, grunt) => burst(r, 1.4, 26, 0.24, [[stuck, 15], [wood, 8], [grunt, 5]], 0.8, 1.05), ["javelinShield", "shieldWood", "grunt"]),
    "patter.sling": shot(4, 0.75, (r, wood, grunt) => filter(burst(r, 1.2, 30, 0.26, [[wood, 24], [grunt, 5]], 1.05, 1.5), "low", 3200), ["shieldWood", "grunt"]),
    "settle.foot": shot(4, 0.7, (r, foot, wood, mail) => burst(r, 1.1, 34, 0.24, [[foot, 26], [wood, 7], [mail, 3]], 0.85, 1.05), ["footGeared", "shieldWood", "mail"]),
    "settle.horse": shot(4, 0.7, (r, hoof, snort) => {
      const out = burst(r, 1.2, 7, 0.24, [[hoof, 1]], 0.85, 1);
      mix(out, pick(r, snort), 0.25, 0.9);
      return fadeEnds(out, 0, 0.2);
    }, ["hoof", "snort"]),
    "settle.elephant": shot(3, 0.8, (r, tread, rumble) => {
      const out = seconds(2.6);
      for (let i = 0; i < 6; i++) mix(out, pick(r, tread), 0.24 * i + between(r, 0, 0.1), between(r, 0.6, 1), between(r, 0.85, 1.05));
      mix(out, pick(r, rumble), 0.3, 0.45);
      return fadeEnds(out, 0, 0.4);
    }, ["tread", "rumble"]),
    grounded: shot(3, 0.85, (r, wood, foot) => {
      const out = burst(r, 0.9, 40, 0.05, [[wood, 30], [foot, 12]], 0.6, 0.8);
      mix(out, hit.thud(r, 0.4, [[75, 1, 0.05, 1], [160, 1.2, 0.03, 0.6]], 0.004), 0.02, 1.5);
      return out;
    }, ["shieldWood", "footGeared"]),
    // Forty throats, each a little late. More of them, or all at once, blur into wind.
    dismay: shot(2, 0.9, (r, wail, hurt, shout) => fadeEnds(burst(r, 3.6, 38, 0.7, [[wail, 15], [hurt, 25], [shout, 60]], 0.75, 1), 0, 0.5), ["wail", "hurt", "shout"]),
  };
  for (const style of Object.keys(CROWD) as v.CryStyle[]) {
    const { men, ragged, length } = CROWD[style];
    all[`voice.${style}`] = shot(10, 0.8, (r) => v.cry(style, Math.floor(r() * 1e9)));
    all[`cry.${style}`] = shot(2, 0.9, (r, voices) => fadeEnds(burst(r, length, men, ragged, [[voices, 1]]), 0, 0.3), [`voice.${style}`]);
    all[`joy.${style}`] = shot(10, 0.8, (r) => v.rejoice(style, r));
    // It breaks out at once and thins as men run out of breath.
    all[`cheer.${style}`] = shot(2, 0.9, (r, joy, shout, wood) => {
      const out = seconds(4.4);
      for (let i = 0; i < 170; i++) mix(out, choose(r, [[shout, 2], [joy, 1]]), 0.05 + 3.3 * r() ** 1.5, Math.exp(gauss(r) * 0.6), between(r, 0.85, 1.35));
      mix(out, burst(r, 3.4, 30, 1.1, [[wood, 1]], 0.8, 1), 0.2, 0.7);
      return fadeEnds(out, 0.05, 0.9);
    }, [`joy.${style}`, "shout", "shieldWood"]);
  }
  for (const horn of Object.keys(HORN_PLAYERS) as HornName[]) for (const call of CALL_NAMES) all[`horn.${horn}.${call}`] = shot(1, 0.9, (r) => ensemble(horn, call, HORN_PLAYERS[horn], r));
  for (const call of CALL_NAMES) all[`horn.drums.${call}`] = shot(1, 0.9, (r, drum) => drums.signal(r, drum, call), ["drum"]);
  return all;
}

const hash = (s: string) => {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619);
  return h >>> 0;
};

/**
 * Makes sounds from arithmetic, so nothing is downloaded or licensed and the result is the same every time. Yields each sound as
 * it is ready, and null after every smaller piece of work, so that a caller without a worker can take a breath.
 */
export function* renderBank({ names, armies }: Wanted): Generator<[SoundName, Float32Array[]] | null> {
  const recipes = recipesFor(armies), done = new Map<SoundName, Float32Array[]>();
  function* cook(name: SoundName): Generator<null, Float32Array[]> {
    const known = done.get(name);
    if (known) return known;
    const { of, variants, loop, level, make } = recipes[name];
    const parts: Float32Array[][] = [];
    for (const part of of) parts.push(yield* cook(part));
    const made: Float32Array[] = [];
    for (let i = 0; i < variants; i++) {
      const buf = make(rng(hash(name) + i * 7919), ...parts);
      made.push(loop ? scaleTo(soften(scaleTo(buf, rms, level), 1.1), rms, level) : scaleTo(fadeEnds(buf, 0, Math.min(0.02, buf.length / RATE / 4)), peak, level));
      yield null;
    }
    done.set(name, made);
    return made;
  }
  for (const name of names) yield [name, yield* cook(name)];
}

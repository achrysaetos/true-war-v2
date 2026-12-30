import type { BattleEvent, Chronicle, Clash, What } from "./chronicle.ts";
import { easyPitch, FASTEST, MARCHING, speedAt, type Camera, type Pose } from "./camera.ts";
import { clamp, hash, lerp, smooth, turn } from "./math.ts";
import { Action, isMissile, Result, NOBODY, WORDS, type SoldierKind, type UnitMoment } from "./footage.ts";
import { Witness } from "./witness.ts";

/** How much a watcher would mind missing it, 0 to 1. */
const WORTH: Record<What, number> = { contact: 0.42, "gives ground": 0.3, wavers: 0.34, broke: 0.6, surrounded: 0.9, charge: 0.58, pursuit: 0.36, "turns to face": 0.2, "wing broke": 0.85, "army broke": 1 };
const RHO = 1.25;
const FIELD = "the field";
/** The same while nothing is decided, when the whole field is in view and the day runs on. */
const RUSHING = 30;
/** And once it has gone on like that for some seconds of film, since a ring that only turns is soon understood. */
const FLYING = 60;
/** And once the day has held much of the same, with the battle seconds of quiet run through by which it begins to be the same, and is. */
const SOARING = 150, KNOWN_QUIET = [900, 3000] as const;
/** Battle seconds without decision that are worth hurrying through, and the most to hurry through before going down to see how the men are. */
const CALM = 150, STRETCH = 1200;
/** Guessed: seconds of film that it looks on from above at a stretch while it hurries, before it goes down to the men again. */
const LOOK = 16;
/** Men hurt in a minute, most of them lightly, in every thousand on the field, below which nothing is being decided. */
const HURT = 10;
/** An event that ends a calm however few it hurts, until the film falls behind: then it takes a graver one, and at last only what is told. */
const GRAVE = 0.6;
/**
 * How long a watcher gladly sits, in seconds of film: SHORTEST for a battle that is over at once, SHOWN more for each battle second, and never above LONGEST.
 * A film that has fallen behind this hurries: it runs through fighting that goes on as it was, gives less to lesser news, and is quicker
 * while it looks on from above. It never hurries among the men.
 */
const SHORTEST = 60, SHOWN = 0.35, LONGEST = 285;
/** Guessed: seconds of film in which the words about a piece of news can be read. */
const READ = 4.5;
/** What news must weigh for the game to put words about it up. */
const SPOKEN = 0.8;
/** Guessed: seconds of film from which it gives less time to all but its great moments, and at which it does so fully; and the battle seconds of a day that is that long. Seconds of film behind that at which it hurries as much as it can, and the most it remembers, either way. */
const ENOUGH = [300, 450] as const, ENDLESS = [2700, 3900] as const, BEHIND = 60, ARREARS = 120, IN_HAND = 45;
/** The most battle seconds of unchanged fighting to run through at once, and how much bloodier than the last minutes a minute must be to count as a change. */
const PRESSING = 420, SURGE = 1.6;
/** Seconds of film that the day opens on both armies, whatever happens; battle seconds after which the view may close in on a fight though the main lines have not met; and how much later than the rest of its army a body that stood back strikes. */
const OPENING = 9, OPENS = 600, HELD_BACK = 300;
/** Guessed: seconds of film that news which stays true waits for its picture. */
const LATEST = 10;
/** Below this height the men in the picture are taken for those the words tell of, and the most seconds of film that a leader's name waits for a picture of his own men. */
const CLOSE = 130, PATIENT = 90, SOUGHT = 45;
/** Battle seconds after which it is no longer news that the lines have met. */
const BEGUN = 60;
/** Guessed: battle seconds after which news is no longer news, and the seconds of film it has in any case. */
const OLD = 45, AGED = 10;
/** Guessed: how much a body of men who wait is worth beside them. */
const WAITS = 0.8;
/** Guessed: seconds of film for which the picture stays once a line about it has come up. */
const HEARD = 3;
/** Guessed: battle seconds before a turning point from which there is time to go down to a fight and be back. */
const WAITING = 30;
/** Guessed: seconds of film for which men on the march are watched from close by. */
const MARCHED = 4;
/** Guessed: battle seconds between two visits to men who wait. */
const WATCHES = 300;
/** Real seconds that a film in a hurry keeps away from the men after it has been among them. */
const REST = 40;
/** Battle seconds before an army is beaten within which the film goes down to those who give way, and how many must pass before it does so again. */
const FAREWELL = 240, AGAIN = 75;
/** Battle seconds before an army is beaten from which it is watched whole, so that a ring is seen to close, and the most of the battle that this may take. */
const CLOSING = 100, SHARE = 0.2;
/** Metres from its foot within which others belong to that picture, for a large body; metres round the last stand that are seen once it is over; and the most metres from which either is taken. */
const AROUND = 200, ENDS = 700, HIGHEST = 3000;
/** Metres of open ground between two units of an army beyond which they are parted. */
const PARTED = 90;
/** Battle seconds ahead for which the blows are known, to choose two men who will fight. */
const AHEAD = 7;
/** Guessed: men on their feet in the middle of a picture below which it shows an empty place. */
const FEW = 8;
/** Metres from the fighting within which a man is taken for part of it, and how thick it must be there. */
const AMONG = 12, BUSY = 25;
/** Real seconds the camera takes for each unit of its path. */
const PACE = 1.55;
/** What a second at a place is worth watching. Shots count where they strike, not where they are loosed: that is where something happens to someone. */
const action = (c: Clash): number => c.blows + 0.25 * c.struck + 1.5 * c.hurt;
/** Metres between shooters and their marks beyond which a picture has to be made to hold both. */
const APART = 25;
/** The share of the way to cover this frame, whatever the frame rate. */
const ease = (dt: number, rate: number): number => 1 - Math.exp(-dt * rate);

/** Something the viewer will be told at a moment, wherever the camera is by then. */
export interface Turning {
  tick: number;
  x: number;
  y: number;
  side: number;
  /** How much it matters, 0 to 1. */
  weight: number;
  /** Only sums up what has been going on, so there is nothing to go and see. */
  sums?: boolean;
  /** Only brings in a leader while the armies still face each other: the view of both is where he is seen best. */
  spare?: boolean;
  /** Brings in a leader by name, so the men in the picture are taken for his. */
  presents?: boolean;
  /** It is about both armies as a whole, and seen that way. */
  whole?: boolean;
  /** Nothing is said about it: the film found it in the fighting by itself. */
  untold?: boolean;
  /** The first blows of a clash larger than any before it, and how many men it brings together. */
  clash?: number;
  /** The leader it is about, and how much the story of the whole day needs it: more for the men whom the story turns on. */
  man?: number;
  tale?: number;
  /** It stays true, so that it is told in any case, with its picture or a little later without. */
  lasts?: boolean;
  /** The division it tells of, when that comes up fresh to a fight it had stood back from. */
  fresh?: number;
  /** The body among which the commander of an army fights has broken. */
  guard?: boolean;
  /** The division that strikes its first blow, led by the commander himself or kept back until then: seen once from close by. */
  first?: number;
  /** The division it is about, and whether it tells of the fall of its leader. */
  about?: number;
  fell?: boolean;
  /** The division that has got behind the enemy, when that is the news. */
  behind?: number;
}
/** From this weight on a turning point is worth going to, and from the second the camera has to be there. */
const TOLD = 0.8, DECISIVE = 0.9;
/** What the first blows of the largest clash so far weigh: with what they are worth beyond their weight they come before men on the march. Guessed: the share of a division that has to strike for it to have met the enemy. */
const CLASH = 0.94, CLASHED = 0.25;
const press = (m: Turning): number => m.weight + (m.clash ? 0.03 : m.first !== undefined ? 0.08 : 0);
/** From this weight on it is about a whole army. */
const WHOLE = 0.95;
/** From this weight on it does not wait until the men themselves have been seen for a while: the fall of a commander, or a surprise. Men who arrive where nobody expects them press too. */
const PRESSES = 0.93;
/** When a whole army's fate is at stake: battle seconds that nothing less may call the camera away, battle seconds that the story stays with that army's foot, and metres from it at which something else becomes a side matter. */
const GRIP = 100, CLIMAX = 480, ASIDE = 130;
/** Real seconds left for the men themselves between two visits to turning points, unless a whole army's fate is at stake. */
const BREATH = 28;
/** Words about men further than this from a low shot, in metres, would be taken for the men in it. The camera goes to them, unless that many battle seconds have passed. */
const LOW = 60, ASTRAY = 90, STALE = 75;
/** Battle seconds to be there before it is told and to stay on after, and how fast the battle runs meanwhile. */
const BEFORE = 16, AFTER = 20, SOLEMN = 4;
/** Battle seconds before a body's first blow at which the camera is beside it. */
const FIRST = 5;
/** Guessed: the seconds of film that the camera needs to leave one place and be at another. */
const NOTICE = 7;
/** By how much news must outweigh what is told less than a minute before it for the camera to skip the earlier. */
const OUTWEIGHS = 0.03;
/** The share of all men still in order who stand near a scene that belongs to the battle itself, and what is left of its worth when hardly anyone does. */
const PART = 0.05, APIECE = 0.25;
/** How much news of a leader whom the story turns on gains over the same news of a body of men. */
const KNOWN = 0.08;

interface Spot {
  pose(seconds: number, held: number, dt: number): Pose;
  /** Real seconds to stay once there. */
  stay: number;
  /** Battle second before which the camera does not move on, for shots that wait for something. */
  until?: number;
  /** Says that there is nothing left to see here. */
  spent?(): boolean;
  why: string;
  /** Lets the battle run on faster than usual. */
  rushes?: boolean;
  /** Slows the battle, for the moments it turns on. */
  dwells?: boolean;
  /** Gives way to whatever is told next, so that nobody here is taken for the one being spoken of. */
  yields?: boolean;
  /** The tick of the turning point it shows. */
  of?: number;
}

/** The smoothest way from one view to another: up, across and down again. After van Wijk and Nuij, 2003. */
function path(a: Pose, b: Pose): { length: number; at(s: number): { along: number; width: number } } {
  const u = Math.max(Math.hypot(b.x - a.x, b.y - a.y), 1e-3), w0 = a.distance, w1 = b.distance, r2 = RHO * RHO;
  if (u < 0.02 * Math.min(w0, w1)) {
    const length = Math.max(Math.abs(Math.log(w1 / w0)) / RHO, 1e-3);
    return { length, at: (s) => ({ along: s / length, width: w0 * Math.exp(((Math.log(w1 / w0) * s) / length)) }) };
  }
  const b0 = (w1 * w1 - w0 * w0 + r2 * r2 * u * u) / (2 * w0 * r2 * u), b1 = (w1 * w1 - w0 * w0 - r2 * r2 * u * u) / (2 * w1 * r2 * u);
  const r0 = Math.log(-b0 + Math.sqrt(b0 * b0 + 1)), r1 = Math.log(-b1 + Math.sqrt(b1 * b1 + 1)), length = (r1 - r0) / RHO;
  return {
    length,
    at: (s) => ({ along: ((w0 / r2) * (Math.cosh(r0) * Math.tanh(RHO * s + r0) - Math.sinh(r0))) / u, width: (w0 * Math.cosh(r0)) / Math.cosh(RHO * s + r0) }),
  };
}

/**
 * Follows the battle the way a patient film crew would, with one advantage: it knows a little of what is coming.
 * One unbroken shot; high when nothing presses, down among the men when something is about to happen there.
 */
export class Director {
  private from: Pose;
  private spot: Spot;
  private flown = 0;
  private held = 0;
  private queue: Spot[] = [];
  private seen = new Map<string, number>();
  private last = -1;
  private count = 0;
  private closeAt = -1e9;
  private filmedFights: { x: number; y: number; at: number }[] = [];
  private facesAt = -1e9;
  /** When to look for something to film again, after finding nothing. */
  private askAt = 0;
  /** Real seconds filmed, and when the whole field was last in view. */
  private filmed = 0;
  private wideAt = 0;
  /** The man this film keeps coming back to, and when it last did. */
  private readonly witness: Witness;
  private metAt = -1e9;
  private readonly tps: number;
  private fastest = FASTEST;
  /** What the viewer will be told, in order, as far as it is known. */
  turnings: readonly Turning[] = [];
  /** Those of them that name a man or a body of men. */
  private names: readonly Turning[] = [];
  /** The news that is told wherever the camera is, so that it needs a picture of its place. */
  private great: readonly Turning[] = [];
  /** Whether a place on the ground is in the picture as it stands. The stage knows. */
  sees: (x: number, y: number) => boolean = () => true;
  /** The last turning point the camera went to see. */
  private kept = -1;
  private keptAt = -1e9;
  /** The great clashes, and the breaking of guards, that it has gone to see. */
  private readonly clashed = new Set<number>();
  /** What was told while the camera was low among other men. */
  private owed?: Turning;
  private owedAt = 0;
  /** Whether the film began with the day. */
  private opened = false;
  /** Where the present shot looks, or will when the camera is there. */
  private goal?: Pose;
  /** Since when words about somebody have been held back, in seconds filmed, by their tick. */
  private readonly waiting = new Map<number, number>();
  /** When the words about each piece of news were first ready. */
  private readonly asked = new Map<number, number>();
  /** Seconds of film by which it is slower than a watcher would like, negative when there is time in hand. */
  private late = 0;
  /** When the camera was last down among the men. */
  private lowAt = -1e9;
  private calmAt = -1e9;
  /** When the camera was last near enough to see single men. */
  private nearAt = 0;
  /** Turning points whose men have been visited on their march. */
  private readonly met = new Set<number>();
  /** Battle second at which the men giving way at the end were last visited. */
  private parted = -Infinity;
  /** Battle seconds of quiet run through so far. */
  private stilled = 0;
  private calmKnown = { from: -1, end: 0 };

  private readonly rec: Chronicle;
  private readonly camera: Camera;

  constructor(rec: Chronicle, camera: Camera) {
    this.rec = rec;
    this.camera = camera;
    this.tps = rec.roster.ticks_per_second;
    this.witness = new Witness(rec);
    this.from = { ...camera.now };
    this.spot = this.wide(0, 7);
  }
  /** What the camera is showing, in a few words. */
  get about(): string {
    return this.spot.why;
  }

  /** Battle second at which the first thing happens that the film may have to go to. */
  private get starts(): number {
    const fight = this.rec.fights.findIndex((s) => s && s.reduce((n, c) => n + c.blows, 0) > 5), news = this.turnings.find((m) => m.weight >= this.told);
    return Math.min(fight < 0 ? Infinity : fight, news ? news.tick / this.tps : Infinity) - 6;
  }
  /** How fast to run through a calm: faster the longer it has lasted, and slower again as its end comes near. */
  private haste(seconds: number): number {
    return lerp(RUSHING, lerp(FLYING, SOARING, this.familiar), smooth(3, 9, this.held) * smooth(40, 160, (this.spot.until ?? 0) - seconds));
  }
  /** How well the watcher knows this day's quiet by now, 0 to 1: a ring that shoots on for hours looks the same each time. */
  private get familiar(): number {
    return smooth(...KNOWN_QUIET, this.stilled);
  }
  /** Battle seconds to a real one, given what suits the camera's height: slower than that for a film, unless nothing is being decided. */
  speed(natural: number): number {
    const high = smooth(3, 8, natural);
    // on a long day men at grips below are watched at a brisker pace, but never from among them
    return Math.min(natural * lerp(1, 2, smooth(2, 4, natural) * this.sated) * lerp(1, 3.2, (high * Math.max(0, this.fastest - FASTEST)) / (FLYING - FASTEST)), this.fastest, this.most);
  }
  /** The most that a film may run at: a march over open ground is soon understood, and so is a lull; it slows down before the first arrows. A film that is late hurries too. */
  private get most(): number {
    return lerp(FASTEST, MARCHING, Math.max(smooth(12, 60, this.starts - this.last), this.spot.rushes ? smooth(5, 25, (this.spot.until ?? 0) - this.last) : 0, 0.6 * this.hurry));
  }
  /** How much of such a day the watcher has seen by now, 0 to 1: the longer the film has lasted, or the longer the battle is known to go on, the less time goes to anything but its great moments. */
  private get sated(): number {
    return Math.max(smooth(...ENOUGH, this.filmed), smooth(...ENDLESS, this.rec.end / this.tps) * smooth(40, 120, this.filmed));
  }
  /** How much the film should hurry, 0 to 1. */
  private get hurry(): number {
    return smooth(0, BEHIND, this.late);
  }
  /** The share of its usual time that it gives to a look among the men. */
  private get brief(): number {
    return lerp(1, 0.5, this.hurry);
  }
  /** The fastest it runs from above while nothing special is on. */
  private get quick(): number {
    return Math.min(lerp(MARCHING, 20, this.hurry) + 12 * this.pressed, this.telling);
  }
  /** Seconds of film that this battle is worth. */
  private get length(): number {
    return Math.min(SHORTEST + (SHOWN * this.rec.end) / this.tps, LONGEST);
  }
  /** The fastest at which the news of the next minute can still be told one after another, unless the film is far behind. */
  private get telling(): number {
    const n = this.turnings.filter((m) => m.weight >= SPOKEN && !m.untold && m.tick > this.last * this.tps && m.tick <= (this.last + 60) * this.tps).length;
    return n < 2 ? Infinity : lerp(Math.max(3, 60 / (n * READ)), 20, this.pressed);
  }
  /** How much it should hurry beyond that, 0 to 1, once hurrying has not been enough. */
  private get pressed(): number {
    return smooth(BEHIND, ARREARS, this.late);
  }
  /** Whether to stay above for now: a film in a hurry goes down to the men less often. */
  private get aloof(): boolean {
    return this.hurry > 0.3 && this.filmed - this.lowAt < REST * (1 + this.pressed + this.sated);
  }
  /** What news must weigh to be gone to see. */
  private get told(): number {
    return lerp(TOLD, 0.89, this.hurry) + 0.025 * this.sated;
  }

  /** Takes in what the viewer will be told. News with nothing to go and see moves the camera nowhere, but a name still needs a picture that fits. */
  know(told: readonly Turning[]): void {
    this.turnings = [...told.filter((m) => !m.sums && !m.spare), ...this.entries(told), ...this.clashes()].sort((a, b) => a.tick - b.tick);
    this.names = told.filter((m) => (m.man ?? m.about) !== undefined && !m.sums);
    this.great = told.filter((m) => !m.sums && !m.spare && (m.weight >= SPOKEN || m.tale));
  }

  /** When each division first struck with a good part of its men, where, and how many it brought; and the second up to which that is known. */
  private readonly struck: { division: number; at: number; x: number; y: number; men: number; side: number }[] = [];
  private struckTo = 0;
  /** The moments at which more men than ever before come to blows for the first time, in one place: what a day turns on, whether or not the words tell of it. */
  clashes(): Turning[] {
    const { divisions, units } = this.rec.roster;
    for (; this.struckTo < this.rec.units.length; this.struckTo += 5) {
      const row = this.rec.units[this.struckTo]!;
      divisions.forEach((d, division) => {
        if (this.struck.some((o) => o.division === division)) return;
        const near = row.slice(d.first, d.first + d.units).filter((u) => u.contact > 0 && u.standing && !u.broken), men = near.reduce((n, u) => n + u.standing, 0);
        if (men < 60 || men < CLASHED * units.slice(d.first, d.first + d.units).reduce((n, u) => n + u.count, 0)) return;
        const mean = (of: "x" | "y"): number => near.reduce((n, u) => n + u[of] * u.standing, 0) / men;
        this.struck.push({ division, at: this.struckTo, x: mean("x"), y: mean("y"), men, side: d.side });
      });
    }
    const all = units.reduce((n, u) => n + u.count, 0), found: Turning[] = [];
    let most = all * 0.04;
    for (const one of this.struck) {
      const with_ = this.struck.filter((o) => o.at >= one.at && o.at <= one.at + 120 && Math.hypot(o.x - one.x, o.y - one.y) < 400), men = with_.reduce((n, o) => n + o.men, 0);
      if (men < most * 1.25 || with_.every((o) => o.side === one.side)) continue;
      most = men;
      const mean = (of: "x" | "y"): number => with_.reduce((n, o) => n + o[of] * o.men, 0) / men;
      const last = found.at(-1), same = last && one.at * this.tps - last.tick < 60 * this.tps;
      // lines that meet company by company are one clash, which begins with the first of them
      if (same) found.pop();
      found.push({ tick: same ? last.tick : one.at * this.tps, x: mean("x"), y: mean("y"), side: one.side, weight: CLASH, clash: men, untold: true });
    }
    return found;
  }
  /** Large bodies of foot that stood back while their army fought and now strike with most of their men, whether or not the words tell of it: the last men an army has. */
  private entries(told: readonly Turning[]): Turning[] {
    const { divisions, units, kinds } = this.rec.roster, found: (Turning & { fresh: number })[] = [];
    divisions.forEach((d, division) => {
      const kind = kinds[units[d.first]!.kind]!, all = units.reduce((n, u) => n + (u.side === d.side ? u.count : 0), 0), men = units.slice(d.first, d.first + d.units).reduce((n, u) => n + u.count, 0);
      if (kind.mounted || kind.loose || men < all * 0.12) return;
      for (let s = 0; s < this.rec.units.length; s++) {
        const near = this.rec.units[s]!.slice(d.first, d.first + d.units).filter((u) => u.contact > 0 && u.standing && !u.broken);
        if (near.length < Math.max(3, d.units / 3)) continue;
        const mean = (of: "x" | "y"): number => near.reduce((n, u) => n + u[of], 0) / near.length;
        found.push({ tick: s * this.tps, x: mean("x"), y: mean("y"), side: d.side, weight: 0.93, fresh: division, untold: true });
        return;
      }
    });
    const over = told.find((m) => m.weight >= 1)?.tick ?? Infinity;
    const men = (m: { fresh: number }): number => units.slice(divisions[m.fresh]!.first, divisions[m.fresh]!.first + divisions[m.fresh]!.units).reduce((n, u) => n + u.count, 0);
    // the greatest such body of each army, and none where the words already tell of one
    return [0, 1].flatMap((side) => {
      const late = found.filter((m) => m.side === side && m.tick < over && found.some((o) => o.side === side && o.tick < m.tick - HELD_BACK * this.tps));
      return told.some((o) => o.side === side && o.fresh !== undefined) || !late.length ? [] : [late.reduce((a, b) => (men(b) > men(a) ? b : a))];
    });
  }

  /** Whether what is told at a tick should wait a moment, because the camera is on its way there or still with somebody else. */
  coming(tick: number): boolean {
    const m = this.names.find((o) => o.tick === tick), news = this.great.filter((o) => o.tick === tick), elsewhere = news.some((o) => !this.holds(o));
    // how it ended is told as it happens
    if (news.some((o) => o.weight >= 1)) return false;
    // where it happened, the men of the other army stand too, and nobody takes it for theirs
    const there = !elsewhere && news.some((o) => o.weight >= DECISIVE);
    if (this.spot.of === tick && !elsewhere) return this.flown < 0.75;
    if (there) return false;
    if (this.spot.yields || this.owed?.tick === tick) return true;
    if (!elsewhere && !(m && this.strangers(m.side))) return false;
    const since = this.waiting.get(tick) ?? this.filmed;
    this.waiting.set(tick, since);
    return this.filmed - since < (m?.presents ? PATIENT : elsewhere && news.some((o) => o.lasts) ? LATEST : elsewhere ? SOUGHT : PATIENT / 6);
  }
  /** Seconds of the film until which the picture stays where it is, so that a line is read over what it tells of. */
  private readTo = -Infinity;
  /** Called when news is told. */
  heard(tick: number): void {
    if (this.great.some((o) => o.tick === tick && this.holds(o))) this.readTo = this.filmed + HEARD;
  }
  /** Whether news has waited too long to be told: its picture never came, or it is old by now. What befell a whole army or its commander is always told. */
  stale(tick: number): boolean {
    const m = this.great.find((o) => o.tick === tick) ?? this.names.find((o) => o.tick === tick);
    const over = this.great.find((o) => o.weight >= 1);
    if (over && over.tick !== tick && this.last > over.tick / this.tps) return true;
    // once the fight has moved on to blows of its own, nobody needs to hear that it began
    if (m?.whole && this.last > tick / this.tps + BEGUN && !this.holds(m)) return true;
    // men who have broken far from the picture are not spoken of over somebody else
    if (m?.lasts && !m.fell && !m.presents && this.waiting.has(tick) && !this.holds(m) && !this.coming(tick)) return true;
    if (!m || m.whole || m.lasts || m.weight >= PRESSES) return false;
    const asked = this.asked.get(tick) ?? this.filmed;
    this.asked.set(tick, asked);
    // a film that races through a calm makes old news of everything, so the words get their time in the film too
    return (this.last - tick / this.tps > (m.presents ? 2 : 1) * OLD && this.filmed - asked > AGED) || (this.waiting.has(tick) && !this.holds(m) && !this.coming(tick));
  }
  /** Whether the picture shows where news happens, or the men it is about, near enough to be taken for them. */
  holds(m: Turning): boolean {
    if (this.flown > 0.1 && this.flown < 0.75 && this.goal && !this.shows(m, this.goal)) return false;
    return this.shows(m, this.camera.now);
  }
  private shows(m: Turning, { x, y, distance }: Pose): boolean {
    const body = m.about ?? m.fresh ?? m.behind, near = 20 + 2.5 * distance;
    if (m.whole && distance > 300) return this.sees(m.x, m.y);
    if (Math.hypot(m.x - x, m.y - y) < near && this.sees(m.x, m.y)) return true;
    return body !== undefined && this.row(this.last).some((u) => {
      if (this.rec.roster.units[u.unit]!.division !== body || u.standing < 1) return false;
      const gap = Math.hypot(u.x - x, u.y - y);
      // close by, the middle of a long body may lie outside a picture full of its men
      return gap - Math.max(u.width, u.depth) / 2 < distance / 2 || (gap < near && this.sees(u.x, u.y));
    });
  }
  /** Whether the picture, or the one the camera is on its way to, is a close one of the other army's men. */
  private strangers(side: number): boolean {
    return [this.camera.now, this.goal ?? this.camera.now].some((p) => this.amidst(1 - side, p));
  }
  private amidst(side: number, { x, y, distance }: Pose): boolean {
    if (distance > CLOSE) return false;
    const men = [0, 0];
    for (const u of this.row(this.last)) {
      const gap = Math.max(0, Math.hypot(u.x - x, u.y - y) - Math.max(u.width, u.depth) / 2);
      men[this.rec.roster.units[u.unit]!.side]! += u.standing * clamp(1 - gap / (distance + 12));
    }
    return men[side]! > 0.6 * (men[0]! + men[1]!);
  }

  /** Takes the camera from wherever the viewer left it. */
  take(): void {
    this.from = { ...this.camera.now };
    this.flown = 0;
    this.held = 0;
    this.queue = [];
    this.owed = undefined;
    this.last = -1;
  }

  update(dt: number, seconds: number): void {
    if (this.last >= 0 && (seconds < this.last - 1 || seconds > this.last + 40)) this.take();
    if (this.last < 0) this.opened = seconds < 5;
    if (this.last < 0) this.spot = seconds < 5 ? this.wide(seconds, 7) : (this.plan(seconds), this.queue.shift() ?? this.wide(seconds, 7));
    // a paused battle holds the camera still with it
    if (seconds === this.last) return;
    const before = this.last;
    this.last = seconds;
    this.filmed += dt;
    // both armies are seen whole before anything happens to them, and a day that starts at once starts slowly
    const opening = this.opened && this.filmed < OPENING;
    if (this.spot.rushes) this.stilled += Math.max(0, seconds - before);
    // counted at the film's own pace, whatever pace the viewer has chosen
    this.late = clamp(this.late + (seconds - before) * (1 / this.speed(speedAt(this.camera.now.distance)) - this.length / (this.rec.end / this.tps)), -IN_HAND, ARREARS);
    this.fastest = lerp(this.fastest, this.spot.rushes && (this.spot.until ?? 0) - seconds > 25 ? Math.min(this.haste(seconds), this.telling) : this.spot.dwells && this.flown > 0.8 ? lerp(SOLEMN, 6, this.hurry) + (this.once(this.turnings.find((m) => m.tick === this.spot.of)) ? 0 : 6 * this.sated) : this.quick, ease(dt, 1.2));
    // and it does not race past a moment that comes only once before the camera can be there
    const once = this.turnings.find((m) => this.once(m) && m.tick > this.kept && m.tick !== this.spot.of && m.tick / this.tps > seconds - 10 && m.tick / this.tps < seconds + 120);
    if (once) this.fastest = Math.min(this.fastest, Math.max(SOLEMN, (once.tick / this.tps - seconds) / NOTICE));
    if (this.camera.now.distance > 420) this.wideAt = this.filmed;
    if (this.camera.now.distance < 12) this.lowAt = this.filmed;
    if (this.camera.now.distance < CLOSE) this.nearAt = this.filmed;
    if (opening) this.fastest = Math.min(this.fastest, Math.max(1, (this.starts - seconds) / (OPENING - this.filmed)));
    const goal = this.spot.pose(seconds, this.held, dt), way = path(this.from, goal), time = Math.max(way.length * PACE, 2.4);
    this.goal = goal;
    this.flown = Math.min(1, this.flown + dt / time);
    const k = smooth(0, 1, this.flown), p = way.at(k * way.length), n = this.camera.now;
    if (this.flown >= 1) this.held += dt;
    if (this.flown >= 1 && this.spot.dwells) this.keptAt = this.filmed;
    n.x = lerp(this.from.x, goal.x, p.along);
    n.y = lerp(this.from.y, goal.y, p.along);
    n.distance = p.width;
    n.heading = this.from.heading + turn(this.from.heading, goal.heading) * k;
    // tilt belongs to the height it passes through, and only the two ends may bend it
    n.pitch = easyPitch(p.width) + (this.from.pitch - easyPitch(this.from.distance)) * (1 - k) + (goal.pitch - easyPitch(goal.distance)) * k;
    n.lift = lerp(this.from.lift, goal.lift, k) * (1 - smooth(20, 90, p.width));
    this.camera.want = { ...n };
    if (goal.distance < LOW && !this.spot.yields && !this.climax(seconds, GRIP)) this.owed = this.turnings.findLast((m) => m.weight >= this.least(seconds) && m.tick > before * this.tps && m.tick <= seconds * this.tps && m.tick !== this.spot.of && Math.hypot(m.x - goal.x, m.y - goal.y) > ASTRAY) ?? this.owed;
    // great news from a place outside the picture calls the camera from any height
    const missed = this.climax(seconds, GRIP) ? undefined : this.great.findLast((m) => m.weight >= DECISIVE && m.tick > before * this.tps && m.tick <= seconds * this.tps && m.tick !== this.spot.of && !this.holds(m));
    if (missed) (this.owed = missed), (this.owedAt = this.filmed);
    if (this.owed && (this.owed.tick <= this.kept || (seconds > this.owed.tick / this.tps + STALE && this.filmed > this.owedAt + SOUGHT))) this.owed = undefined;
    if (this.owed && this.flown >= 1 && this.held >= 3 && this.filmed >= this.readTo) {
      this.queue = this.keep(this.owed);
      this.owed = undefined;
      return this.next();
    }
    if (opening || (this.filmed < this.readTo && this.flown >= 1 && !this.once(this.due(seconds)))) return;
    // what decides the day does not wait for this shot to end
    const due = this.flown < 1 || (goal.distance < LOW && this.held < (this.spot.of === undefined ? 4 : 7)) ? undefined : this.due(seconds);
    if (due) {
      this.queue = this.keep(due);
      return this.next();
    }
    if (this.flown < 1 || this.held < this.spot.stay || (this.spot.until !== undefined && seconds < this.spot.until)) {
      if (this.flown < 1 || !this.spot.spent?.()) return;
    }
    if (this.filmed < this.askAt) return;
    if (this.queue.length === 0) this.plan(seconds);
    // nothing to go to yet: stay above and look again in a moment
    if (this.queue.length === 0) return void (this.askAt = this.filmed + 1.5);
    // nor does it climb away from where a great clash or a general's first blow is a moment off
    const near = this.queue[0]!.of === undefined ? this.appointment(seconds) : undefined, soon = near && this.once(near) && near.tick / this.tps - seconds < 28 ? near : undefined;
    const called = soon ?? this.called(seconds, this.queue[0]!);
    if (called) this.queue = this.keep(called);
    this.next();
  }
  /** Goes on to the next shot, from wherever this one has drifted to. */
  private next(): void {
    this.from = { ...this.camera.now };
    this.spot = this.queue.shift()!;
    this.flown = 0;
    this.held = 0;
  }

  /** What news must weigh to call the camera down off its way: as much as what it has just come to see, for a while. */
  private least(now: number): number {
    const m = this.turnings.find((x) => x.tick === this.kept);
    return m && now < m.tick / this.tps + GRIP ? Math.max(this.told, m.weight) : this.told;
  }
  /** What was last told of a whole army, if that was no longer ago than `span` battle seconds. */
  private climax(now: number, span: number): Turning | undefined {
    return this.turnings.findLast((m) => m.weight >= WHOLE && m.weight < 1 && this.arriving(m) === undefined && m.tick / this.tps <= now && m.tick / this.tps > now - span);
  }
  /** The main foot of an army that still holds: where its fate is settled, wherever its riders and skirmishers roam. */
  private foot(t: number, side?: number): UnitMoment[] {
    const r = this.rec.roster;
    return this.row(t).filter((u) => {
      const card = r.units[u.unit]!, kind = r.kinds[card.kind]!;
      return (side === undefined || card.side === side) && !kind.mounted && !kind.loose && !u.broken && u.standing >= 12;
    });
  }
  /** Whether a place is away from the army whose fate is being settled. */
  private astray(now: number, x: number, y: number): boolean {
    const m = this.climax(now, CLIMAX), foot = m ? this.foot(now, m.side) : [];
    return foot.length > 0 && foot.every((u) => Math.hypot(u.x - x, u.y - y) > ASIDE);
  }

  /** The end of the battle, and the second from which the beaten army is watched whole until then. */
  private get ending(): { m: Turning; from: number } | undefined {
    const m = this.turnings.find((o) => o.weight >= 1), at = m && m.tick / this.tps;
    return m && at ? { m, from: at - Math.min(CLOSING, at * SHARE) } : undefined;
  }

  /** The next turning point that the camera has to be present at. */
  private appointment(now: number): Turning | undefined {
    const ahead = this.turnings.filter((m) => (this.arriving(m) !== undefined || m.first !== undefined || m.whole || m.guard || m.weight >= (this.spot.yields ? this.told : this.filmed - this.keptAt > BREATH ? DECISIVE : PRESSES)) && (m.clash || m.guard ? !this.clashed.has(m.tick) : m.tick > this.kept) && m.tick / this.tps > now - (m.guard ? 90 : m.clash ? 60 : this.spot.yields || this.once(m) ? 30 : 2)), first = ahead[0];
    // of several told within a minute, the one that matters most; but the end can still be told when its commander has fallen, since the film stays there
    return first && ahead.filter((m) => m.tick < first.tick + 60 * this.tps && !(m.weight >= 1 && this.bereft(first))).reduce((a, b) => (press(b) > press(a) + OUTWEIGHS ? b : a));
  }
  /** What will be told of men elsewhere before a low shot has been reached and looked at, so that going down to it would only mean coming up again. */
  private called(now: number, spot: Spot): Turning | undefined {
    if (spot.rushes || spot.of !== undefined || this.climax(now, GRIP)) return undefined;
    const goal = spot.pose(now, 0, 0);
    if (goal.distance >= LOW) return undefined;
    const soon = now + this.cost(this.camera.now, goal) + 6;
    return this.turnings.find((m) => m.weight >= this.least(now) && m.tick > this.kept && m.tick / this.tps > now && m.tick / this.tps < soon && Math.hypot(m.x - goal.x, m.y - goal.y) > ASTRAY);
  }
  /** The same, once it is time to set out for it. */
  private due(now: number): Turning | undefined {
    const end = this.ending;
    if (end && this.kept < end.m.tick && now > end.from - this.cost(this.camera.now, this.above(end.m).pose(end.from, 0, 0))) return end.m;
    const m = this.appointment(now);
    if (!m || m.tick / this.tps - now > 200) return undefined;
    // what the camera came to see is seen first, unless it is small beside this
    const here = this.turnings.find((o) => o.tick === this.spot.of);
    if (here && now < here.tick / this.tps + 4 && (press(m) <= press(here) + OUTWEIGHS || (this.leads(here) && m.weight < PRESSES))) return undefined;
    // the first blows of a great clash, or of a general, are not left the moment they have fallen, unless a commander falls
    if (here && (here.clash || here.first !== undefined) && now < here.tick / this.tps + 14 && !this.bereft(m)) return undefined;
    // an army's defeat can wait until those who lost its commander have been seen
    if (here && m.weight >= 1 && this.bereft(here) && now < here.tick / this.tps + 75) return undefined;
    return m.tick / this.tps - (m.first !== undefined ? FIRST : BEFORE + (this.arriving(m) !== undefined ? 0 : this.springs(m) ? 8 : 0)) - now < this.cost(this.camera.now, this.above(m).pose(m.tick / this.tps, 0, 0)) ? m : undefined;
  }
  /** Above a turning point in time to see it come, and then down into it. */
  private keep(m: Turning): Spot[] {
    const at = m.tick / this.tps;
    this.kept = Math.max(this.kept, m.tick);
    if (m.clash || m.guard) this.clashed.add(m.tick);
    this.filmedFights = [...this.filmedFights.slice(-9), { x: m.x, y: m.y, at }];
    if (m.weight >= 1) return [this.above(m)];
    // where a general strikes in the midst of a great clash, it is seen whole first and then from beside him
    const led = m.clash ? this.turnings.find((o) => o.first !== undefined && Math.abs(o.tick - m.tick) < 45 * this.tps) : undefined, among = led && this.closest(led, led.first);
    if (led && this.beasts(led) && led.tick < m.tick + 15 * this.tps) return this.keep(led);
    if (led && among !== undefined) {
      this.kept = Math.max(this.kept, led.tick);
      return [{ ...this.above(m), stay: 2, until: at + 4 }, { ...this.beside(among), of: led.tick, yields: false, stay: 6, until: at + 12 }];
    }
    // beasts and chariots are seen from beside them as they come on, and from above as they strike
    const beast = this.beasts(m) ? this.closest(m, m.first) : undefined;
    if (beast !== undefined) return [{ ...this.beside(beast), of: m.tick, yields: false, stay: 5, until: at + 3, spent: () => false }, { ...this.above(m), stay: 5, until: at + 20 }, ...this.nearer(m)];
    // a surprise is seen from among those who spring it: they lie there, and then they are up
    const hidden = this.springs(m) ? this.closest(m) : undefined;
    if (hidden !== undefined) return [{ ...this.beside(hidden), of: m.tick, yields: false, until: at + 5 }, { ...this.above(m), until: at + 12 }];
    // men who come up fresh, or behind the enemy, are met on their way, and then seen from above as they arrive; late in a long day only from above
    const division = this.arriving(m), coming = division !== undefined && (m.first !== undefined || this.sated < 0.5) ? this.closest(m, division) : undefined;
    const leader = this.leads(m) ? this.closest(m, m.about) : undefined;
    if (leader !== undefined) return [{ ...this.beside(leader), of: m.tick, yields: false, stay: 7, until: at + (m.first === undefined ? 4 : FIRST + 3), ...(m.first === undefined ? {} : { spent: () => false }) }];
    // whoever has just been seen setting out is not met a second time
    const just = this.turnings.find((o) => o.tick === this.spot.of);
    if (coming !== undefined && just && this.leads(just) && just.about === division) return [{ ...this.above(m), until: at + lerp(30, 15, this.sated) }, ...this.nearer(m)];
    if (coming !== undefined) return [{ ...this.beside(coming), of: m.tick, yields: false, until: at + 6 }, { ...this.above(m), until: at + lerp(30, 15, this.sated) }, ...this.nearer(m)];
    // where a commander falls the film stays with his men
    const his = this.bereft(m) ? this.closest(m) : undefined;
    if (his !== undefined) return [{ ...this.above(m), stay: 4, until: at + AFTER }, { ...this.beside(his), of: m.tick, yields: false, stay: 7 }];
    const above = this.above(m), next = this.turnings.find((o) => o.tick > m.tick && o.weight >= this.told);
    // the next one is close behind, so do not linger
    if (m.weight < WHOLE && next && next.tick / this.tps < at + 90) above.until = at + 6;
    if (this.aloof) return [above];
    return [above, ...this.nearer(m)];
  }
  /** Whether a turning point tells of the first charge of elephants or chariots. */
  private beasts(m: Turning): boolean {
    const { divisions, units, kinds } = this.rec.roster;
    return m.first !== undefined && !!kinds[units[divisions[m.first]!.first]!.kind]!.drives;
  }
  /** The division whose arrival a turning point tells of. */
  private arriving(m: Turning): number | undefined {
    return m.weight < DECISIVE ? undefined : m.fresh ?? m.behind;
  }
  /** What cannot be seen a little later: the first blows of the greatest clash, of a general or of men kept back, a commander's fall and the breaking of his guard. */
  private once(m: Turning | undefined): boolean {
    return !!m && (!!m.clash || !!m.guard || m.first !== undefined || this.bereft(m));
  }
  /** Whether a turning point tells of the fall of the man who commands an army. */
  private bereft(m: Turning): boolean {
    return !!m.fell && m.weight >= PRESSES && m.weight < WHOLE;
  }
  /** Men on a long march round the enemy, once, some minutes before they arrive: whoever has seen them on their way knows what their coming means. */
  private march(now: number): Spot | undefined {
    const m = this.turnings.find((o) => this.arriving(o) !== undefined && !o.untold && o.tick / this.tps > now + 90 && o.tick / this.tps < now + 900 && !this.met.has(o.tick) && !this.turnings.some((l) => this.leads(l) && l.about === this.arriving(o) && l.tick < o.tick - 90 * this.tps && l.tick / this.tps > now - 600));
    // nor are men on the march looked at while the greatest clash so far begins
    if (!m || this.turnings.some((o) => o.clash && o.tick / this.tps > now - 60 && o.tick / this.tps < now + 60)) return undefined;
    const r = this.rec.roster, division = this.arriving(m), theirs = (t: number): UnitMoment[] => this.row(t).filter((u) => r.units[u.unit]!.division === division && !u.broken && u.standing >= 8);
    const at = now + 10, then = new Map(theirs(at + 30).map((u) => [u.unit, u]));
    const going = theirs(at).filter((u) => Math.hypot((then.get(u.unit)?.x ?? u.x) - u.x, (then.get(u.unit)?.y ?? u.y) - u.y) > 20);
    if (!going.length || this.heat(at, going[0]!.x, going[0]!.y, 120, 30) > 3) return undefined;
    this.met.add(m.tick);
    return this.beside(going.reduce((a, b) => (Math.hypot(b.x - m.x, b.y - m.y) < Math.hypot(a.x - m.x, a.y - m.y) ? b : a)).unit);
  }
  /** Divisions already seen waiting. */
  private readonly patient = new Set<number>();
  private idleAt = -Infinity;
  /** The largest body that stands and waits while others fight, and has not been visited: whoever has stood behind its ranks knows it is there on purpose. */
  private idle(now: number): { at: number; x: number; y: number; division: number; unit: number } | undefined {
    const { divisions, units } = this.rec.roster, at = now + 10, fight = this.thickest(at, 14);
    if (now < this.idleAt) this.patient.clear();
    if (now < 120 || !fight || fight.heat < 20 || (now >= this.idleAt && now - this.idleAt < WATCHES)) return undefined;
    // with news close at hand the film would have to leave again before anybody has understood them
    if (this.turnings.some((m) => m.weight >= 0.8 && !m.untold && m.tick / this.tps > now && m.tick / this.tps < at + 45)) return undefined;
    const men = (f: (u: number) => boolean): number => units.reduce((n, u, i) => n + (f(i) ? u.count : 0), 0);
    let best: { at: number; x: number; y: number; division: number; unit: number } | undefined, most = 0;
    divisions.forEach((d, division) => {
      if (this.patient.has(division) || [at, at + 45].some((t) => !this.rec.waits(division, t))) return;
      const mine = (u: number): boolean => u >= d.first && u < d.first + d.units, size = men(mine);
      if (size <= most || size < 0.08 * men((u) => units[u]!.side === d.side)) return;
      const then = this.row(at + 30), theirs = this.row(at).filter((u) => mine(u.unit) && !u.broken && u.standing >= 8 && u.contact === 0 && Math.hypot((then[u.unit]?.x ?? u.x) - u.x, (then[u.unit]?.y ?? u.y) - u.y) < 5);
      if (!theirs.length) return;
      const u = theirs.reduce((a, b) => (Math.hypot(b.x - fight.x, b.y - fight.y) < Math.hypot(a.x - fight.x, a.y - fight.y) ? b : a));
      if (this.heat(at, u.x, u.y, 60, 20) > 3) return;
      (most = size), (best = { at, x: u.x, y: u.y, division, unit: u.unit });
    });
    return best;
  }
  /** Behind men who stand and wait, over their heads toward the fighting they are kept from. */
  private behind(seconds: number, unit: number): Spot {
    const side = hash(++this.count) > 0.5 ? 1 : -1;
    let heading: number | undefined;
    return {
      why: "men who wait",
      // long enough for the last words to go and for those about these men to be read
      stay: 7,
      yields: true,
      pose: (t, held, dt) => {
        const u = this.unit(t, unit) ?? this.unit(seconds, unit)!, hot = this.thickest(t, 14) ?? { x: u.x + Math.sin(u.facing), y: u.y + Math.cos(u.facing) };
        const want = Math.atan2(hot.x - u.x, hot.y - u.y) + side * 0.18;
        heading = heading === undefined ? want : heading + turn(heading, want) * ease(dt, 4);
        const distance = 17 + Math.min(u.depth, 24) / 2;
        return { x: u.x, y: u.y, lift: 1.4, distance: distance - 0.25 * held, heading: heading + side * 0.012 * held, pitch: 0.19 };
      },
    };
  }
  /** Whether a turning point tells of men who lay hidden. */
  private springs(m: Turning): boolean {
    return m.man !== undefined && (m.tale ?? 0) > 1 && m.weight < WHOLE;
  }
  /** Whether a turning point tells of a leader whom the story turns on setting out with his men. */
  private leads(m: Turning): boolean {
    return m.first !== undefined || (m.man !== undefined && !m.fell && !this.springs(m) && ((m.tale ?? 0) >= 0.5 || (!!m.presents && !m.spare)) && m.weight < WHOLE);
  }
  /** The body of men nearest to a turning point, of the army it is about. */
  private closest(m: Turning, division?: number): number | undefined {
    const near = this.row(m.tick / this.tps).filter((u) => this.rec.roster.units[u.unit]!.side === m.side && !u.broken && u.standing >= Math.max(8, 0.35 * this.rec.roster.units[u.unit]!.count) && (division === undefined || this.rec.roster.units[u.unit]!.division === division));
    const unit = near.length ? near.reduce((a, b) => (Math.hypot(b.x - m.x, b.y - m.y) < Math.hypot(a.x - m.x, a.y - m.y) ? b : a)) : undefined;
    return unit && Math.hypot(unit.x - m.x, unit.y - m.y) < 200 ? unit.unit : undefined;
  }
  /** Down among those who give way, shortly before their army is told to be beaten: an end is felt there and only understood from above. */
  private farewell(now: number): Spot[] | undefined {
    const end = this.turnings.find((m) => m.weight >= 1), at = end && end.tick / this.tps;
    if (now < this.parted) this.parted = -Infinity;
    if (!at || now - this.parted < AGAIN || this.filmed - this.lowAt < 6 || at - now > FAREWELL || now > this.ending!.from - 30) return undefined;
    const lost = this.rec.events.find((e) => e.what === "army broke")?.side;
    if (lost === undefined) return undefined;
    let place: { x: number; y: number; at: number } | undefined, most = 0;
    for (const e of this.rec.events) {
      const s = e.tick / this.tps;
      if (s < now + 14 || s > this.ending!.from - 12) continue;
      const men = this.row(s)[e.unit]?.standing ?? 0;
      if (e.what === "broke" && e.side === lost && men > most && this.heat(s - 4, e.x, e.y, 60, 12) > 20) (most = men), (place = { x: e.x, y: e.y, at: s });
    }
    if (!place) {
      const hot = this.thickest(now + 16, 14);
      if (hot && hot.heat > 20) place = { ...hot, at: now + 16 };
    }
    const spots = place ? this.down(place.at - 4, place.x, place.y, true) : [];
    if (!spots.length) return undefined;
    this.parted = place!.at;
    return spots;
  }
  /** Down from a turning point: into the fighting, or beside those who are on their way when nobody fights there. */
  private nearer(m: Turning): Spot[] {
    const at = m.tick / this.tps, hot = this.thickest(at + AFTER, 12, { x: m.x, y: m.y, reach: 320 });
    if (hot && hot.heat > 3) return this.down(at + AFTER + 8, hot.x, hot.y);
    // those who arrive have been met already
    const unit = this.arriving(m) === undefined && !this.thickest(at + AFTER, 12) ? this.closest(m) : undefined;
    return unit === undefined ? [] : [{ ...this.beside(unit), of: m.tick }];
  }
  /** Low beside the leading men of a body on its way, going along with them. */
  private beside(unit: number): Spot {
    const r = this.rec.roster, side = hash(++this.count) > 0.5 ? 1 : -1, kind = r.kinds[r.units[unit]!.kind]!, distance = kind.drives ? 20 : kind.mounted ? 9 : 5.5;
    const men: number[] = [];
    for (let i = 0; i < r.people; i++) if ((r.men[i * 4 + 1]! & 65535) === unit) men.push(i);
    let leader: number | undefined, last: Pose | undefined, seen = 0;
    return {
      why: "on their way",
      // marching men are soon understood, however long they still have to go
      spent: () => seen > MARCHED,
      yields: true,
      stay: MARCHED,
      pose: (t, held, dt) => {
        seen = held;
        const u = this.unit(t, unit);
        if (!u) return last ?? this.camera.now;
        const fx = Math.sin(u.facing), fy = Math.cos(u.facing);
        if (leader === undefined && this.flown > 0.5) {
          // the foremost on the camera's side, so that the rest are seen coming on behind him
          let top = -Infinity;
          for (const i of men) {
            const s = this.witness.sight(i, t);
            if (!s?.up) continue;
            const ahead = (s.x - u.x) * fx + (s.y - u.y) * fy, aside = (s.x - u.x) * fy - (s.y - u.y) * fx;
            // a man who has strayed from the others shows nothing but himself
            if (ahead > u.depth / 2 + 4 || Math.abs(aside) > u.width / 2 + 4) continue;
            const score = ahead + side * 0.6 * aside;
            if (score > top) (top = score), (leader = i);
          }
        }
        const he = leader === undefined ? undefined : this.witness.sight(leader, t);
        const x = he?.up ? he.x : u.x + (fx * u.depth) / 2, y = he?.up ? he.y : u.y + (fy * u.depth) / 2;
        const want: Pose = { x: x - fx * 1.5, y: y - fy * 1.5, lift: distance > 6 ? 1.6 : 1.25, distance: distance * (1 - 0.01 * Math.min(held, 12)), heading: u.facing + Math.PI + side * (0.8 + 0.03 * held), pitch: 0.06 };
        if (!last) return (last = want);
        const k = ease(dt, 2.2);
        return (last = { ...want, x: lerp(last.x, want.x, k), y: lerp(last.y, want.y, k), heading: last.heading + turn(last.heading, want.heading) * ease(dt, 1.2) });
      },
    };
  }
  /** The unit whose end is the end of its army: its general's, if he falls as it gives up, or else the last to break before that. */
  private deciding(m: Turning): number | undefined {
    const at = m.tick / this.tps, of = (unit: number): boolean => this.rec.roster.units[unit]!.side === m.side;
    const fell = this.turnings.find((o) => o.fell && o.side === m.side && this.bereft(o) && Math.abs(o.tick / this.tps - at) < CLOSING / 2);
    return fell?.man ?? this.rec.events.findLast((e) => e.what === "broke" && of(e.unit) && e.tick <= m.tick)?.unit;
  }
  /** The body of an army that has come apart by which it stands or falls: the one with the unit that decides it, or else the largest, but above all one that still fights. */
  private together(units: readonly UnitMoment[], decides?: number): UnitMoment[] {
    const weight = (g: readonly UnitMoment[]): number => g.reduce((n, u) => n + u.standing * (u.contact > 0 ? 30 : 1), 0);
    let kept: UnitMoment[] = [];
    let left = [...units];
    while (left.length) {
      const group = [left.pop()!];
      for (const u of group) {
        const near = (o: UnitMoment): boolean => Math.hypot(o.x - u.x, o.y - u.y) - (Math.max(o.width, o.depth) + Math.max(u.width, u.depth)) / 2 < PARTED;
        group.push(...left.filter(near));
        left = left.filter((o) => !near(o));
      }
      if (group.some((u) => u.unit === decides)) return group;
      if (weight(group) > weight(kept)) kept = group;
    }
    return kept;
  }

  /** The body of men a turning point is about, all of it, with whoever is around it. */
  private above(m: Turning): Spot {
    const at = m.tick / this.tps, whole = (m.whole || m.weight >= WHOLE) && this.arriving(m) === undefined, one = !whole && m.man !== undefined, heading = clamp(turn(0, this.camera.now.heading), -0.5, 0.5);
    const decides = m.weight >= 1 ? this.deciding(m) : undefined;
    let last: [number, number, number] = [m.x, m.y, 0];
    const box = (t: number, x: number, y: number): [number, number, number] => {
      let [n, sx, sy, sxx, syy] = [0, 0, 0, 0, 0];
      // a battle that is over is seen in those who won it and those who leave, together
      // an army that is about to give up is seen together with whoever stands around it
      const foot = this.foot(t, m.side), doomed = whole && m.weight >= 1 && t < at ? this.together([...foot, ...this.row(t).filter((u) => u.unit === decides && !u.broken && !foot.includes(u))], decides) : [], around = Math.min(AROUND, 60 + Math.max(0, ...doomed.map((u) => Math.hypot(u.x - doomed[0]!.x, u.y - doomed[0]!.y)))), beaten = doomed.length ? this.row(t).filter((u) => !u.broken && u.standing >= 12 && !this.rec.roster.kinds[this.rec.roster.units[u.unit]!.kind]!.loose && doomed.some((o) => Math.hypot(u.x - o.x, u.y - o.y) < around)) : [];
      if (beaten.length) {
        const reach = (of: "x" | "y"): [number, number] => {
          const ends = beaten.flatMap((u) => [u[of] - Math.max(u.width, u.depth) / 2, u[of] + Math.max(u.width, u.depth) / 2]);
          return [Math.min(...ends), Math.max(...ends)];
        };
        const [left, right] = reach("x"), [low, high] = reach("y");
        return (last = [(left + right) / 2, (low + high) / 2, Math.max(right - left, (high - low) * 1.7)]);
      }
      const two = !whole && !one && this.last < at - 2 ? this.approach(this.last, at, m.x, m.y) : undefined;
      if (two && two.apart < 600) return (last = [two.x, two.y, two.apart]);
      const near = whole ? this.foot(t, m.whole || m.weight >= 1 ? undefined : m.side).filter((u) => m.weight < 1 || Math.hypot(u.x - m.x, u.y - m.y) < ENDS) : this.row(t).filter((u) => this.rec.roster.units[u.unit]!.side === m.side && !u.broken && u.standing >= 12 && Math.hypot(u.x - x, u.y - y) <= (one ? 90 : 170));
      for (const u of near) {
        (n += u.standing), (sx += u.x * u.standing), (sy += u.y * u.standing), (sxx += (u.x * u.x + (u.width * u.width) / 12) * u.standing), (syy += u.y * u.y * u.standing);
      }
      // when nobody is left to look at, the picture stays as it was
      if (!n) return last;
      const [cx, cy] = [sx / n, sy / n];
      // a body spread evenly reaches 1.75 times its spread to either side
      // men who break leave the count, and the picture still has to hold where it happened
      // what befalls one man is seen where it befalls him
      const hold = whole ? 0 : (one ? 1 : 0.6) * smooth(at - BEFORE / 2, at, t);
      return (last = [lerp(cx, m.x, hold), lerp(cy, m.y, hold), 3.5 * Math.sqrt(Math.max(sxx / n - cx * cx, (syy / n - cy * cy) * 3, 0))]);
    };
    let [x, y, across] = box(m.weight >= 1 ? Math.min(at, Math.max(this.last, this.ending!.from)) : at, m.x, m.y);
    return {
      why: "a turning point",
      of: m.tick,
      stay: 3,
      until: at + AFTER * (whole ? 1.5 : 1),
      dwells: true,
      pose: (t, held, dt) => {
        const k = ease(dt, 0.7), [bx, by, bw] = box(m.weight >= 1 ? t : Math.max(t, at - BEFORE), x, y);
        (x = lerp(x, bx, k)), (y = lerp(y, by, k)), (across = lerp(across, bw, k));
        const distance = clamp((across + 80) * 1.2, 190, m.weight >= 1 ? HIGHEST : 900) * (1 - 0.008 * Math.min(held, 20));
        return { x, y, lift: 0, distance, heading: heading + 0.008 * held, pitch: easyPitch(distance) };
      },
    };
  }

  /** Battle seconds that pass while the camera flies there, since time slows as it comes down. */
  private cost(a: Pose, b: Pose): number {
    const way = path(a, b), time = Math.max(way.length * PACE, 2.4);
    let sum = 0;
    for (let i = 0; i < 24; i++) sum += Math.min(this.quick, speedAt(way.at(smooth(0, 1, (i + 0.5) / 24) * way.length).width));
    return (sum / 24) * time;
  }

  private row(seconds: number): UnitMoment[] {
    const U = this.rec.units;
    return U[clamp(Math.floor(seconds), 0, Math.max(0, U.length - 1))] ?? [];
  }
  private unit(seconds: number, unit: number): UnitMoment | undefined {
    const a = this.row(seconds), b = this.row(seconds + 1), p = a[unit], q = b[unit], k = seconds - Math.floor(seconds);
    return p && q ? { ...p, x: lerp(p.x, q.x, k), y: lerp(p.y, q.y, k) } : p;
  }

  /** Blows struck near a place in the seconds after `t`, those nearest counting most. */
  private heat(t: number, x: number, y: number, reach: number, span = 10): number {
    let sum = 0;
    for (let s = Math.max(0, Math.floor(t)); s < t + span; s++) for (const c of this.rec.fights[s] ?? []) sum += action(c) * Math.max(0, 1 - Math.hypot(c.x - x, c.y - y) / reach);
    return sum;
  }
  /** The middle of the fighting around a place, or the place itself where nobody fights. */
  private heart(t: number, x: number, y: number, reach: number): { x: number; y: number } {
    let n = 0, sx = 0, sy = 0;
    for (let s = Math.max(0, Math.floor(t) - 3); s < t + 5; s++) for (const c of this.rec.fights[s] ?? []) {
      const k = action(c) * Math.max(0, 1 - Math.hypot(c.x - x, c.y - y) / reach);
      (n += k), (sx += c.x * k), (sy += c.y * k);
    }
    return n > 1.5 ? { x: sx / n, y: sy / n } : { x, y };
  }
  /** Where the fighting is thickest around a second, near a place if one is given, and how thick. */
  private thickest(t: number, span: number, near?: { x: number; y: number; reach: number }): { x: number; y: number; heat: number } | undefined {
    const cells = new Map<number, number>();
    for (let s = Math.max(0, Math.floor(t)); s < t + span; s++) for (const c of this.rec.fights[s] ?? []) {
      if (near && Math.hypot(c.x - near.x, c.y - near.y) > near.reach) continue;
      const gx = Math.round(c.x / 24), gy = Math.round(c.y / 24);
      for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) {
        const key = (gx + i + 512) * 1024 + gy + j + 512;
        cells.set(key, (cells.get(key) ?? 0) + action(c) * (i || j ? 0.45 : 1));
      }
    }
    let best = -1, top = 0;
    for (const [key, n] of cells) if (n > top) (top = n), (best = key);
    return best < 0 ? undefined : { x: (Math.floor(best / 1024) - 512) * 24, y: ((best % 1024) - 512) * 24, heat: top };
  }
  /** The two bodies of men that will meet first if they keep on as they are, for a battle still being fought no further than this. */
  private meeting(now: number): { x: number; y: number; at: number } | undefined {
    const a = this.row(now - 5), b = this.row(now);
    let best: { x: number; y: number; at: number } | undefined;
    for (const p of b) for (const q of b) {
      const sp = this.rec.roster.units[p.unit]!.side, sq = this.rec.roster.units[q.unit]!.side;
      if (sp !== 0 || sq !== 1 || p.broken || q.broken || p.standing < 40 || q.standing < 40) continue;
      const gap = Math.hypot(p.x - q.x, p.y - q.y), was = a[p.unit] && a[q.unit] ? Math.hypot(a[p.unit]!.x - a[q.unit]!.x, a[p.unit]!.y - a[q.unit]!.y) : gap, speed = (was - gap) / 5;
      if (gap > 600 || speed < 1.5) continue;
      const at = now + Math.max(0, gap - (p.depth + q.depth) / 2) / speed;
      if (at < now + 110 && (!best || at < best.at)) best = { x: (p.x + q.x) / 2, y: (p.y + q.y) / 2, at };
    }
    return best;
  }

  /** What a scene is worth for the number of men around it, 0 to 1: a few skirmishers running each other down a mile off are not the battle. */
  private part(t: number, x: number, y: number): number {
    const all = this.row(t).reduce((n, u) => n + (u.broken ? 0 : u.standing), 0);
    let near = 0;
    for (const u of this.row(t)) if (!u.broken) near += u.standing * (1 - smooth(60, 160, Math.hypot(u.x - x, u.y - y) - u.width / 2));
    return lerp(APIECE, 1, clamp(near / (all * PART + 1)));
  }
  /** How much of the battle an event concerns, by the blows falling around it: a rally of stragglers a mile off is no scene. */
  private weight(at: number, e: BattleEvent): number {
    if (e.what === "army broke" || e.what === "wing broke") return 1;
    return (0.15 + 0.85 * clamp(this.heat(at - 5, e.x, e.y, 90) / 45)) * this.part(at, e.x, e.y);
  }

  /** The battle second until which nothing is decided: hardly anyone hurt, nobody breaking; or, for a film in a hurry, men fighting on as they have for some minutes. `t` itself when things are happening, or when nobody has fought yet. */
  private calm(t: number): number {
    const from = Math.floor(t), F = this.rec.fights, known = Math.floor(this.rec.end / this.tps);
    if (this.calmKnown.from === from) return this.calmKnown.end;
    const hurt = (s: number): number => (F[s] ?? []).reduce((n, c) => n + c.hurt, 0), most = (this.rec.roster.people / 1000) * HURT;
    let end = from, sum = 0, lately = 0;
    for (let s = Math.max(0, from - 180); s < from; s++) lately += hurt(s) / 3;
    const pressing = this.hurry > 0.3 && lately >= most, bear = pressing ? lately * (this.aloof ? 2 : 1) * SURGE : most, stretch = pressing ? PRESSING : lerp(STRETCH, 3 * STRETCH, this.familiar) * 1.5, grave = this.pressed > 0 ? 1 : this.hurry > 0.3 ? 0.8 : GRAVE;
    if (F.slice(0, from).some((row) => row.some((c) => c.hurt > 0))) {
      for (let s = from; s < Math.min(from + 60, known); s++) sum += hurt(s);
      for (; end + 60 < known && end < from + stretch && sum < bear; end++) sum += hurt(end + 60) - hurt(end);
      for (const e of this.rec.events) {
        const at = e.tick / this.tps;
        if (at >= from && at < end && (WORTH[e.what] ?? 0) >= grave && ((WORTH[e.what] ?? 0) > 0.8 || (this.row(at)[e.unit]?.standing ?? 0) >= 40)) end = Math.floor(at);
      }
    }
    // after hours of the same even a company that breaks is news
    const news = this.familiar > 0.5 && this.hurry < 0.9 ? Math.min(this.told, 0.5) : this.told;
    for (const m of this.turnings) if (m.weight >= news && !(m.weight < this.told && m.man !== undefined) && m.tick / this.tps >= from) end = Math.min(end, Math.floor(m.tick / this.tps));
    this.calmKnown = { from, end };
    return end;
  }

  /** Picks the next thing worth seeing and the shots that lead to it. */
  private plan(now: number): void {
    // once an army is beaten the film stays with where it happened, and does not run after those who get away
    const over = this.turnings.find((m) => m.weight >= 1 && m.tick <= now * this.tps);
    if (over) return void this.queue.push({ ...this.above(over), why: "after the battle", dwells: false, of: undefined, until: Infinity });
    const end = this.turnings.find((m) => m.weight >= 1);
    if (end && end.tick / this.tps < now + 40 && this.kept < end.tick) return void this.queue.push(...this.keep(end));
    const last = this.farewell(now);
    if (last) return void this.queue.push(...last);
    const march = this.march(now);
    if (march) return void this.queue.push(march);
    const known = this.rec.end / this.tps, promised = this.appointment(now), ahead = Math.min(170, known - now, promised ? promised.tick / this.tps - now : Infinity), span = Math.min(ahead, promised ? ahead - 45 : Infinity), here = { ...this.camera.now };
    // from above too long, the film comes down again and again to those who bear it
    const bear = this.filmed - this.nearAt > LOOK && !(promised && promised.tick / this.tps < now + 60) ? this.thickest(now + 5, 15) : undefined;
    if (bear) {
      const shots = [this.volley(now + 8, bear.x, bear.y, "the shooting", 8), ...this.down(now + 25, bear.x, bear.y, true)].filter((x) => x !== undefined);
      if (shots.length) return void this.queue.push(...shots);
    }
    if (this.filmed - this.calmAt > lerp(25, 12, this.hurry) && this.calm(now) - now > lerp(CALM, 60, this.hurry)) {
      const spot = this.wide(now, 5), limit = now + lerp(STRETCH, 3 * STRETCH, this.familiar), calm = (): number => Math.min(limit, this.calm(this.last)) - 30;
      this.queue.push({
        ...spot,
        rushes: true,
        spent: () => this.held > LOOK && this.calm(this.last) - this.last > 60,
        // a battle still being fought tells more as it goes
        get until() {
          return calm();
        },
        pose: (t, held, dt) => {
          this.calmAt = this.filmed;
          return spot.pose(t, held, dt);
        },
      });
      return;
    }
    let top = 0.12, best: { at: number; x: number; y: number; event?: BattleEvent; turning?: Turning; fresh: boolean; idle?: { division: number; unit: number } } | undefined;
    const far = (x: number, y: number): number => (Math.hypot(x - here.x, y - here.y) / 1500) * 0.10;
    // what has been seen of a place wears off with time and distance
    const worn = (x: number, y: number): number => this.filmedFights.reduce((least, f) => Math.min(least, lerp(0.35, 1, clamp(Math.max((now - f.at) / 420, (Math.hypot(f.x - x, f.y - y) - 60) / 240)))), 1);
    for (const e of this.rec.events) {
      const at = e.tick / this.tps, gap = at - now;
      if (gap < 6) continue;
      if (gap > span) break;
      const worth = WORTH[e.what];
      if (!worth || (worth < 0.8 && (this.row(at)[e.unit]?.standing ?? 0) < 40)) continue;
      const unit = this.rec.roster.units[e.unit], key = `${e.what}/${unit?.division ?? e.side}`, before = this.seen.get(key), kind = this.seen.get(`${e.what}`);
      const stale = (before === undefined ? 1 : lerp(0.25, 0.9, clamp((now - before) / 1500))) * (kind === undefined ? 1.15 : lerp(0.6, 1, clamp((now - kind) / 500)));
      const score = worth * stale * this.weight(at, e) * (this.astray(now, e.x, e.y) ? 0.3 : 1) * worn(e.x, e.y) - gap * 0.0010 - far(e.x, e.y);
      if (score > top) (top = score), (best = { at, x: e.x, y: e.y, event: e, fresh: false });
    }
    for (const m of this.turnings) {
      const at = m.tick / this.tps, gap = at - now;
      // these have their own time, and are kept as appointments
      if (m.clash || m.first !== undefined) continue;
      if (m.weight < this.told || m.tick <= this.kept || (this.filmed - this.keptAt < BREATH && !this.spot.yields) || gap < 10 || gap > (this.leads(m) ? Math.max(span, ahead - 10) : span)) continue;
      const score = m.weight + (m.man !== undefined && (m.tale ?? 0) >= 0.75 ? KNOWN : 0) - gap * 0.0010 - far(m.x, m.y);
      if (score > top) (top = score), (best = { at, x: m.x, y: m.y, turning: m, fresh: false });
    }
    const idle = this.idle(now);
    if (idle) {
      const score = WAITS - far(idle.x, idle.y);
      if (score > top) (top = score), (best = { ...idle, idle, fresh: false });
    }
    // fighting is worth watching whether or not anyone gives it a name, and most of all as it begins
    for (let at = now + 6; at < now + span - 8; at += 4) {
      const c = this.thickest(at, 10);
      if (!c) continue;
      const fresh = this.heat(at - 45, c.x, c.y, 130, 40) < c.heat * 0.15;
      const known_ = worn(c.x, c.y);
      const score = 0.72 * (c.heat / (c.heat + 30)) * (fresh ? 1.4 : 1) * known_ * this.part(at, c.x, c.y) - (at - now) * 0.0014 - far(c.x, c.y);
      if (score > top) (top = score), (best = { at, x: c.x, y: c.y, fresh });
    }
    if (!best) {
      const soon = this.meeting(now);
      // where the record already reaches that far and tells of no fight there, they turned away before they met
      if (soon && soon.at > now + 6 && soon.at > known - 8) best = { ...soon, fresh: true };
    }
    this.count++;
    if (best) {
      const { at, event } = best;
      if (event) {
        this.seen.set(`${event.what}/${this.rec.roster.units[event.unit]?.division ?? event.side}`, now);
        this.seen.set(`${event.what}`, now);
      }
      if (best.idle) {
        this.patient.add(best.idle.division);
        this.idleAt = at;
        return void this.queue.push(this.behind(at, best.idle.unit));
      }
      this.filmedFights = [...this.filmedFights.slice(-9), { x: best.x, y: best.y, at }];
      const { turning } = best;
      if (turning && this.springs(turning)) return void this.queue.push(...this.keep(turning));
      // a leader setting out is seen from beside his men, going with them
      const comes = turning && this.arriving(turning), his = turning && ((comes !== undefined && (turning.first !== undefined || this.sated < 0.5)) || this.leads(turning)) ? this.closest(turning, comes ?? turning.first) : undefined;
      const lead = his !== undefined ? 5 : turning ? BEFORE : best.fresh ? 9 : 2;
      if (turning) this.kept = Math.max(this.kept, turning.tick);
      if (turning?.clash || turning?.guard) this.clashed.add(turning.tick);
      const spot = his !== undefined ? { ...this.beside(his), of: turning!.tick, yields: false, stay: 7, until: at + (turning!.first === undefined ? 4 : FIRST + 3) } : (turning ? this.above(turning) : undefined) ?? (event && (WORTH[event.what] ?? 0) > 0.8 ? undefined : this.volley(at, best.x, best.y, event ? event.what : "the shooting", 9)) ?? (event ? this.formation(at, event.unit, event, 6.5) : this.clash(at, best.x, best.y, best.fresh));
      const arrive = spot.pose(at, 0, 0);
      let before = here, spare = at - now - lead - this.cost(here, arrive);
      const faces = spare > 45 ? this.faces(now, arrive) : undefined;
      if (faces) {
        before = faces.pose(now, 0, 0);
        this.queue.push(faces);
        spare = at - now - lead - this.cost(here, before) - faces.stay - this.cost(before, arrive);
      }
      // the shape of the battle is the story, so the camera keeps going back up to it
      const wide = this.wide(now, 5), over = wide.pose(now, 0, 0), aloft = spare + this.cost(before, arrive) - this.cost(before, over) - this.cost(over, arrive);
      if (aloft > 2.5 * this.quick || (!faces && this.filmed - this.wideAt > 42)) {
        wide.stay = clamp(aloft / this.quick, 2.5, 5);
        wide.until = Math.max(now, at - lead - this.cost(over, arrive));
        this.queue.push(wide);
      } else if (his !== undefined && spare > 6) {
        // time enough to see from above where he stands
        const over = this.above(turning!);
        this.queue.push({ ...over, of: undefined, dwells: false, stay: 2.5, until: at - lead - this.cost(over.pose(at, 0, 0), arrive) });
      } else if (faces) faces.stay += clamp(spare, 0, 2);
      // rather than look down on one place until something happens there, it goes to those who fight in the meantime
      if (turning && his === undefined && spare > WAITING) {
        const close = this.down(now + 8, best.x, best.y, true).map((s) => ({ ...s, until: undefined, stay: Math.min(s.stay, spare / 2) }));
        this.queue.unshift(...close);
      }
      spot.until ??= at + 3;
      this.queue.push(spot);
      if (turning && comes !== undefined && his !== undefined) this.queue.push({ ...this.above(turning), until: at + 30 });
      const left = turning && this.bereft(turning) ? this.closest(turning) : undefined;
      if (left !== undefined) {
        spot.until = at + AFTER;
        this.queue.push({ ...this.beside(left), of: turning!.tick, yields: false, stay: 7 });
      } else if (event?.what !== "army broke" && !this.aloof) this.queue.push(...(turning ? (his === undefined ? this.nearer(turning) : []) : this.again(now, best) ?? this.down(at + 12, best.x, best.y)));
      return;
    }
    const faces = this.faces(now, here);
    if (faces) this.queue.push(faces);
    else if (this.spot.why !== FIELD) this.queue.push(this.wide(now, 3));
  }

  /** The tick at which the lines meet, or at which the view may close in on the fighting without that. */
  private get joined(): number {
    return this.turnings.find((m) => m.whole || m.clash)?.tick ?? OPENS * this.tps;
  }
  /** The whole action, from above, turning a very little. */
  private wide(seconds: number, stay: number): Spot {
    const s0 = hash(++this.count), way = s0 > 0.5 ? 1 : -1, base = (s0 - 0.5) * 0.5;
    // where the armies are, leaving out the few who have strayed far from everyone
    const span = (v: [number, number][], cut: number): [number, number] => {
      v.sort((p, q) => p[0] - q[0]);
      const all = v.reduce((n, p) => n + p[1], 0), at = (share: number): number => {
        let n = 0;
        for (const p of v) if ((n += p[1]) >= all * share) return p[0];
        return v[v.length - 1]![0];
      };
      return [at(cut), at(1 - cut)];
    };
    const box = (t: number): [number, number, number] => {
      const xs: [number, number][] = [], ys: [number, number][] = [], sides: [number, number][][] = [[], []];
      for (const m of this.row(t)) {
        if (m.broken || m.standing < 12) continue;
        xs.push([m.x - m.width / 2, m.standing], [m.x + m.width / 2, m.standing]);
        ys.push([m.y, m.standing]);
        sides[this.rec.roster.units[m.unit]!.side]!.push([m.y, m.standing]);
      }
      if (!xs.length) return [0, 0, 700];
      // nearly everyone while the armies still face each other, but not the few of an army who stand far behind it; later the view leans toward where they fight, which wanders as the day goes on, and closes in on it
      let hot = 0;
      const fx: [number, number][] = [], fy: [number, number][] = [];
      for (let s = Math.max(0, Math.floor(t) - 10); s < t + 10; s++) for (const c of this.rec.fights[s] ?? []) {
        const k = action(c) * this.part(t, c.x, c.y);
        if (k > 0) (hot += k), fx.push([c.x, k]), fy.push([c.y, k]);
      }
      const apart = t * this.tps < this.joined, lean = apart ? 0 : 0.75 * clamp(hot / 40), cut = apart ? 0.004 : lerp(0.01, 0.08, clamp(hot / 40)), [x0, x1] = span(xs, cut), ends = apart ? sides.filter((v) => v.length).flatMap((v) => span(v, 0.08)) : span(ys, cut), y0 = Math.min(...ends), y1 = Math.max(...ends);
      const need = (w: number, h: number): number => Math.max(w, h * 1.7, 260), all = need(x1 - x0, (y1 - y0) * (apart ? 1.2 : 1.1) + 60);
      if (!lean) return [(x0 + x1) / 2, (y0 + y1) / 2, all];
      const [u0, u1] = span(fx, 0.08), [v0, v1] = span(fy, 0.08);
      return [lerp((x0 + x1) / 2, (u0 + u1) / 2, lean), lerp((y0 + y1) / 2, (v0 + v1) / 2, lean), Math.min(all, lerp(all, need(u1 - u0 + 160, v1 - v0 + 120), lean))];
    };
    const [x, y, across] = box(seconds);
    let cx = x, cy = y, wide = across;
    return {
      why: FIELD,
      stay,
      pose: (t, held, dt) => {
        const k = ease(dt, 0.6), [bx, by, bw] = box(t);
        (cx = lerp(cx, bx, k)), (cy = lerp(cy, by, k)), (wide = lerp(wide, bw, k));
        const distance = clamp(wide * 1.12 + 60, 300, 6500) * (1 - (t * this.tps < this.joined ? 0.002 : 0.006) * Math.min(held, 25));
        return { x: cx, y: cy, lift: 0, distance, heading: base + way * 0.010 * held, pitch: easyPitch(distance) };
      },
    };
  }

  /** The way from one army to the other across a place. */
  private across(t: number, x: number, y: number): number {
    const sum = [[0, 0, 0], [0, 0, 0]];
    for (const m of this.row(t)) {
      const k = m.broken ? 0 : m.standing / (30 + Math.hypot(m.x - x, m.y - y)) ** 2, s = sum[this.rec.roster.units[m.unit]!.side]!;
      (s[0]! += m.x * k), (s[1]! += m.y * k), (s[2]! += k);
    }
    const [a, b] = sum as [number[], number[]];
    return a[2] && b[2] ? Math.atan2(b[0]! / b[2]! - a[0]! / a[2]!, b[1]! / b[2]! - a[1]! / a[2]!) : 0;
  }

  /** Where the shots that strike men near a place come from and where they land, when that is what goes on there rather than fighting hand to hand. */
  private exchange(t: number, x: number, y: number, reach: number): { from: [number, number]; to: [number, number] } | undefined {
    let shots = 0, blows = 0;
    const sum = [0, 0, 0, 0], all: [number, Clash][] = [];
    for (let s = Math.max(0, Math.floor(t) - 3); s < t + 7; s++) for (const c of this.rec.fights[s] ?? []) {
      const k = Math.max(0, 1 - Math.hypot(c.x - x, c.y - y) / reach);
      blows += c.blows * k;
      shots += c.struck * k;
      if (c.struck * k > 0) all.push([c.struck * k, c]);
    }
    if (shots < 3 || blows > 0.2 * shots) return undefined;
    // of several bodies that shoot at the same men, the one that does most: the middle between them would be empty ground
    const [, top] = all.reduce((a, b) => (b[0] > a[0] ? b : a));
    let n = 0;
    for (const [k, c] of all) if (Math.hypot(c.source[0] - top.source[0], c.source[1] - top.source[1]) < 40) (n += k), [...c.source, c.x, c.y].forEach((v, i) => (sum[i]! += v * k));
    const [fx, fy, tx, ty] = sum.map((v) => v / n) as [number, number, number, number];
    return Math.hypot(tx - fx, ty - fy) < APART ? undefined : { from: [fx, fy], to: [tx, ty] };
  }
  /** About how many stand within a stone's throw of a place. */
  private men(t: number, x: number, y: number): number {
    return this.row(t).reduce((n, m) => n + m.standing / (1 + (Math.max(0, Math.hypot(m.x - x, m.y - y) - m.width / 2) / 20) ** 2), 0);
  }
  /** A fight at a distance: from behind one side, low enough that the other stands beyond it, so that who shoots and who is hit are in one picture. */
  private volley(at: number, x: number, y: number, why: string, stay: number): Spot | undefined {
    let ends = this.exchange(at, x, y, 50);
    if (!ends) return undefined;
    const s0 = hash(++this.count), side = s0 > 0.5 ? 1 : -1, behindShooters = this.men(at, ...ends.from) * (0.4 + hash(this.count + 11)) > this.men(at, ...ends.to) * 0.9;
    const near = [...(behindShooters ? ends.from : ends.to)] as [number, number], far = [...(behindShooters ? ends.to : ends.from)] as [number, number];
    let heading: number | undefined;
    return {
      why,
      stay,
      pose: (t, held, dt) => {
        const target = behindShooters ? far : near, k = ease(dt, 0.8);
        ends = this.exchange(Math.max(t, at), target[0], target[1], 50) ?? ends!;
        const [n, f] = behindShooters ? [ends.from, ends.to] : [ends.to, ends.from];
        for (const i of [0, 1] as const) (near[i] = lerp(near[i], n[i], k)), (far[i] = lerp(far[i], f[i], k));
        const gap = Math.hypot(far[0] - near[0], far[1] - near[1]), way = Math.atan2(far[0] - near[0], far[1] - near[1]);
        heading = heading === undefined ? way : heading + turn(heading, way) * ease(dt, 0.5);
        // from far apart the nearer body fills the foreground and the other stands beyond
        const share = Math.min(0.4, 12 / gap), distance = clamp(gap * share + 30, 42, 60) * (1 - 0.010 * Math.min(held, 14));
        return { x: lerp(near[0], far[0], share), y: lerp(near[1], far[1], share), lift: 0, distance, heading: heading + side * (0.2 + 0.012 * held), pitch: 0.125 };
      },
    };
  }

  /** Tells when a place has had next to nobody on his feet for a second of film: riders may have gone through, or never come. */
  private deserted(): (x: number, y: number, reach: number) => boolean {
    let looked = -1e9, since: number | undefined;
    return (x, y, reach) => {
      if (this.filmed < looked + 0.5) return false;
      looked = this.filmed;
      const w = this.rec.around(this.last * this.tps)?.a.words;
      if (!w) return false;
      const f = new Float32Array(w.buffer, w.byteOffset, w.length);
      let up = 0;
      for (let i = 0; i < w.length && up < FEW; i += WORDS) if (((w[i + 2]! >>> 24) & 15) === 0 && Math.abs(f[i]! - x) < reach && Math.abs(f[i + 1]! - y) < reach) up++;
      since = up < FEW ? (since ?? this.filmed) : undefined;
      return since !== undefined && this.filmed - since >= 1;
    };
  }
  /** The middle between the two bodies that meet at a place at a second, as they are before that, and how many metres it takes to hold both. */
  private approach(t: number, at: number, x: number, y: number): { x: number; y: number; apart: number } | undefined {
    const [p, q] = [0, 1].map((side) => {
      const mine = this.row(at).filter((u) => this.rec.roster.units[u.unit]!.side === side && !u.broken && u.standing >= 12), gap = (u: UnitMoment): number => Math.hypot(u.x - x, u.y - y) - Math.max(u.width, u.depth) / 2;
      return mine.length ? this.row(t)[mine.reduce((a, b) => (gap(b) < gap(a) ? b : a)).unit] : undefined;
    });
    return p && q && { x: (p.x + q.x) / 2, y: (p.y + q.y) / 2, apart: Math.hypot(p.x - q.x, p.y - q.y) + (Math.min(p.width, 120) + Math.min(q.width, 120)) / 2 };
  }
  /** Two bodies of men as they come together, from the side so that both are seen, closing in as they meet. */
  private clash(at: number, x0: number, y0: number, fresh: boolean): Spot {
    const line = this.across(at - (fresh ? 8 : 0), x0, y0), side = Math.abs(turn(this.camera.now.heading, line + 1.25)) < Math.abs(turn(this.camera.now.heading, line - 1.25)) ? 1 : -1, s0 = hash(++this.count);
    const close = 62 + 26 * s0, heading = line + side * (1.1 + 0.25 * s0);
    let { x, y } = fresh ? (this.approach(this.last, at, x0, y0) ?? this.heart(at, x0, y0, 70)) : this.heart(at, x0, y0, 70), apart = 0;
    const deserted = this.deserted();
    return {
      why: fresh ? "the clash" : "the fight",
      stay: (fresh ? 10 : 7) * this.brief,
      spent: () => deserted(x, y, close / 4),
      pose: (t, held, dt) => {
        // until they meet, both are in the picture, and the ground between them shrinks
        const k = ease(dt, 0.9), two = fresh && t < at ? this.approach(t, at, x0, y0) : undefined, c = two ?? this.heart(Math.max(t, at), x, y, 70);
        apart = lerp(apart, two?.apart ?? 0, held === 0 && this.flown < 0.5 ? 1 : k);
        (x = lerp(x, c.x, k)), (y = lerp(y, c.y, k));
        const distance = Math.max(close * (fresh ? lerp(1.5, 1, smooth(at - 9, at + 4, t)) : 1), apart * 1.5) * (1 - 0.012 * Math.min(held, 14));
        return { x, y, lift: 0, distance, heading: heading + side * 0.016 * held, pitch: easyPitch(distance) * 0.84 };
      },
    };
  }

  /** Along the front of men who stand and wait, close enough to see them breathe, while nobody is fighting anywhere. */
  private faces(now: number, toward: Pose): Spot | undefined {
    if (this.filmed - this.facesAt < 100 || this.thickest(now, 20)) return undefined;
    const r = this.rec.roster, t = now + 6;
    // whoever has just been named, or is about to be, is taken for the leader of the men in the picture
    const named = this.names.findLast((m) => m.presents && m.tick / this.tps < now + 20 && m.tick / this.tps > now - 60);
    const guard = r.units.find((u) => u.division === named?.about), his = guard && r.kinds[guard.kind]!.people;
    const fit = new Map<number, number>();
    for (const m of this.row(t)) {
      const was = this.row(now)[m.unit], u = r.units[m.unit]!;
      if (!was || m.broken || m.standing < 60 || (named && u.side !== named.side) || r.kinds[u.kind]!.mounted || Math.hypot(m.x - was.x, m.y - was.y) > 9) continue;
      // the front rank only: nobody of his own side stands before him
      const fx = Math.sin(m.facing), fy = Math.cos(m.facing);
      if (this.row(t).some((o) => o.unit !== m.unit && o.standing > 20 && (o.x - m.x) * fx + (o.y - m.y) * fy > 4 && (o.x - m.x) * fx + (o.y - m.y) * fy < 60 && Math.abs((o.x - m.x) * fy - (o.y - m.y) * fx) < (o.width + m.width) / 2)) continue;
      // allies in another people's dress would be taken for the enemy
      const score = (his === undefined || r.kinds[u.kind]!.people === his ? 1 : 0.05) * m.standing * (0.6 + 0.8 * hash(m.unit * 7 + this.count)) / (300 + Math.hypot(m.x - this.camera.now.x, m.y - this.camera.now.y) + Math.hypot(m.x - toward.x, m.y - toward.y));
      fit.set(m.unit, score);
    }
    if (!fit.size) return undefined;
    // the walk along the rank ends at a marked man, whom the film will come back to
    const he = this.witness.choose(now, (s, man) => {
      const own = r.men[man * 4 + 1]! & 65535, score = fit.get(own), u = this.unit(now, own);
      return score && u && u.depth / 2 - ((s.x - u.x) * Math.sin(u.facing) + (s.y - u.y) * Math.cos(u.facing)) < 1.6 ? 1 / score : undefined;
    });
    if (he !== undefined) (this.witness.man = he), (this.metAt = this.filmed);
    const unit = he === undefined ? [...fit].reduce((a, b) => (b[1] > a[1] ? b : a))[0] : r.men[he * 4 + 1]! & 65535;
    this.facesAt = this.filmed;
    const start = this.unit(t, unit)!, side = hash(++this.count) > 0.5 ? 1 : -1, half = Math.max(2, start.width / 2 - 5);
    let last: Pose | undefined;
    let x = start.x, y = start.y, facing = start.facing;
    return {
      why: "men waiting",
      stay: 9,
      pose: (s, held, dt) => {
        const k = ease(dt, 1.5), u = this.unit(s, unit) ?? start, along = side * clamp(-Math.min(half, 5) + 0.62 * held, -half, half);
        facing += turn(facing, u.facing) * k;
        const fx = Math.sin(facing), fy = Math.cos(facing);
        (x = lerp(x, u.x + fx * u.depth * 0.5, k)), (y = lerp(y, u.y + fy * u.depth * 0.5, k));
        const rank: Pose = { x: x + fy * along, y: y - fx * along, lift: 1.35, distance: 6.2, heading: facing + Math.PI - side * 0.75, pitch: 0.05 };
        const him = he === undefined ? undefined : this.witness.sight(he, s);
        if (!him) return rank;
        const toward = smooth(0.5, 6.5, held), from = side * 5;
        const want: Pose = { ...rank, x: him.x - fy * from * (1 - toward), y: him.y + fx * from * (1 - toward), distance: lerp(6.2, 3.9, toward), heading: facing + Math.PI - side * lerp(0.75, 0.42, toward), lift: lerp(1.35, 1.45, toward) };
        last = last ? { ...want, x: lerp(last.x, want.x, ease(dt, 4)), y: lerp(last.y, want.y, ease(dt, 4)) } : want;
        return last;
      },
    };
  }

  /** Back to the man met earlier, whatever has become of him. Undefined if it is too soon, or he is not to be found. */
  private again(now: number, near: { x: number; y: number }): Spot[] | undefined {
    if (this.filmed - this.metAt < 80) return undefined;
    let man = this.witness.man, first = man === undefined ? undefined : this.witness.sight(man, now);
    const idle = first?.up && this.heat(now, first.x, first.y, AMONG, 12) < BUSY;
    // the battle has not come to him yet: leave him be, and in the end take up with someone it has reached
    if (idle && this.filmed - this.metAt < 300) return undefined;
    // so is a man who fell far from everyone: alone on empty ground he says nothing about the battle
    if (!first || first.gone || idle || (!first.up && this.men(now, first.x, first.y) < 40)) {
      man = this.witness.choose(now, (s, i) => Math.hypot(s.x - near.x, s.y - near.y) + (this.mounted(i) ? 60 : 0) - 60 * Math.min(4, this.heat(now, s.x, s.y, AMONG, 12) / BUSY));
      first = man === undefined ? undefined : this.witness.sight(man, now);
      if (first && this.heat(now, first.x, first.y, AMONG, 12) < BUSY) return undefined;
    }
    if (man === undefined || !first) return undefined;
    const he = man, distance = this.mounted(he) ? 7.5 : 4.6, side = hash(++this.count) > 0.5 ? 1 : -1;
    // a fallen man is visited once more, and then the film lets him rest
    this.witness.man = first.up ? he : undefined;
    this.metAt = this.filmed;
    let last: Pose | undefined, heading: number | undefined;
    return [
      {
        why: "a man met before",
        stay: (first.up ? 10 : 6) * this.brief,
        spent: () => !last || (this.held > 4 && this.heat(this.last, last.x, last.y, AMONG, 6) < BUSY / 4),
        pose: (t, held, dt) => {
          const s = this.witness.sight(he, t);
          if (!s || s.gone) return last ?? { x: first.x, y: first.y, lift: 1.2, distance, heading: first.facing + Math.PI - side * 0.6, pitch: 0.08 };
          if (heading === undefined && this.flown > 0.55) heading = this.open(t, s, distance);
          const want: Pose = { x: s.x, y: s.y, lift: s.up ? (this.mounted(he) ? 1.7 : 1.3) : 0.3, distance: distance * (1 - 0.012 * Math.min(held, 12)), heading: (heading ?? s.facing + Math.PI - side * 0.6) + side * 0.012 * held, pitch: s.up ? 0.06 : 0.3 };
          if (!last) return (last = want);
          const k = ease(dt, 2.2);
          return (last = { ...want, x: lerp(last.x, want.x, k), y: lerp(last.y, want.y, k), lift: lerp(last.lift, want.lift, k), heading: last.heading + turn(last.heading, want.heading) * ease(dt, 1.4), pitch: lerp(last.pitch, want.pitch, k) });
        },
      },
    ];
  }
  /** The side from which a man's face or fight is best seen, with the fewest others in the way. */
  private open(t: number, s: { x: number; y: number; facing: number }, distance: number): number {
    const now = this.rec.around(t * this.tps), w = now?.a.words;
    let best = s.facing + Math.PI - 0.6, least = Infinity;
    if (w) for (const by of [-2.6, -2.1, -1.6, 1.6, 2.1, 2.6]) {
      const cost = this.hidden(new Float32Array(w.buffer, w.byteOffset, w.length), w, s.x, s.y, s.facing + by, distance) + (3.14 - Math.abs(by)) * 0.8 + Math.abs(turn(this.camera.now.heading, s.facing + by)) * 0.4;
      if (cost < least) (least = cost), (best = s.facing + by);
    }
    return best;
  }

  /** One body of men and what it faces, seen over the shoulder. */
  private formation(seconds: number, unit: number, e: BattleEvent | undefined, stay: number): Spot {
    const m = this.unit(seconds, unit), side = hash(++this.count) > 0.5 ? 1 : -1, face = m?.facing ?? 0, r = this.rec.roster;
    const horse = m ? r.kinds[r.units[unit]!.kind]!.mounted : false, grand = e && (WORTH[e.what] ?? 0) > 0.8;
    // a place that has been seen before is known from above, so the camera comes closer
    const back = !!e && this.filmedFights.slice(0, -1).some((f) => seconds - f.at < 1500 && Math.hypot(f.x - e.x, f.y - e.y) < 150);
    const distance = (grand ? (back ? 130 : 300) : 92) * (horse ? 1.25 : 1) * (0.85 + 0.4 * hash(this.count + 9));
    let x = e?.x ?? m?.x ?? 0, y = e?.y ?? m?.y ?? 0;
    const deserted = this.deserted();
    return {
      why: e ? e.what : "the line",
      stay,
      spent: () => deserted(x, y, distance / 4),
      pose: (t, held, dt) => {
        const k = ease(dt, 1.8), u = this.unit(Math.max(t, seconds - 20), unit);
        const c = u && (grand ? this.heart(t, u.x, u.y, 180) : this.heat(t - 3, u.x, u.y, 60) > 4 ? this.heart(t, u.x, u.y, 60) : { x: u.x + Math.sin(u.facing) * 8, y: u.y + Math.cos(u.facing) * 8 });
        if (c) (x = lerp(x, c.x, k)), (y = lerp(y, c.y, k));
        return { x, y, lift: 0, distance: distance * (1 - 0.012 * Math.min(held, 14)), heading: (grand ? side * 0.3 : face + side * 0.85) + side * 0.018 * held, pitch: easyPitch(distance) * (grand ? 1 : 0.86) };
      },
    };
  }

  /** Down among the men, if any there are trading blows. */
  private down(seconds: number, x: number, y: number, always = false): Spot[] {
    if (!always && seconds - this.closeAt < 25 && this.count % 3 !== 0) return [];
    const place = this.thickest(seconds, 16, { x, y, reach: 110 });
    if (!place || place.heat < 20) return [];
    this.closeAt = seconds;
    const ends = this.exchange(seconds, place.x, place.y, 50), shooters = ends !== undefined && this.count % 2 === 1;
    const line = this.across(seconds, place.x, place.y);
    if (shooters) [place.x, place.y] = ends.from;
    // shooters are where they were a moment ago, and what they do is seen where it lands
    const middle = (t: number): { x: number; y: number } => {
      // of two fights the nearer one: the middle between them would show neither
      if (!shooters) { const hot = this.thickest(t, 6, { x: place.x, y: place.y, reach: 60 }) ?? place; return this.heart(t, hot.x, hot.y, 24); }
      const now = this.exchange(t, ...ends.to, 50);
      if (now) (ends.to = now.to), (ends.from = now.from);
      return { x: ends.from[0], y: ends.from[1] };
    };
    const quiet = (t: number, p: { x: number; y: number }, reach: number): number => (shooters ? this.heat(t - 2, ...ends.to, 50, 7) : this.heat(t - 2, p.x, p.y, reach, 7));
    let pair: Pair | null | undefined, last: Pose | undefined, next = -1, misses = 0;
    const far = hash(this.count + 3), side = far > 0.5 ? 1 : -1, near = 4.6 + 3.4 * hash(this.count + 5);
    return [
      {
        why: "the men",
        stay: (12 + 4 * far) * this.brief,
        spent: () => misses > 2,
        pose: (t, held, dt) => {
          const c = middle(t), meeting: Pose = { x: c.x, y: c.y, lift: 1, distance: 24, heading: line + side * (ends ? 0.5 : 1.3), pitch: 0.2 };
          if (!pair && t > next) {
            next = t + 1;
            const there = t + (this.flown < 1 ? (1 - this.flown) * this.cost(this.from, { ...meeting, distance: near }) : 1);
            pair = this.fighters(there, { ...((!shooters && this.thickest(there, 14, { ...c, reach: 90 })) || c), reach: 40 }, !shooters);
            if (pair === null) misses++;
          } else if (pair && t > pair.over + 3.5 && t > next) {
            // their quarrel is settled: drift to the nearest one still going on
            next = t + 2;
            const then = this.fighters(t + 1, { x: pair.x, y: pair.y, reach: 16 }, !shooters) ?? this.fighters(t + 1, { ...((!shooters && this.thickest(t, 12, { x: pair.x, y: pair.y, reach: 50 })) || pair), reach: 24 }, !shooters);
            if (then) pair = then;
            else if (then === null) misses++;
          }
          // nobody has struck here for a while, nor will soon: move on
          if (held > 2 && quiet(t, c, 24) < BUSY / 4 && !(pair && quiet(t, pair, 14) > 0.5)) misses = 3;
          const goal = pair && this.between(t, pair, near);
          const want: Pose = goal ? { x: goal.x, y: goal.y, lift: pair!.room ? 1.5 : 1.15, distance: (near + pair!.room) * (1 - 0.010 * Math.min(held, 16)), heading: goal.heading + side * 0.012 * held, pitch: 0.045 + 0.05 * far } : meeting;
          if (!last) return (last = want);
          const k = ease(dt, 2.4), kh = ease(dt, 1.4);
          last = { x: lerp(last.x, want.x, k), y: lerp(last.y, want.y, k), lift: want.lift, distance: lerp(last.distance, want.distance, k), heading: last.heading + turn(last.heading, want.heading) * kh, pitch: lerp(last.pitch, want.pitch, k) };
          return last;
        },
      },
    ];
  }

  private kind(man: number): SoldierKind {
    const r = this.rec.roster;
    return r.kinds[r.units[r.men[man * 4 + 1]! & 65535]!.kind]!;
  }
  private mounted(man: number): boolean {
    return this.kind(man).mounted;
  }

  /** Two men near a place who will be busy with each other for a while after the given second, on foot if there is a choice, or one man who shoots or, with `targets`, is shot at. Undefined while that part of the record is not open yet. */
  private fighters(t: number, near: { x: number; y: number; reach: number }, targets: boolean): Pair | null | undefined {
    if (!this.rec.around(t * this.tps) || !this.rec.around((t + AHEAD) * this.tps)) return undefined;
    const found = new Map<number, Pair & { score: number }>();
    for (const b of this.rec.blows((t - 1) * this.tps, (t + AHEAD) * this.tps)) {
      const shot = isMissile(b.means);
      if (b.from === NOBODY || (!shot && b.on === NOBODY)) continue;
      // a man who shoots is a scene by himself, and so is a man who is shot at
      const struck = shot && targets, one = struck ? b.on : b.from, away = Math.hypot((struck ? b.x1 : b.x0) - near.x, (struck ? b.y1 : b.y0) - near.y);
      if (away > near.reach || one === NOBODY) continue;
      const a = shot ? one : Math.min(b.from, b.on), c = shot ? one : Math.max(b.from, b.on), key = a * 262144 + c, at = b.tick / this.tps;
      let p = found.get(key);
      if (!p) found.set(key, (p = { a, b: c, x: struck ? b.x1 : shot ? b.x0 : (b.x0 + b.x1) / 2, y: struck ? b.y1 : shot ? b.y0 : (b.y0 + b.y1) / 2, h: struck ? Math.atan2(b.x0 - b.x1, b.y0 - b.y1) : Math.atan2(b.x1 - b.x0, b.y1 - b.y0), over: at, room: Math.max(...[a, c].map((m) => (m === NOBODY || !this.mounted(m) ? 0 : 4.5))), score: 0 }));
      p.over = at;
      p.score += (shot ? 0.4 : 1) * (b.result === Result.Wound || b.result === Result.Kill ? 1.6 : 1) * (p.room === 4.5 && !shot ? 0.35 : 1) * (1 - away / near.reach / 2);
    }
    let best: Pair | null = null, top = 0;
    for (const p of found.values()) {
      // a fight has neighbours: what goes on beside it fills the frame
      let round = 0;
      for (const q of found.values()) if (q !== p) round += q.score * Math.max(0, 1 - Math.hypot(p.x - q.x, p.y - q.y) / 7);
      const s = p.score + Math.min(round * 0.3, 2);
      if (s > top) (top = s), (best = p);
    }
    return best;
  }

  /** How much stands between a camera and its subject; horses hide most. */
  private hidden(f: Float32Array, w: Uint32Array, x: number, y: number, heading: number, distance: number): number {
    const dx = -Math.sin(heading), dy = -Math.cos(heading);
    let sum = 0;
    for (let i = 0; i < f.length / WORDS; i++) {
      const px = f[i * WORDS]! - x, py = f[i * WORDS + 1]! - y, along = px * dx + py * dy;
      if (along < 1 || along > distance + 1 || ((w[i * WORDS + 2]! >>> 24) & 15) === 3) continue;
      const kind = this.kind(i), big = kind.mounted, off = Math.abs(px * dy - py * dx) - (big ? 1.2 : 0.3);
      if (off < 0.5 + (distance - along) * 0.25) sum += big ? 4 : 1;
    }
    return sum;
  }
  private between(t: number, pair: Pair, distance: number): { x: number; y: number; heading: number } {
    const now = this.rec.around(t * this.tps);
    if (now) {
      const w = now.a.words, f = new Float32Array(w.buffer, w.byteOffset, w.length);
      const at = (i: number): [number, number, boolean] => [f[i * WORDS]!, f[i * WORDS + 1]!, ((w[i * WORDS + 2]! >>> 24) & 15) === 0 && ((w[i * WORDS + 2]! >>> 8) & 255) !== Action.Flee];
      const p = at(pair.a), q = at(pair.b);
      if (Math.hypot(p[0] - q[0], p[1] - q[1]) < 3.5) (pair.x = (p[0] + q[0]) / 2), (pair.y = (p[1] + q[1]) / 2), (pair.h = pair.a === pair.b ? pair.h : Math.atan2(q[0] - p[0], q[1] - p[1]));
      else {
        const stays = q[2] ? q : p;
        (pair.x = stays[0]), (pair.y = stays[1]);
      }
      if (pair.view === undefined) {
        // look along the line where the two sides meet, from whichever end is open, and turn no further than needed
        // or, for a man alone, over his shoulder toward whoever is at the other end of the shot
        const alone = pair.a === pair.b, usual = alone ? 0.5 : 1.57;
        let least = 1e9;
        for (const by of alone ? [-0.75, -0.5, -0.32, 0.32, 0.5, 0.75] : [-1.9, -1.57, -1.2, 1.2, 1.57, 1.9]) {
          const cost = this.hidden(f, w, pair.x, pair.y, pair.h + by, distance) + Math.abs(turn(this.camera.now.heading, pair.h + by)) * 0.8 + Math.abs(Math.abs(by) - usual);
          if (cost < least) (least = cost), (pair.view = by);
        }
      }
    }
    // the shot holds its angle while the two circle each other
    pair.heading ??= pair.h + (pair.view ?? Math.PI / 2);
    return { x: pair.x, y: pair.y, heading: pair.heading };
  }
}

interface Pair {
  a: number;
  b: number;
  x: number;
  y: number;
  /** The way the one faces the other. */
  h: number;
  /** Battle second of their last blow known so far. */
  over: number;
  /** Metres that the camera stands farther off for a horse or an elephant. */
  room: number;
  /** Where the camera stands, from that line, and the heading that gives. */
  view?: number;
  heading?: number;
}

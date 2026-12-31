import type { Area, Armour, Kind, Shield } from "../shared/types.ts";

/** What a unit can do. Every number that sets one kind apart from another is here. */
export interface Strength {
  mounted: boolean;
  /** Metres a second on the march. */
  speed: number;
  /** Radians a second when it turns freely. */
  turn: number;
  /** Harm done each second by every metre of its front that reaches an enemy. */
  attack: number;
  /** Harm each man can take before the unit breaks. What he wears counts apart from it. */
  stay: number;
  /** What a man adds to the push. */
  mass: number;
  /** Harm done at once by every metre of front that lands a charge. */
  charge: number;
  /** A standing unit strikes enemies who come this close to its body. Drawn as a ring on the plan. */
  ring: number;
  /** It fights from afar only: it keeps its distance even on its path, and goes home once its missiles are gone. */
  shy: boolean;
  /** Harm done each second by every man throwing or shooting, how far, and for how many seconds. */
  missile: { range: number; attack: number; lasts: number } | null;
  /** What its men usually wear. */
  wears: [Armour, Shield];
  /** Share of the harm that gets through its spears or pikes from before its front, and through its order from missiles. */
  guard: number;
  cover: number;
  /** Seconds it needs beside a friend who carries missiles to take new ones, or 0 when it has only its own. */
  refill: number;
  /** It carries missiles for others. */
  carries: boolean;
  /** Its men count when an army gives up. */
  counts: boolean;
  // What only a few kinds do.
  /** Struck from the side or behind it suffers this many times more than others. */
  sides?: number;
  /** It charges once, whoever stands in front, and is then done. */
  once?: boolean;
  /** Horse keeps away from it, it pushes through foot, and once broken it tramples friend and foe. */
  beast?: boolean;
}

export const KINDS: Record<Kind, Strength> = {
  heavy: { mounted: false, speed: 3, turn: 0.6, attack: 0.0336, stay: 0.75, mass: 1, charge: 0.2, ring: 45, shy: false, missile: null, wears: ["good", "large"], guard: 1, cover: 1, refill: 0, carries: false, counts: true },
  light: { mounted: false, speed: 3.4, turn: 0.7, attack: 0.0315, stay: 0.75, mass: 0.8, charge: 0.35, ring: 45, shy: false, missile: null, wears: ["none", "large"], guard: 1, cover: 1, refill: 0, carries: false, counts: true },
  spears: { mounted: false, speed: 2.7, turn: 0.45, attack: 0.0336, stay: 0.8, mass: 1.2, charge: 0.2, ring: 45, shy: false, missile: null, wears: ["good", "large"], guard: 0.65, cover: 1, refill: 0, carries: false, counts: true },
  skirmisher: { mounted: false, speed: 4.5, turn: 1.2, attack: 0.021, stay: 0.55, mass: 0.4, charge: 0, ring: 0, shy: true, missile: { range: 90, attack: 0.018, lasts: 60 }, wears: ["none", "small"], guard: 1, cover: 1, refill: 0, carries: false, counts: false },
  cavalry: { mounted: true, speed: 10, turn: 0.9, attack: 0.0504, stay: 0.75, mass: 1.5, charge: 0.6, ring: 60, shy: false, missile: null, wears: ["light", "small"], guard: 1, cover: 1, refill: 0, carries: false, counts: true },
  lightCavalry: { mounted: true, speed: 12, turn: 1.2, attack: 0.0336, stay: 0.75, mass: 1, charge: 0.3, ring: 60, shy: false, missile: { range: 45, attack: 0.018, lasts: 40 }, wears: ["none", "small"], guard: 1, cover: 1, refill: 0, carries: false, counts: true },
  horseArcher: { mounted: true, speed: 12, turn: 1.2, attack: 0.021, stay: 0.75, mass: 0.8, charge: 0, ring: 0, shy: true, missile: { range: 120, attack: 0.04, lasts: 90 }, wears: ["none", "none"], guard: 1, cover: 0.6, refill: 8, carries: false, counts: true },
  lancer: { mounted: true, speed: 8, turn: 0.7, attack: 0.0595, stay: 0.85, mass: 2, charge: 1, ring: 60, shy: false, missile: null, wears: ["full", "none"], guard: 1, cover: 0.7, refill: 0, carries: false, counts: true },
  camels: { mounted: true, speed: 5, turn: 0.8, attack: 0, stay: 0.6, mass: 1, charge: 0, ring: 0, shy: true, missile: null, wears: ["none", "none"], guard: 1, cover: 1, refill: 0, carries: true, counts: false },
  bowmen: { mounted: false, speed: 3.4, turn: 0.7, attack: 0.021, stay: 0.75, mass: 0.8, charge: 0.2, ring: 45, shy: false, missile: { range: 80, attack: 0.009, lasts: 60 }, wears: ["none", "none"], guard: 0.65, cover: 1, refill: 0, carries: false, counts: true },
  pikes: { mounted: false, speed: 2.4, turn: 0.3, attack: 0.0385, stay: 0.8, mass: 1.6, charge: 0.1, ring: 30, shy: false, missile: null, wears: ["light", "small"], guard: 0.35, cover: 0.8, refill: 0, carries: false, counts: true, sides: 1.5 },
  chariots: { mounted: true, speed: 11, turn: 0.5, attack: 0.014, stay: 4, mass: 1, charge: 1.6, ring: 0, shy: false, missile: null, wears: ["none", "none"], guard: 1, cover: 3, refill: 0, carries: false, counts: false, once: true },
  elephants: { mounted: false, speed: 4.5, turn: 0.4, attack: 0.08, stay: 10, mass: 4, charge: 0.8, ring: 0, shy: false, missile: null, wears: ["none", "none"], guard: 0.7, cover: 2, refill: 0, carries: false, counts: false, beast: true },
  engines: { mounted: false, speed: 0, turn: 0, attack: 0, stay: 0.8, mass: 0.5, charge: 0, ring: 0, shy: false, missile: { range: 220, attack: 0.03, lasts: 600 }, wears: ["none", "none"], guard: 1, cover: 0.5, refill: 0, carries: false, counts: false },
  baggage: { mounted: false, speed: 1.6, turn: 0.5, attack: 0, stay: 0.6, mass: 0.5, charge: 0, ring: 0, shy: true, missile: null, wears: ["none", "none"], guard: 1, cover: 1, refill: 0, carries: false, counts: false },
};

/** The rules that hold for everybody. */
export const RULES = {
  /** Harm counts this many times when it lands here. */
  hit: { front: 1, flank: 2.5, rear: 4 },
  /** Horse against the front of foot does this share of its harm, and its charge does none. */
  horseOnFront: 0.35,
  /** Foot with less morale than this no longer stops horse in front. */
  shaken: 0.4,
  /** Missiles are shared over the enemies before the front, also those a little beyond the range at which it stops. */
  spread: 1.15,
  /** How near, as a share of its range, a unit that fights from afar goes to the enemy it was sent against. */
  stalk: 0.9,
  /** Places round an enemy to shoot from: how near, as shares of the range, and how many metres two friends may share. The last row is for waiting.
   * Beside whoever carries missiles this many rows are served at a time. With nobody in range it rides up to enemies in
   * `sight`, in ranges from where its order left it. */
  perch: { rows: [0.95, 0.76, 1.25], lap: 3, aside: 20, served: 2, sight: 2.3 },
  /** While a unit gives ground under orders, it and whoever fights it do this share of their harm. */
  givingGround: 0.6,
  /** A unit that holds its place behind a wall takes this share of the harm from across it, and is not pushed back. */
  wall: 0.5,
  /** The narrowest front a unit takes up to pass between waters, cliffs or walls, in metres. */
  narrow: 4,
  /** How many metres before a gap it begins to narrow. */
  foresees: 15,
  /** Whoever fights does not press on where the ground leaves room for less than this part of its front. */
  gate: 0.6,
  /** Metres between two bodies that fight. */
  reach: 3,
  /** How far a wider front laps round the end of a narrower one, in metres. */
  lap: 8,
  /** A unit is held in front once this many metres of its front fight. Then it cannot turn. */
  pinned: 5,
  /** For how many seconds at least a unit backs up a friend once it has begun. */
  stays: 4,
  /** For how many seconds it keeps to the enemy it has chosen before it looks again. */
  thinks: 2,
  /** Farther from an enemy than this, body to body, it goes straight at him and picks a side later. */
  round: 40,
  /** A side of an enemy is taken when a friend who fights reaches this many metres into the place there. */
  crowd: 6,
  /** How fast a unit leans into the enemy before it. The heavier side drives the other back. */
  press: 1.4,
  /** How much longer than the straight line an arrow without a bend is at the most. */
  straight: 1.08,
  /** How fast friends who stand or fight on the same ground sort themselves out. */
  shuffle: 4,
  /** Speed while giving ground along an arrow drawn backwards. */
  give: 0.6,
  /** Radians a second a fighting unit can turn to square up to the enemy before it. */
  square: 0.12,
  /** Radians a second a unit struck from the side or behind turns to face it. A half turn takes about ten seconds. */
  wheel: 0.32,
  /** A unit that turned on somebody stays with him until he is this far away, in metres. */
  letGo: 25,
  /** A friend close behind adds this share of his weight. */
  support: 0.5,
  /** Foot under orders slows to a walk this near to an enemy, in metres, and charges over the last of them, at so many times its pace. */
  foot: { near: 80, walks: 0.7, charges: 1.6 },
  /** Metres a unit must run for its charge to count. */
  run: 25,
  /** A break takes this share of the morale of every friend this near, in metres, when `men` men break, and more when more do. */
  fright: { share: 0.08, men: 400, within: 40 },
  /** An arrow that ends this near to the edge of the field, in metres, sends the unit away. */
  edge: 5,
  /** Foot in close order loses it on ground that slows it, and needs this many seconds on open ground to form again. */
  forms: 6,
  /** Horse steps back when a beast is this near, in metres, and stays away until it is twice as far. */
  dread: 30,
  /** Harm a second by every metre of a beast that runs wild, to whoever is in its way. */
  tramples: 0.35,
  /** Men in woods, or lying in wait, are seen from this near, in metres. */
  spots: 25,
  /** The first blow of men who lay hidden lands like a charge this hard, within so many seconds after they were seen. */
  surprise: { charge: 0.8, lasts: 20 },
  /** A column on the march forms a line when an enemy is this near, in metres. */
  column: 50,
  /** Foot that holds its place moves up behind friends fighting before it, this near, in metres. */
  reserve: 60,
  /** A fighting friend is in the way to an enemy when he covers this share of both fronts. */
  screen: 0.5,
  /** However hard it is struck, a unit loses no more than this share of its morale in a second. The rest tells on it in the seconds after. */
  tells: 0.045,
  /** Below this share of its morale a unit falters: it holds its ground with only so much of its weight. */
  falters: { below: 0.3, weight: 0.5 },
  /** One charge takes at most this share of a unit's strength. */
  blow: 0.35,
  /** A wedge charges and strikes this many times as hard. */
  wedge: 1.5,
  /** Share of the harm that gets through armour from every side, and through a shield from before the front only: hand to hand, and from missiles. */
  armour: { none: 1, light: 0.9, good: 0.8, full: 0.55 },
  shield: { none: [1, 1], small: [0.92, 0.8], large: [0.85, 0.65] },
  /** The share of an ordinary unit that is down when wounds alone have taken its morale. The same blows bring down as many of better men, who only stand
   * more of them. In hoplite battles the losers lost about 14% in all and the winners 5% (Krentz 1985). */
  falls: 0.11,
  /** Horse rides after the enemy it has broken for this many seconds, then goes back to its orders. At 0 it never does. */
  rideDown: 6,
  /** Share of a fleeing unit cut down each second with an enemy this near, in metres, on foot or on horseback. */
  cutDown: { foot: 0.035, horse: 0.07, within: 15 },
  /** Beaten men who get no farther than this many metres in so many seconds, with enemies or water all round, scatter and are gone. */
  caught: { metres: 12, seconds: 12 },
  /** A unit that struck from its place goes back once its enemy is this many rings away. */
  leash: 2,
  /** Missile troops step back when an enemy who is free to come is this near: some metres, and more the faster he is.
   * They keep this many seconds of their own way free behind them, to turn round where the field ends. */
  evade: { metres: 15, seconds: 6, calm: 30, turns: 2.5 },
  /** An army gives up once units with this share of its men have broken. */
  armyBreaks: 0.5,
  /** Once the unit its general rides with has broken, this share is enough. */
  leaderless: 0.25,
  /** Ground on which foot keeps no more than this share of its pace breaks close order: woods, fords and marsh, not a hill. */
  rough: 0.7,
  /** Once all enemies have fought for this many seconds, whoever is free goes for them. */
  helps: 10,
  /** Metres that a beaten unit walks farther for every enemy in its way. */
  barred: 100,
  /** How near a halted column closes up to the friends before it, in metres. */
  closeUp: 5,
  /** Seconds a unit keeps to a choice in a fight: the enemy before its front, or no longer to stand behind a friend. */
  minds: 2.5,
  /** Behind a friend on the same way a unit keeps to this share of its pace until he is clear of it. */
  fallsIn: 0.5,
  /** How far off a unit at the end of its arrow sees friends in need of help, and enemies it has to watch. */
  near: 100,
  /** After this many seconds without a fight or a march, the horn sends forward everyone who has to win. */
  quiet: 5,
  /** Evening, in seconds. */
  evening: 480,
  /** Nor does it give up before the enemy has this much more of his army left, as a share of the whole, unless `lost` have broken. */
  ahead: 0.1,
  lost: 0.75,
  /** Whoever has this share of his morale left when his army gives up marches off in good order. The others run. */
  steady: 0.6,
  /** Whoever flees is this many times as fast as on the march. */
  flight: 1.6,
  /** Seconds shown after an army breaks. */
  after: 22,
  /** In them the winners go after those who run, at so many times their marching pace and as far as that takes them in so many seconds, so the fast reach
   * more of them. They slow down for the last `halts` seconds. An enemy counts as `shares` metres farther off for each friend already after him.
   * Each winner cuts down his share of the men who run beside him, up to `most` of a unit in a second, so whoever has enemies all round suffers worst. */
  chase: { pace: 1.3, seconds: 20, halts: 2, shares: 30, most: 0.2 },
  /** The end spreads through a beaten army from those who ran first, so many metres a second, and reaches everyone within so many seconds. */
  spreads: { metres: 40, seconds: 6 },
};

/** Share of its speed a unit keeps on this ground. */
export const PACE: Record<Area["kind"], { foot: number; horse: number }> = {
  river: { foot: 0, horse: 0 },
  cliff: { foot: 0, horse: 0 },
  sea: { foot: 0, horse: 0 },
  wall: { foot: 0, horse: 0 },
  ford: { foot: 0.6, horse: 0.7 },
  hill: { foot: 0.75, horse: 0.6 },
  woods: { foot: 0.7, horse: 0.4 },
  marsh: { foot: 0.5, horse: 0.35 },
  bank: { foot: 0.5, horse: 0.4 },
  rampart: { foot: 0.3, horse: 0 },
};

/**
 * What the soldiers do, man by man. The rules know only units; `Muster` makes this from their tracks, and everything
 * that draws or sounds reads it.
 */

import type { LandName } from "../ground/lands.ts";

export const NOBODY = 0xffffffff;

/** 32-bit words per man in a frame. */
export const WORDS = 6;

export type Point = [number, number];

/** Codes the shaders know by number. */
export const Action = {
  Stand: 0, Walk: 1, Run: 2, Guard: 3, Strike: 4, Block: 5, Recoil: 6, Stagger: 7, Throw: 8, Shoot: 9, Backstep: 10, Flee: 11, Pinned: 12, Fall: 13, Lie: 14, Shout: 15, Signal: 16, Yield: 17, Parry: 18, LeanBack: 19, SideStep: 20, Rise: 21, Refuse: 22, Rear: 23, HorseFall: 24, Crouch: 25, Climb: 30, Hew: 31, Rampage: 32,
} as const;
export const Result = { Missed: 0, Shield: 1, Armour: 2, Wound: 3, Kill: 4, LeanedBack: 5, SideStepped: 6, Parried: 7, Moved: 8, Knocked: 9, Fenced: 10 } as const;
export const Means = { Thrust: 0, Cut: 1, Spear: 2, Lance: 3, Javelin: 4, Arrow: 5, Stone: 6, Trample: 7, Overhand: 8, Shove: 9, Stake: 10, Bolt: 11, Tusk: 12 } as const;
/** Seconds for which the longest shot may fly. */
export const ALOFT = 8;
/** Hand blows also carry a flight: the time from the start of the swing to its landing. */
export const isMissile = (means: number): boolean => means >= Means.Javelin && means <= Means.Stone || means === Means.Bolt;

export interface Roster {
  people: number;
  ticks_per_second: number;
  scenario: Scenery;
  kinds: Kind[];
  units: UnitCard[];
  /** Heights in metres, row by row from the bottom left; the grid is centred on the origin. `trunks` holds four numbers a tree: x, y, radius in metres, and which entry of `cover` it belongs to. */
  ground: { cell: number; cols: number; rows: number; height: ArrayLike<number>; trunks?: number[] };
  /** Four numbers a man: look, unit + kind << 16, file + rank << 16, side + role << 8. */
  men: Uint32Array;
  names: { role: string[] };
}

export interface UnitCard { side: number; kind: number; first: number; count: number }

/** The kind of soldier as far as he can be seen or heard. */
export interface Kind { id: string; people: string; mounted: boolean; missiles: number; walk: number; run: number;
  /** Fights scattered, with room to run back. */
  loose: boolean;
}

/** Where the battle is fought, as the land painter wants it. */
export interface Scenery {
  id: string;
  /** Minutes after midnight. */
  starts: number;
  /** Minutes the battle may last. */
  longest: number;
  /** Where units stand in both armies' own plans. Farms and trees keep clear of them. */
  posts: Point[];
  ground: {
    size: Point;
    /** Whose looks it has, from land/places. */
    land?: LandName;
    /** Its bends, and how deep it is at each. */
    river?: { course: Point[]; width: number; depths: number[] };
    /** Everything lower than this is sea. */
    sea?: number;
    walls: { line: Point[]; thick: number; height: number }[];
    cover?: { kind: "wood" | "scrub" | "reeds" | "crop"; edge: Point[]; height: number; dense: number; trees?: { spacing: number; trunk: number } | null }[];
    north?: number;
    /** How dusty the soil is, and how much water stands in it, 0 to 1. */
    dust?: number;
    wet?: number;
    fog?: { sight: number; top: number; lifts: Point } | null;
    latitude?: number | null;
    season?: number | null;
    /** Metres a second toward x and y. */
    wind?: Point;
  };
}

/**
 * Every man at one instant, six 32-bit words each, ready for a storage buffer:
 * 0, 1: x and y in metres, as floats
 * 2: facing (8 bits, a full turn, clockwise from map up), action (8), detail (8), life (4), mood (4)
 * 3: breath (a rider's own or his horse's, whichever is shorter), fear, crowding (8 bits each), wounds (4), missiles left (1), a rider on foot (1), shield (2)
 * 4: the man he fights or watches, or NOBODY
 * 5: the tick his action began
 */
export interface Frame {
  tick: number;
  words: Uint32Array;
}

export interface Blow {
  tick: number;
  from: number;
  on: number;
  x0: number;
  y0: number;
  x1: number;
  y1: number;
  /** Ticks in the air; 0 for a hand weapon. It left the hand at `tick - flight`. */
  flight: number;
  means: number;
  result: number;
  /** Where it struck: 0 head, 1 trunk, 2 arm, 3 leg, 4 his horse. */
  part: number;
}

/** From `tick` on a rider is on foot. */
export interface HorseLost {
  tick: number;
  on: number;
  x: number;
  y: number;
  /** Which way the horse faced, 256 to a turn. */
  facing: number;
  /** 1 if it went down, 0 if he left the saddle of a sound horse. */
  fell: number;
}

/** A body of men at a second of the battle, for dust and worn ground. */
export interface UnitMoment { unit: number; x: number; y: number; facing: number; width: number; depth: number; standing: number; running: number; fallen: number; contact: number; broken: boolean }

export interface Recording {
  readonly roster: Roster;
  /** Last tick that can be shown so far. */
  readonly end: number;
  readonly finished: boolean;
  /** The two samples around `tick`, or null while they are still being worked out. */
  around(tick: number): { a: Frame; b: Frame; mix: number } | null;
  /** Blows and shots with `from <= tick < to`. */
  blows(from: number, to: number): Blow[];
  /** Only what flies, for as long as it can be seen in the air or in the ground. */
  shots(from: number, to: number): Blow[];
  /** Every wound so far, and the shots that struck a man's shield, in order. Four numbers each: tick, man, part, and 0 for a wound, 1 for a javelin in his shield, 2 for an arrow in it. A new list when the men are put in place anew. */
  readonly harm: number[];
  /** Every horse lost so far, in order. */
  readonly horses: HorseLost[];
  /** Every unit at any whole second of the battle, or undefined outside it. */
  bodies(second: number): UnitMoment[] | undefined;
}

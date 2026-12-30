import type { V3 } from "../math.ts";

/** What grows, by the name of its paper model. */
export type Plant = "willow" | "poplar" | "olive" | "oak" | "pine" | "cypress" | "scrub" | "thorn" | "reed" | "fern" | "highOak" | "beech" | "alder" | "birch";
export type At = [number, number];

/**
 * How a country looks, for the parts the rules of battle do not know about. Colors are as painted, 0 to 1.
 * Places are written as shares of half the land, so [1, 1] is its top right corner. Where a function asks for metres, they
 * are those of version 1, from before the land grew.
 */
export interface Place {
  paper: V3;
  /** What shows where the straw or crust is gone. */
  earth: V3;
  /** Two tints that alternate between plots. */
  plots: [V3, V3];
  /** The color grass and stubble are cut from. */
  straw: V3;
  green: V3;
  /** 0 to 1 each. */
  farmed: number;
  /** How green the grass still is: 0 is straw at the end of a dry summer. */
  lush: number;
  grassy: number;
  stony: number;
  sandy: number;
  /** Height of the far country above or below the edge of the land, `d` metres beyond it. */
  beyond: (x: number, y: number, d: number) => number;
  /** Metres from the plain down to a river's summer water, on top of what the battle's own heights already show. */
  fall: number;
  /** Trees by the water, trees on slopes, and trees here and there on level ground; how many to a hectare. */
  banks: [Plant, number][];
  slopes: [Plant, number][];
  level: [Plant, number][];
  /** Which trees make up a wood at a place in metres, with their shares. */
  woods: (x: number, y: number) => [Plant, number][];
  /** Whether banks have a steep front of turf, laid in courses. */
  faced: boolean;
  farms: At[];
  /** A small town: its middle, its houses, and whether it lies in ruins. */
  town?: { at: At; houses: number; ruined: boolean };
  /** Ships drawn up side by side with their sterns to the shore, from one end of the row to the other, and which way the sea lies. */
  ships?: { row: [At, At]; sea: At; count: number };
  camps: { at: At; side: number; toward: At; across: number }[];
  roads: At[][];
  /** Hot springs, which steam. */
  springs: At[];
  wind: At;
  /** How hard it rains, 0 to 1. The rules know only how wet the ground is. */
  rain: number;
}

export const ridge = (x: number, y: number, long: number, seed: number): number =>
  Math.sin(x / long + seed) * 0.5 + Math.sin((x * 0.6 + y * 0.8) / (long * 0.53) + seed * 2.1) * 0.3 + Math.sin((y - x * 0.4) / (long * 0.29) + seed * 3.7) * 0.2;
export const ease = (d: number, from: number, to: number): number => {
  const t = Math.max(0, Math.min(1, (d - from) / (to - from)));
  return t * t * (3 - 2 * t);
};

/** What a battlefield starts from. */
export const PLAIN: Place = {
  paper: [0.963, 0.948, 0.918],
  earth: [0.838, 0.795, 0.728],
  plots: [[0.956, 0.936, 0.894], [0.944, 0.936, 0.902]],
  straw: [0.865, 0.795, 0.635],
  green: [0.722, 0.742, 0.655],
  farmed: 0.6,
  lush: 0,
  grassy: 0.6,
  stony: 0.1,
  sandy: 0,
  beyond: (x, y, d) => ease(d, 0, 2500) * (12 + 26 * ridge(x, y, 1900, 1)),
  fall: 1.7,
  banks: [["willow", 14], ["reed", 90]],
  slopes: [["scrub", 14]],
  level: [["oak", 0.05], ["scrub", 0.2]],
  woods: () => [["highOak", 1]],
  faced: false,
  farms: [],
  camps: [],
  roads: [],
  rain: 0,
  springs: [],
  wind: [1.4, 0.6],
};

import type { Trial } from "./trials.ts";
import { drawnUp, trebia } from "./trebia.ts";

export const groups: [string, RegExp][] = [
  ["all", /./],
  ["Mago", /mago/],
  ["left horse", /-left$/],
  ["right horse", /-right$/],
];

export const trials: Trial[] = [
  { name: "Hannibal's plan", wins: true, plan: trebia.armies[0].plan },
  { name: "Nobody moves", wins: false, plan: drawnUp },
];

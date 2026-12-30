import { drawnUp, trasimene } from "./trasimene.ts";
import type { Trial } from "./trials.ts";

export const groups: [string, RegExp][] = [
  ["all", /./],
  ["Africans", /africans/],
  ["Gauls", /gauls/],
  ["horse", /heavy|numidians/],
];

export const trials: Trial[] = [
  { name: "Hannibal's ambush", wins: true, plan: trasimene.armies[0].plan },
  { name: "Nobody moves", wins: false, plan: drawnUp },
];

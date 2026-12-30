import { cannae } from "../battles/cannae.ts";
import type { War } from "./war.ts";

const four = (id: string) => [1, 2, 3, 4].map((n) => `${id}-${n}`);

export const hannibal: War = {
  id: "hannibal",
  title: "Hannibal's war",
  army: "Carthage",
  bodies: {
    horse: "Hasdrubal's horse",
    "libyans-left": "Left Libyans",
    "libyans-right": "Right Libyans",
    gauls: "Gauls and Iberians",
    light: "Slingers and spearmen",
    numidians: "Numidian horse",
  },
  chapters: [
    {
      battle: cannae,
      story: "Hardly one Roman came back from the lake. Now Rome sends out a greater army than ever before, and every man in it is new to you. In your line stand those who have been with you since the Alps.",
      units: {
        horse: ["hasdrubal-1", "hasdrubal-2"],
        "libyans-left": ["libyans-1", "libyans-2"],
        "libyans-right": ["libyans-3", "libyans-4"],
        gauls: Array.from({ length: 10 }, (_, i) => `centre-${i + 1}`),
        light: four("light"),
        numidians: ["numidians-1", "numidians-2"],
      },
      joined: { men: 6000, who: "Gauls from the valley of the Po" },
    },
  ],
  end: "Rome has no army left in Italy. Your men look at the open road to the city, and then at you.",
};

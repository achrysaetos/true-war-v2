import { cannae } from "../battles/cannae.ts";
import { trasimene } from "../battles/trasimene.ts";
import { trebia } from "../battles/trebia.ts";
import { zama } from "../battles/zama.ts";
import type { War } from "./war.ts";

/** `id-1` up to `id-n`. */
const each = (id: string, n: number, from = 1) => Array.from({ length: n }, (_, i) => `${id}-${from + i}`);
/** At Cannae every fourth company of the centre was Iberian (Polybius 3.114 has them stand by turns with the Gauls). */
const mixed = (ids: string[], share: number) => ids.map((id): [string, number] => [id, share]);

/**
 * From the Trebia to Zama. Which body stood where follows its arms and people. That these were the same men in each battle
 * is a guess, and so are the names of the Libyan and Gallic bodies, though Libyan towns sent him men and both Gallic peoples marched with him.
 * Most of the veterans of Zama had joined him later, in the south of Italy.
 */
export const hannibal: War = {
  id: "hannibal",
  title: "Hannibal's war",
  army: "Carthage",
  bodies: {
    "libyans-1": "Libyans of Leptis",
    "libyans-2": "Libyans of Utica",
    iberians: "Iberians",
    insubres: "Insubrian Gauls",
    boii: "Boian Gauls",
    light: "Slingers and spearmen",
    horse: "Gallic and Iberian cavalry",
    numidians: "Numidian cavalry",
  },
  chapters: [
    {
      battle: trebia,
      story: "You have brought this army over the Alps, and the snow has kept half of it. Those who stand here will follow you as far as you can lead them. Rome has many armies. You have one.",
      next: {
        "libyans-1": "Holds the left of the line",
        "libyans-2": "Holds the left of the line",
        iberians: "Holds the right of the line",
        insubres: "Holds the centre",
        boii: "Holds the centre",
        light: "Drives off Rome's skirmishers",
        horse: "Beats Rome's cavalry, then strikes from behind",
        numidians: "Rides round both of Rome's wings",
      },
      units: {
        "libyans-1": ["africans-1"],
        "libyans-2": ["africans-2"],
        iberians: ["iberians-1", "iberians-2"],
        insubres: ["celts-1", "celts-2"],
        boii: ["celts-3", "celts-4"],
        light: each("light", 3),
        horse: ["heavy-left", "heavy-right"],
        numidians: ["numidians-left", "numidians-right"],
      },
    },
    {
      battle: trasimene,
      story: "The winter has killed the elephants, and the marshes of the Arno have cost you an eye. But the Gauls have seen Rome beaten, and every body of your army has grown. A new consul follows you along the lake.",
      next: {
        "libyans-1": "Comes down on the velites first",
        "libyans-2": "Comes down on the velites first",
        iberians: "Falls on the head of the column",
        insubres: "Strikes the front half of the column",
        boii: "Strikes the rear half of the column",
        light: "Shoots into the first legion",
        horse: "Rides up the road from behind",
        numidians: "Falls on the second legion",
      },
      units: {
        "libyans-1": ["africans-front-1", "africans-rear-1"],
        "libyans-2": ["africans-front-2", "africans-rear-2"],
        iberians: ["iberians-1", "iberians-2"],
        insubres: ["gauls-north-1", "gauls-north-2"],
        boii: ["gauls-south-1", "gauls-south-2"],
        light: ["light-1", "light-2"],
        horse: ["heavy-front", "heavy-rear"],
        numidians: ["numidians-1", "numidians-2"],
      },
      joined: 2500,
    },
    {
      battle: cannae,
      story: "Hardly one Roman came back from the lake. Now Rome sends out the greatest army it ever raised, and every man in it is new to you. In your own line stand those who have been with you since the Alps.",
      next: {
        "libyans-1": "Waits on the left, then closes in",
        "libyans-2": "Waits on the right, then closes in",
        iberians: "Gives ground in the centre",
        insubres: "Gives ground in the left centre",
        boii: "Gives ground in the right centre",
        light: "Opens the battle, then falls back",
        horse: "Beats Rome's cavalry, then strikes from behind",
        numidians: "Meets the allied cavalry",
      },
      units: {
        "libyans-1": ["libyans-1", "libyans-2"],
        "libyans-2": ["libyans-3", "libyans-4"],
        iberians: mixed(each("centre", 10), 0.25),
        insubres: mixed(each("centre", 5), 0.75),
        boii: mixed(each("centre", 5, 6), 0.75),
        light: each("light", 4),
        horse: ["hasdrubal-1", "hasdrubal-2"],
        numidians: ["numidians-1", "numidians-2"],
      },
      joined: 3000,
    },
    {
      battle: zama,
      story: "Rome never made peace. After fourteen more years Carthage has called you home, and those of your old infantry who still live stand in one last line. The Numidians ride for Rome now. Your plan as it stands will lose. Find a better one.",
      next: {
        "libyans-1": "Goes in last, round the left",
        "libyans-2": "Goes in last, in the middle",
        iberians: "Goes in last, in the middle",
        insubres: "Goes in last, round the right",
        boii: "Goes in last, round the right",
      },
      units: {
        "libyans-1": ["veterans-1"],
        "libyans-2": ["veterans-2"],
        iberians: ["veterans-3"],
        insubres: mixed(["veterans-4"], 0.5),
        boii: mixed(["veterans-4"], 0.5),
      },
      joined: 1200,
    },
  ],
  end: "Scipio is beaten, and Carthage still stands. It was not so the first time.",
};
